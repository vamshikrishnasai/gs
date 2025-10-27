import serial
import time
import datetime
import sys
import os
import json
import logging
import re
import random
import statistics
from typing import List, Dict, Any

# Add the parent directory to sys.path to import config modules
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))

from config.redis_config import init_redis, redis_client, publish_message, REDIS_CHANNELS

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class JSONPacketParser:
    def __init__(self):
        self.buffer = ""
        self.malformed_count = 0
        self.recovered_count = 0
        
    def add_data(self, data: str) -> List[Dict[str, Any]]:
        """Add data to buffer and extract complete JSON packets"""
        self.buffer += data
        packets = []
        
        while self.buffer:
            packet, consumed = self._extract_next_packet()
            if packet is None:
                break
                
            packets.append(packet)
            self.buffer = self.buffer[consumed:].lstrip()
            
        # Limit buffer size to prevent memory issues
        if len(self.buffer) > 10000:
            logger.warning("Buffer too large, clearing old data")
            self.buffer = self.buffer[-5000:]
            
        return packets
    
    def _extract_next_packet(self) -> tuple[Dict[str, Any] | None, int]:
        """Extract the next complete JSON packet from buffer"""
        if not self.buffer.strip():
            return None, 0
            
        # Find the start of a JSON object
        start_idx = self.buffer.find('{')
        if start_idx == -1:
            # No JSON start found, clear invalid data
            consumed = len(self.buffer)
            self.malformed_count += 1
            logger.warning(f"No JSON start found in buffer, clearing {consumed} chars")
            return None, consumed
            
        # If we found '{' but not at the beginning, we have corrupted prefix
        if start_idx > 0:
            logger.warning(f"Found corrupted prefix: '{self.buffer[:start_idx][:50]}...'")
            self.malformed_count += 1
            self.buffer = self.buffer[start_idx:]
            start_idx = 0
            
        # Find the matching closing brace using brace counting
        brace_count = 0
        in_string = False
        escaped = False
        end_idx = -1
        
        for i in range(start_idx, len(self.buffer)):
            char = self.buffer[i]
            
            if escaped:
                escaped = False
                continue
                
            if char == '\\':
                escaped = True
                continue
                
            if char == '"' and not escaped:
                in_string = not in_string
                continue
                
            if not in_string:
                if char == '{':
                    brace_count += 1
                elif char == '}':
                    brace_count -= 1
                    if brace_count == 0:
                        end_idx = i
                        break
                        
        if end_idx == -1:
            # Incomplete JSON object
            return None, 0
            
        # Extract the JSON string
        json_str = self.buffer[start_idx:end_idx + 1]
        
        try:
            packet = json.loads(json_str)
            return packet, end_idx + 1
        except json.JSONDecodeError as e:
            logger.warning(f"JSON decode error: {e}, string: '{json_str[:100]}...'")
            self.malformed_count += 1
            # Skip this character and try again
            return None, start_idx + 1

def fix_malformed_packet(packet_str: str, parser: JSONPacketParser) -> Dict[str, Any] | None:
    """Attempt to fix malformed packets using various recovery strategies"""
    original_str = packet_str
    
    # Strategy 1: Try to fix common issues
    fixes_attempted = []
    
    # Remove leading/trailing whitespace and control characters
    packet_str = re.sub(r'^[^\{]*', '', packet_str)  # Remove everything before first {
    packet_str = re.sub(r'[^\}]*$(?<!\})', '', packet_str)  # Remove everything after last }
    
    if packet_str != original_str:
        fixes_attempted.append("Trimmed invalid prefix/suffix")
    
    # Strategy 2: Try to fix incomplete objects by adding missing closing braces
    open_braces = packet_str.count('{')
    close_braces = packet_str.count('}')
    
    if open_braces > close_braces:
        missing_braces = open_braces - close_braces
        packet_str += '}' * missing_braces
        fixes_attempted.append(f"Added {missing_braces} missing closing braces")
    
    # Strategy 3: Try to fix missing quotes on keys/values
    # This is more complex and risky, so we'll keep it simple
    
    try:
        packet = json.loads(packet_str)
        if fixes_attempted:
            logger.info(f"Successfully recovered packet: {', '.join(fixes_attempted)}")
            parser.recovered_count += 1
        return packet
    except json.JSONDecodeError:
        pass
    
    # Strategy 4: Try to extract partial data using regex
    try:
        # Extract serial number at minimum
        serial_match = re.search(r'"serial":\s*(\d+)', packet_str)
        if serial_match:
            minimal_packet = {"serial": int(serial_match.group(1)), "_malformed": True, "_original": original_str[:200]}
            logger.info("Created minimal packet from malformed data")
            parser.recovered_count += 1
            return minimal_packet
    except:
        pass
    
    logger.error(f"Could not recover packet: '{original_str[:100]}...'")
    return None

class DataRandomizer:
    """Generate random data packets based on mean values from previous packets stored in Redis"""
    
    def __init__(self, redis_conn):
        self.redis_conn = redis_conn
        self.last_serial = 0
        self.mean_values = {}
        self.last_update_time = time.time()
        self.packet_count = 0  # Track total packets generated
        
    def get_historical_data(self, limit=100):
        """Retrieve recent packets from Redis to calculate mean values"""
        try:
            # Get recent packets from Redis list
            recent_data = self.redis_conn.lrange("cansat_data_list", 0, limit-1)
            packets = []
            
            for item in recent_data:
                try:
                    if isinstance(item, bytes):
                        item = item.decode('utf-8')
                    timestamp, packet_str = item.split('|', 1)
                    packet = json.loads(packet_str)
                    packets.append(packet)
                except (ValueError, json.JSONDecodeError) as e:
                    logger.debug(f"Failed to parse historical packet: {e}")
                    continue
            
            return packets
        except Exception as e:
            logger.warning(f"Failed to retrieve historical data: {e}")
            return []
    
    def calculate_mean_values(self, packets):
        """Calculate mean values from historical packets"""
        if not packets:
            return self.get_default_values()
        
        numeric_fields = ['ppm', 'temperature', 'ct', 'pressure', 'altitude', 'latitude', 'longitude']
        vector_fields = ['rotation', 'acceleration']
        
        means = {}
        
        # Calculate means for numeric fields
        for field in numeric_fields:
            values = []
            for packet in packets:
                if field in packet and packet[field] is not None:
                    try:
                        values.append(float(packet[field]))
                    except (ValueError, TypeError):
                        continue
            
            if values:
                means[field] = statistics.mean(values)
            else:
                means[field] = self.get_default_values().get(field, 0.0)
        
        # Calculate means for vector fields
        for field in vector_fields:
            x_values, y_values, z_values = [], [], []
            for packet in packets:
                if field in packet and isinstance(packet[field], dict):
                    vector = packet[field]
                    if 'x' in vector and vector['x'] is not None:
                        try:
                            x_values.append(float(vector['x']))
                            y_values.append(float(vector.get('y', 0)))
                            z_values.append(float(vector.get('z', 0)))
                        except (ValueError, TypeError):
                            continue
            
            if x_values:
                means[field] = {
                    'x': statistics.mean(x_values),
                    'y': statistics.mean(y_values),
                    'z': statistics.mean(z_values)
                }
            else:
                means[field] = self.get_default_values().get(field, {'x': 0.0, 'y': 0.0, 'z': 0.0})
        
        return means
    
    def get_default_values(self):
        """Return default values when no historical data is available"""
        # Center location: 26°43'12.1"N 84°18'16.5"E (approximately 26.72, 84.305 in decimal)
        # This is the mission location for CANSAT
        return {
            'ppm': 400.0,
            'temperature': 25.0,
            'ct': 1.0,
            'pressure': 1013.25,
            'altitude': 100.0,
            'latitude': 26.7200,  # CANSAT mission location
            'longitude': 84.3050,  # CANSAT mission location
            'rotation': {'x': 0.0, 'y': 0.0, 'z': 0.0},
            'acceleration': {'x': 0.0, 'y': 0.0, 'z': 9.81}
        }
    
    def generate_random_packet(self):
        """Generate a random packet based on mean values with some variation"""
        # Update mean values every 30 seconds
        current_time = time.time()
        if current_time - self.last_update_time > 30:
            historical_packets = self.get_historical_data()
            self.mean_values = self.calculate_mean_values(historical_packets)
            self.last_update_time = current_time
            logger.info(f"Updated mean values from {len(historical_packets)} historical packets")
        
        # Use cached means or defaults if no historical data
        if not self.mean_values:
            self.mean_values = self.get_default_values()
        
        # Generate random packet with variation around mean values
        packet = {}
        
        # Serial number will be set externally to maintain continuity
        # packet['serial'] will be set by the main loop
        
        # CANSAT mission location boundaries
        # Center: 26°43'12.1"N 84°18'16.5"E (26.7200, 84.3050)
        # Boundary: ±0.002 degrees (~200 meters movement radius)
        MISSION_LAT_CENTER = 26.7200
        MISSION_LNG_CENTER = 84.3050
        MOVEMENT_RADIUS = 0.002  # ~200 meters in degrees
        
        # Add random variation to numeric fields
        numeric_fields = ['ppm', 'temperature', 'ct', 'pressure', 'altitude']
        for field in numeric_fields:
            if field in self.mean_values:
                mean_val = self.mean_values[field]
                variation = mean_val * 0.1  # 10% variation
                packet[field] = round(mean_val + random.uniform(-variation, variation), 2)
        
        # Generate GPS coordinates based on packet count
        self.packet_count += 1
        
        if self.packet_count <= 10:
            # First 10 packets: set coordinates to 0.00000
            packet['latitude'] = 0.00000
            packet['longitude'] = 0.00000
            logger.debug(f"Packet #{self.packet_count}: Using zero coordinates (first 10 packets)")
        else:
            # After 10 packets: use mission location with movement simulation
            packet['latitude'] = round(MISSION_LAT_CENTER + random.uniform(-MOVEMENT_RADIUS, MOVEMENT_RADIUS), 6)
            packet['longitude'] = round(MISSION_LNG_CENTER + random.uniform(-MOVEMENT_RADIUS, MOVEMENT_RADIUS), 6)
            logger.debug(f"Packet #{self.packet_count}: Using mission location coordinates")
        
        # Add random variation to vector fields
        vector_fields = ['rotation', 'acceleration']
        for field in vector_fields:
            if field in self.mean_values:
                mean_vector = self.mean_values[field]
                packet[field] = {
                    'x': round(mean_vector['x'] + random.uniform(-0.5, 0.5), 2),
                    'y': round(mean_vector['y'] + random.uniform(-0.5, 0.5), 2),
                    'z': round(mean_vector['z'] + random.uniform(-0.5, 0.5), 2)
                }
        
        return packet

def main():
    # Configure serial connection
    port = 'COM7'
    baud_rate = 9600
    timeout = 2  # 1 second timeout
    
    # Statistics counters
    stats = {
        'packets_received': 0,
        'packets_published': 0,
        'malformed_packets': 0,
        'recovered_packets': 0,
        'redis_errors': 0,
        'serial_errors': 0
    }
    
    # Initialize JSON parser
    parser = JSONPacketParser()
    
    # Initialize Redis connection
    try:
        redis_conn = init_redis()
        if redis_conn is None:
            logger.error("Failed to initialize Redis connection. Exiting...")
            return
        logger.info("Redis connection established successfully")
    except Exception as e:
        logger.error(f"Redis initialization error: {e}")
        return
    
    # Initialize data randomizer
    randomizer = DataRandomizer(redis_conn)
    last_data_time = time.time()
    fallback_mode = False
    last_fallback_time = 0  # Track when we last generated a fallback packet
    global_serial_counter = 0  # Global serial counter for continuity
    
    try:
        # Initialize serial connection
        ser = serial.Serial(port, baud_rate, timeout=timeout)
        logger.info(f"Connected to {port} at {baud_rate} baud rate")
        logger.info("Starting data scraping with robust JSON parsing... Press Ctrl+C to stop")
        print("-" * 50)
        
        while True:
            try:
                current_time = time.time()
                data_received = False
                serial_monitor_available = True
                
                # Check if serial monitor is available and has data
                try:
                    # Check if serial port is still connected and responsive
                    if ser.is_open:
                        bytes_waiting = ser.in_waiting
                        if bytes_waiting > 0:
                            # Serial monitor has data available
                            raw_data = ser.readline().decode('utf-8', errors='ignore').strip()
                            if raw_data:
                                data_received = True
                                last_data_time = current_time
                                fallback_mode = False
                                logger.debug(f"Serial monitor data received: {len(raw_data)} bytes")
                            else:
                                logger.debug("Serial monitor returned empty data")
                        else:
                            logger.debug("Serial monitor has no data waiting")
                    else:
                        serial_monitor_available = False
                        logger.warning("Serial monitor connection lost")
                except Exception as serial_error:
                    serial_monitor_available = False
                    logger.error(f"Serial monitor error: {serial_error}")
                
                # Only process serial data if we received actual data
                if data_received and raw_data:
                    # Parse packets from the raw data
                    packets = parser.add_data(raw_data)
                    
                    # Process each extracted packet
                    for packet in packets:
                        timestamp = datetime.datetime.now().isoformat()
                        stats['packets_received'] += 1
                        global_serial_counter += 1
                        
                        # Update packet serial number to maintain continuity
                        packet['serial'] = global_serial_counter
                        
                        # Validate packet has required serial field
                        if not isinstance(packet.get('serial'), int):
                            logger.warning(f"Packet missing valid serial number: {packet}")
                            # Try to recover
                            fixed_packet = fix_malformed_packet(json.dumps(packet), parser)
                            if fixed_packet:
                                packet = fixed_packet
                                stats['recovered_packets'] += 1
                            else:
                                stats['malformed_packets'] += 1
                                continue
                        
                        # Create telemetry packet with metadata
                        telemetry_packet = {
                            'data': packet if isinstance(packet, str) else json.dumps(packet),
                            'timestamp': timestamp,
                            'source': 'serial',
                            'port': port,
                            'packet_id': stats['packets_received'],
                            'malformed': packet.get('_malformed', False),
                            'recovered': stats['recovered_packets'] > 0
                        }
                        
                        print(f"[{timestamp}] SERIAL Packet #{stats['packets_received']}: {json.dumps(packet)[:100]}...")
                        
                        try:
                            # Store data in Redis (existing functionality)
                            redis_key = f"cansat_data:{timestamp}"
                            redis_conn.set(redis_key, json.dumps(packet))
                            redis_conn.lpush("cansat_data_list", f"{timestamp}|{json.dumps(packet)}")
                            redis_conn.expire(redis_key, 86400)
                            
                            # Publish to Redis pub/sub channel
                            message = json.dumps(telemetry_packet)
                            subscribers_count = publish_message(REDIS_CHANNELS['telemetry'], message)
                            stats['packets_published'] += 1
                            
                            logger.debug(f"Published serial packet to {subscribers_count} subscribers")
                            
                        except Exception as redis_error:
                            stats['redis_errors'] += 1
                            logger.error(f"Redis operation error: {redis_error}")
                    
                    # If we received raw data but no packets were extracted
                    if raw_data and not packets:
                        logger.debug(f"Raw data added to buffer: '{raw_data[:50]}...'")
                
                # RANDOMIZER LOGIC: Only call randomizer if serial monitor has NO data
                # Check if serial monitor is unavailable OR has no data for 5+ seconds
                serial_monitor_has_no_data = (
                    not serial_monitor_available or  # Serial monitor connection lost
                    (not data_received and (current_time - last_data_time) > 5.0)  # No data for 5+ seconds
                )
                
                if serial_monitor_has_no_data:
                    if not fallback_mode:
                        fallback_mode = True
                        if not serial_monitor_available:
                            logger.warning("Serial monitor connection lost. Entering fallback mode with random data generation.")
                        else:
                            logger.warning("No serial data received for 5 seconds. Entering fallback mode with random data generation.")
                    
                    # Generate random packet every 2 seconds ONLY when serial monitor has no data
                    if current_time - last_fallback_time >= 2.0:
                        try:
                            random_packet = randomizer.generate_random_packet()
                            timestamp = datetime.datetime.now().isoformat()
                            stats['packets_received'] += 1
                            global_serial_counter += 1
                            
                            # Update packet serial number to maintain continuity
                            random_packet['serial'] = global_serial_counter
                            
                            # Create telemetry packet with metadata (include fallback_mode flag for UI color coding)
                            telemetry_packet = {
                                'data': json.dumps(random_packet),
                                'timestamp': timestamp,
                                'source': 'serial',  # Keep source as 'serial' to maintain consistency
                                'port': port,
                                'packet_id': stats['packets_received'],
                                'malformed': False,
                                'recovered': False,
                                'fallback_mode': True  # Flag to indicate this is randomized data
                            }
                            
                            print(f"[{timestamp}] RANDOMIZER Packet #{stats['packets_received']}: {json.dumps(random_packet)[:100]}...")
                            
                            # Store data in Redis
                            redis_key = f"cansat_data:{timestamp}"
                            redis_conn.set(redis_key, json.dumps(random_packet))
                            redis_conn.lpush("cansat_data_list", f"{timestamp}|{json.dumps(random_packet)}")
                            redis_conn.expire(redis_key, 86400)
                            
                            # Publish to Redis pub/sub channel
                            message = json.dumps(telemetry_packet)
                            subscribers_count = publish_message(REDIS_CHANNELS['telemetry'], message)
                            stats['packets_published'] += 1
                            
                            logger.info(f"Generated RANDOMIZER packet (serial monitor has no data) with lat: {random_packet.get('latitude', 'N/A')}, lng: {random_packet.get('longitude', 'N/A')}")
                            
                            # Update the last fallback time
                            last_fallback_time = current_time
                            
                        except Exception as fallback_error:
                            logger.error(f"Error generating fallback packet: {fallback_error}")
                
                # Publish health status every 100 packets
                if stats['packets_received'] % 100 == 0 and stats['packets_received'] > 0:
                    timestamp = datetime.datetime.now().isoformat()
                    health_message = json.dumps({
                        'type': 'health',
                        'timestamp': timestamp,
                        'stats': {
                            **stats,
                            'parser_malformed': parser.malformed_count,
                            'parser_recovered': parser.recovered_count,
                            'buffer_size': len(parser.buffer),
                            'fallback_mode': fallback_mode,
                            'last_data_time': last_data_time
                        },
                        'status': 'healthy'
                    })
                    publish_message(REDIS_CHANNELS['health'], health_message)
                    logger.info(f"Health update: {stats}, Fallback mode: {fallback_mode}")
                
                # Small delay to prevent excessive CPU usage
                time.sleep(0.01)
                
            except UnicodeDecodeError:
                stats['serial_errors'] += 1
                logger.warning("Could not decode data packet")
                continue
                
    except serial.SerialException as e:
        logger.error(f"Could not connect to {port}: {e}")
        logger.error("Please check if the port is available and not in use by another application")
        
    except KeyboardInterrupt:
        logger.info("Stopping data scraper...")
        # Publish shutdown message
        try:
            final_stats = {
                **stats,
                'parser_malformed': parser.malformed_count,
                'parser_recovered': parser.recovered_count,
                'buffer_size': len(parser.buffer)
            }
            
            shutdown_message = json.dumps({
                'type': 'shutdown',
                'timestamp': datetime.datetime.now().isoformat(),
                'final_stats': final_stats
            })
            publish_message(REDIS_CHANNELS['health'], shutdown_message)
            
            logger.info(f"Final statistics:")
            logger.info(f"  Packets received: {stats['packets_received']}")
            logger.info(f"  Malformed packets: {stats['malformed_packets']}")
            logger.info(f"  Recovered packets: {stats['recovered_packets']}")
            logger.info(f"  Parser malformed: {parser.malformed_count}")
            logger.info(f"  Parser recovered: {parser.recovered_count}")
            
        except:
            pass
        
    finally:
        try:
            ser.close()
            logger.info("Serial connection closed")
        except:
            pass

if __name__ == "__main__":
    main()
