from pymongo import MongoClient
import logging

# MongoDB configuration parameters for Docker
MONGO_CONFIG = {
    'host': 'localhost',
    'port': 27017,
    'username': 'admin',  # Docker default root user
    'password': 'password',  # Docker default password
    'database': 'cansat_data',
    'auth_source': 'admin',  # Important: specify admin as auth source
    'serverSelectionTimeoutMS': 5000,
    'connectTimeoutMS': 5000,
    'socketTimeoutMS': 5000
}

def get_mongo_client():
    """
    Create and return a MongoDB client instance
    """
    try:
        if MONGO_CONFIG['username'] and MONGO_CONFIG['password']:
            # Include authSource in connection string for proper authentication
            connection_string = f"mongodb://{MONGO_CONFIG['username']}:{MONGO_CONFIG['password']}@{MONGO_CONFIG['host']}:{MONGO_CONFIG['port']}/{MONGO_CONFIG['database']}?authSource={MONGO_CONFIG['auth_source']}"
            logging.info(f"Connecting to MongoDB with authentication (authSource={MONGO_CONFIG['auth_source']})")
        else:
            connection_string = f"mongodb://{MONGO_CONFIG['host']}:{MONGO_CONFIG['port']}"
            logging.info("Connecting to MongoDB without authentication")
        
        client = MongoClient(
            connection_string,
            serverSelectionTimeoutMS=MONGO_CONFIG['serverSelectionTimeoutMS'],
            connectTimeoutMS=MONGO_CONFIG['connectTimeoutMS'],
            socketTimeoutMS=MONGO_CONFIG['socketTimeoutMS']
        )
        
        # Test connection with admin command
        client.admin.command('ping')
        logging.info("Successfully connected to MongoDB")
        
        # Test database access
        db = client[MONGO_CONFIG['database']]
        test_collection = db.test_connection
        
        # Test insert/delete operation
        test_doc = {"_id": "connection_test", "timestamp": "test"}
        test_collection.insert_one(test_doc)
        test_collection.delete_one({"_id": "connection_test"})
        logging.info("MongoDB insert/delete test successful")
        
        return client
        
    except Exception as e:
        logging.error(f"Failed to connect to MongoDB: {e}")
        raise

def get_database(db_name=None):
    """
    Get database instance
    """
    client = get_mongo_client()
    database_name = db_name or MONGO_CONFIG['database']
    return client[database_name]

def get_collection(collection_name, db_name=None):
    """
    Get collection instance
    """
    db = get_database(db_name)
    return db[collection_name]

def test_connection():
    """
    Test MongoDB connection and return status
    """
    try:
        client = get_mongo_client()
        # Test both connection and database operations
        client.admin.command('ping')
        
        # Test actual database operations
        db = client[MONGO_CONFIG['database']]
        test_collection = db.connection_test
        
        # Insert test document
        result = test_collection.insert_one({"test": True, "timestamp": "connection_test"})
        print(f"✅ MongoDB connection successful! Test insert ID: {result.inserted_id}")
        
        # Clean up test document
        test_collection.delete_one({"_id": result.inserted_id})
        print("✅ Test document cleaned up")
        
        return True
        
    except Exception as e:
        print(f"❌ MongoDB connection failed: {e}")
        return False

# Create global MongoDB client instance
mongo_client = None

def init_mongo():
    """
    Initialize global MongoDB client
    """
    global mongo_client
    try:
        mongo_client = get_mongo_client()
        return mongo_client
    except Exception as e:
        logging.error(f"Failed to initialize MongoDB client: {e}")
        return None
