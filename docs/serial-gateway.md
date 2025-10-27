# Serial Gateway Documentation

The Serial Gateway is the entry point of the CANSAT Ground Station system, responsible for reading raw telemetry data from serial ports, parsing JSON packets, and publishing validated data to Redis.

## Overview

**Location**: `GroundStation/scrapper/main.py`  
**Purpose**: Robust serial data ingestion with advanced JSON parsing and error recovery  
**Dependencies**: pyserial, redis, json, logging

## Architecture

```
Serial Port → Buffer → JSON Parser → Validator → Redis Publisher
     ↓            ↓         ↓           ↓            ↓
  Raw Bytes → Accumulate → Extract → Validate → Pub/Sub + Cache
```

## Key Features

### 1. Robust JSON Parsing (`JSONPacketParser`)

The parser handles complex real-world scenarios:

- **Merged Packets**: `{"serial":1}{"serial":2}` → Extracts both packets
- **Partial Packets**: Incomplete data across multiple serial reads
- **Corrupted Prefixes**: `erial":1,"temp":25}` → Recovers valid JSON
- **Incomplete JSON**: Waits for complete objects or attempts recovery

#### Algorithm Details

```python
def _extract_next_packet(self) -> tuple[Dict[str, Any] | None, int]:
    # 1. Find JSON start marker '{'
    # 2. Use brace counting to find matching '}'
    # 3. Handle string literals and escape sequences
    # 4. Extract complete JSON object
    # 5. Parse and return packet + consumed bytes
```

**Brace Counting Logic**:
- Tracks `{` and `}` characters outside of string literals
- Handles escaped quotes and special characters
- Ensures balanced JSON structure before parsing

### 2. Error Recovery System

#### Recovery Strategies

1. **Prefix/Suffix Cleaning**
   ```python
   # Remove invalid characters before/after JSON
   packet_str = re.sub(r'^[^\{]*', '', packet_str)
   packet_str = re.sub(r'[^\}]*$(?<!\})', '', packet_str)
   ```

2. **Missing Brace Recovery**
   ```python
   # Add missing closing braces
   open_braces = packet_str.count('{')
   close_braces = packet_str.count('}')
   if open_braces > close_braces:
       packet_str += '}' * (open_braces - close_braces)
   ```

3. **Minimal Packet Creation**
   ```python
   # Extract serial number as last resort
   serial_match = re.search(r'"serial":\s*(\d+)', packet_str)
   if serial_match:
       return {"serial": int(serial_match.group(1)), "_malformed": True}
   ```

### 3. Redis Integration

#### Data Publishing Pattern

```python
# Dual publishing strategy
redis_conn.set(f"cansat_data:{timestamp}", json.dumps(packet))  # Cache
redis_conn.lpush("cansat_data_list", packet_data)              # List
publish_message(REDIS_CHANNELS['telemetry'], telemetry_packet) # Pub/Sub
```

#### Message Structure

```json
{
  "data": "{\"serial\": 1, \"temperature\": 25.5}",
  "timestamp": "2025-10-21T10:30:00.000Z",
  "source": "serial",
  "port": "COM6",
  "packet_id": 123,
  "malformed": false,
  "recovered": false
}
```

## Configuration

### Serial Port Settings

```python
# Location: main.py (line ~200)
port = 'COM6'           # Windows: COM6, macOS: /dev/cu.usbserial, Linux: /dev/ttyUSB0
baud_rate = 115200      # Match Arduino configuration
timeout = 1             # Read timeout in seconds
```

### Platform-Specific Ports

| Platform | Port Format | Example |
|----------|-------------|---------|
| Windows | COMx | COM3, COM6 |
| Linux | /dev/ttyUSBx | /dev/ttyUSB0 |
| macOS | /dev/cu.usbserial* | /dev/cu.usbserial-1410 |

## Statistics & Monitoring

### Real-time Metrics

```python
stats = {
    'packets_received': 0,      # Total packets parsed
    'packets_published': 0,     # Successfully published to Redis
    'malformed_packets': 0,     # Packets requiring recovery
    'recovered_packets': 0,     # Successfully recovered packets
    'redis_errors': 0,          # Redis connection/publish errors
    'serial_errors': 0          # Serial port read errors
}
```

### Health Status Publishing

Every 100 packets, publishes health data:

```json
{
  "type": "health",
  "timestamp": "2025-10-21T10:30:00.000Z",
  "stats": {
    "packets_received": 1500,
    "parser_malformed": 12,
    "parser_recovered": 8,
    "buffer_size": 256
  },
  "status": "healthy"
}
```

## Error Handling

### Serial Communication Errors

```python
try:
    raw_data = ser.readline().decode('utf-8', errors='ignore')
except UnicodeDecodeError:
    stats['serial_errors'] += 1
    logger.warning("Could not decode data packet")
    continue
```

### Redis Connection Errors

```python
try:
    publish_message(REDIS_CHANNELS['telemetry'], message)
except Exception as redis_error:
    stats['redis_errors'] += 1
    logger.error(f"Redis operation error: {redis_error}")
```

### Buffer Management

```python
# Prevent memory issues with large buffers
if len(self.buffer) > 10000:
    logger.warning("Buffer too large, clearing old data")
    self.buffer = self.buffer[-5000:]  # Keep recent data
```

## Usage Examples

### Basic Startup

```bash
cd GroundStation/scrapper
python main.py
```

### Expected Output

```
2025-10-21 10:30:15,123 - INFO - Redis connection established successfully
2025-10-21 10:30:15,124 - INFO - Connected to COM6 at 115200 baud rate
2025-10-21 10:30:15,124 - INFO - Starting data scraping... Press Ctrl+C to stop
--------------------------------------------------
[2025-10-21T10:30:16.123456] Packet #1: {"serial": 1, "temperature": 25.5, ...}
[2025-10-21T10:30:17.234567] Packet #2: {"serial": 2, "pressure": 1013.25, ...}
```

### Testing with Subscriber

Run the test subscriber to verify data flow:

```bash
# Terminal 1: Start gateway
python main.py

# Terminal 2: Start subscriber
python subscriber.py
```

## Edge Case Handling

### Merged Packet Example

**Input**: `{"serial":1,"temp":25}{"serial":2,"temp":26}`

**Processing**:
1. Parser finds first `{` at position 0
2. Counts braces: `{` → 1, `}` → 0 at position 21
3. Extracts first packet: `{"serial":1,"temp":25}`
4. Continues from position 22
5. Extracts second packet: `{"serial":2,"temp":26}`

### Corrupted Data Example

**Input**: `temperature": 25.5, "serial": 1}`

**Recovery**:
1. No opening brace found
2. Increment malformed counter
3. Clear invalid prefix
4. Wait for next valid JSON start

### Partial Packet Example

**Input Stream**:
```
Read 1: `{"serial": 1, "temp`
Read 2: `erature": 25.5}`
```

**Processing**:
1. First read: Incomplete JSON (brace count ≠ 0)
2. Buffer: `{"serial": 1, "temp`
3. Second read: Buffer becomes `{"serial": 1, "temperature": 25.5}`
4. Complete JSON found, extract and parse

## Performance Considerations

### Buffer Size Management

- **Default Limit**: 10,000 characters
- **Cleanup Trigger**: Automatic when limit exceeded
- **Retention**: Keep last 5,000 characters

### CPU Usage Optimization

```python
# Small delay to prevent excessive CPU usage
time.sleep(0.01)  # 10ms delay between reads
```

### Memory Usage

- **JSON Objects**: Parsed and discarded after Redis publish
- **Buffer**: Automatically managed and trimmed
- **Statistics**: Minimal memory footprint

## Integration Points

### With Backend API

The gateway publishes to Redis channels that the backend subscribes to:

```python
# Gateway publishes
publish_message(REDIS_CHANNELS['telemetry'], telemetry_packet)

# Backend subscribes
await pubsub.subscribe('cansat:telemetry')
```

### With Hardware

Expects JSON-formatted telemetry from Arduino Nano:

```json
{"serial": 1, "temperature": 25.5, "pressure": 1013.25, "altitude": 100.0}
```

## Troubleshooting

### Common Issues

1. **Serial Port Not Found**
   ```bash
   # Windows: Check Device Manager
   # Linux: ls /dev/ttyUSB*
   # macOS: ls /dev/cu.usb*
   ```

2. **Permission Denied (Linux)**
   ```bash
   sudo usermod -a -G dialout $USER
   # Logout and login again
   ```

3. **Redis Connection Failed**
   ```bash
   # Check if Redis is running
   docker ps | grep redis
   # Test connection
   redis-cli ping
   ```

4. **High Malformed Packet Rate**
   - Check serial cable connection
   - Verify baud rate matching
   - Inspect Arduino code for JSON formatting

### Debug Mode

Enable detailed logging:

```python
logging.basicConfig(level=logging.DEBUG)
```

### Performance Monitoring

Monitor key metrics:
- **Packet Rate**: packets_received / time
- **Error Rate**: malformed_packets / packets_received
- **Recovery Rate**: recovered_packets / malformed_packets
- **Buffer Health**: Average buffer size over time

## Development & Testing

### Unit Testing

Test the JSON parser with various inputs:

```python
parser = JSONPacketParser()

# Test merged packets
result = parser.add_data('{"serial":1}{"serial":2}')
assert len(result) == 2

# Test partial packets
parser.add_data('{"serial": 1, "temp')
result = parser.add_data('erature": 25.5}')
assert len(result) == 1
```

### Integration Testing

1. **Mock Serial Port**: Use test data streams
2. **Redis Verification**: Confirm message publishing
3. **Error Simulation**: Test recovery mechanisms

### Hardware Testing

Use Arduino code generator for realistic test data:

```cpp
// Upload to Arduino for testing
void loop() {
  Serial.println("{\"serial\": " + String(counter++) + ", \"temperature\": " + String(random(0, 50)) + "}");
  delay(1000);
}
```

## Future Enhancements

### Planned Features

1. **Multi-Port Support**: Handle multiple CANSAT streams
2. **Protocol Detection**: Auto-detect JSON vs binary formats
3. **Advanced Recovery**: Machine learning-based packet reconstruction
4. **Compression**: Real-time data compression for high-frequency telemetry

### Configuration Improvements

1. **Environment Variables**: External configuration
2. **Hot Reload**: Runtime configuration updates
3. **Port Auto-Detection**: Automatic serial port discovery

This documentation provides complete coverage of the Serial Gateway component. For related components, see [Backend API](./backend-api.md) and [Redis Integration](./redis-integration.md).
