import redis
import logging

# Redis configuration parameters
REDIS_CONFIG = {
    'host': 'localhost',
    'port': 6379,
    'db': 0,
    'decode_responses': True,
    'socket_timeout': 5,
    'socket_connect_timeout': 5,
    'retry_on_timeout': True
}

# Redis pub/sub channel configuration
REDIS_CHANNELS = {
    'telemetry': 'cansat:telemetry',
    'health': 'cansat:health',
    'alerts': 'cansat:alerts'
}

def get_redis_client():
    """
    Create and return a Redis client instance
    """
    try:
        client = redis.Redis(**REDIS_CONFIG)
        # Test connection
        client.ping()
        logging.info("Successfully connected to Redis")
        return client
    except redis.ConnectionError as e:
        logging.error(f"Failed to connect to Redis: {e}")
        raise
    except Exception as e:
        logging.error(f"Unexpected error connecting to Redis: {e}")
        raise

def get_redis_pubsub():
    """
    Create and return a Redis pub/sub instance
    """
    try:
        client = get_redis_client()
        pubsub = client.pubsub()
        logging.info("Successfully created Redis pub/sub instance")
        return pubsub
    except Exception as e:
        logging.error(f"Failed to create Redis pub/sub: {e}")
        raise

def publish_message(channel, message):
    """
    Publish a message to a Redis channel
    """
    try:
        client = get_redis_client()
        result = client.publish(channel, message)
        logging.debug(f"Published message to {channel}: {result} subscribers")
        return result
    except Exception as e:
        logging.error(f"Failed to publish message to {channel}: {e}")
        raise

def subscribe_to_channel(pubsub, channel):
    """
    Subscribe to a Redis channel
    """
    try:
        pubsub.subscribe(channel)
        logging.info(f"Successfully subscribed to channel: {channel}")
        return True
    except Exception as e:
        logging.error(f"Failed to subscribe to channel {channel}: {e}")
        return False

def test_connection():
    """
    Test Redis connection and return status
    """
    try:
        client = get_redis_client()
        client.ping()
        print("Redis connection successful!")
        return True
    except Exception as e:
        print(f"Redis connection failed: {e}")
        return False

# Create global Redis client instance
redis_client = None

def init_redis():
    """
    Initialize global Redis client
    """
    global redis_client
    try:
        redis_client = get_redis_client()
        return redis_client
    except Exception as e:
        logging.error(f"Failed to initialize Redis client: {e}")
        return None
