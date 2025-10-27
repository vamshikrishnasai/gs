import json
import logging
import sys
import os
import signal
import time
from typing import Dict, Any

# Add the parent directory to sys.path to import config modules
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))

from config.redis_config import get_redis_pubsub, subscribe_to_channel, REDIS_CHANNELS

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class TelemetrySubscriber:
    def __init__(self):
        self.pubsub = None
        self.running = False
        self.stats = {
            'messages_received': 0,
            'telemetry_messages': 0,
            'health_messages': 0,
            'alert_messages': 0,
            'errors': 0
        }
        
    def start(self):
        """Start the subscriber"""
        try:
            # Initialize Redis pub/sub
            self.pubsub = get_redis_pubsub()
            
            # Subscribe to channels
            subscribe_to_channel(self.pubsub, REDIS_CHANNELS['telemetry'])
            subscribe_to_channel(self.pubsub, REDIS_CHANNELS['health'])
            subscribe_to_channel(self.pubsub, REDIS_CHANNELS['alerts'])
            
            logger.info("Subscriber started. Listening for messages...")
            logger.info(f"Subscribed to channels: {list(REDIS_CHANNELS.values())}")
            
            self.running = True
            self._listen()
            
        except Exception as e:
            logger.error(f"Failed to start subscriber: {e}")
            self.stop()
    
    def _listen(self):
        """Listen for messages from Redis pub/sub"""
        try:
            for message in self.pubsub.listen():
                if not self.running:
                    break
                    
                if message['type'] == 'message':
                    self._handle_message(message)
                    
        except KeyboardInterrupt:
            logger.info("Received interrupt signal")
        except Exception as e:
            logger.error(f"Error while listening: {e}")
        finally:
            self.stop()
    
    def _handle_message(self, message: Dict[str, Any]):
        """Handle incoming Redis message"""
        try:
            channel = message['channel']
            data = json.loads(message['data'])
            
            self.stats['messages_received'] += 1
            
            if channel == REDIS_CHANNELS['telemetry']:
                self._handle_telemetry(data)
            elif channel == REDIS_CHANNELS['health']:
                self._handle_health(data)
            elif channel == REDIS_CHANNELS['alerts']:
                self._handle_alert(data)
            
        except json.JSONDecodeError as e:
            self.stats['errors'] += 1
            logger.error(f"Failed to decode JSON message: {e}")
        except Exception as e:
            self.stats['errors'] += 1
            logger.error(f"Error handling message: {e}")
    
    def _handle_telemetry(self, data: Dict[str, Any]):
        """Handle telemetry message"""
        self.stats['telemetry_messages'] += 1
        
        packet_id = data.get('packet_id', 'unknown')
        timestamp = data.get('timestamp', 'unknown')
        telemetry_data = data.get('data', '')
        
        logger.info(f"📡 Telemetry #{packet_id} [{timestamp}]: {telemetry_data}")
        
        # Here you could:
        # - Process the telemetry data
        # - Send to another system
        # - Trigger alerts based on values
        # - Store in a different database
        
    def _handle_health(self, data: Dict[str, Any]):
        """Handle health message"""
        self.stats['health_messages'] += 1
        
        if data.get('type') == 'health':
            stats = data.get('stats', {})
            logger.info(f"💓 Health update: {stats}")
        elif data.get('type') == 'shutdown':
            logger.info(f"🔴 Scrapper shutdown: {data.get('final_stats', {})}")
        
    def _handle_alert(self, data: Dict[str, Any]):
        """Handle alert message"""
        self.stats['alert_messages'] += 1
        
        alert_type = data.get('type', 'unknown')
        message = data.get('message', '')
        
        logger.warning(f"🚨 ALERT [{alert_type}]: {message}")
    
    def stop(self):
        """Stop the subscriber"""
        self.running = False
        
        if self.pubsub:
            try:
                self.pubsub.close()
                logger.info("Pub/sub connection closed")
            except:
                pass
        
        logger.info(f"Final stats: {self.stats}")
        logger.info("Subscriber stopped")

def signal_handler(signum, frame):
    """Handle interrupt signals"""
    logger.info("Received interrupt signal, stopping subscriber...")
    global subscriber
    if subscriber:
        subscriber.stop()
    sys.exit(0)

# Global subscriber instance
subscriber = None

def main():
    global subscriber
    
    # Set up signal handlers
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)
    
    # Create and start subscriber
    subscriber = TelemetrySubscriber()
    
    try:
        subscriber.start()
    except Exception as e:
        logger.error(f"Subscriber error: {e}")
    finally:
        if subscriber:
            subscriber.stop()

if __name__ == "__main__":
    main()
