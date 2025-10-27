// MongoDB initialization script
db = db.getSiblingDB('cansat_data');

// Create collections with validation
db.createCollection('telemetry', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['telemetry', 'received_at', 'source'],
      properties: {
        telemetry: {
          bsonType: 'object',
          required: ['serial'],
          properties: {
            serial: { bsonType: 'int' }
          }
        },
        received_at: { bsonType: 'date' },
        source: { bsonType: 'string' }
      }
    }
  }
});

db.createCollection('malformed_packets', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['received_at', 'error_message', 'original_data'],
      properties: {
        received_at: { bsonType: 'date' },
        error_message: { bsonType: 'string' },
        original_data: { bsonType: 'object' }
      }
    }
  }
});

// Create indexes for performance
db.telemetry.createIndex({ 'telemetry.serial': 1 });
db.telemetry.createIndex({ 'received_at': -1 });
db.telemetry.createIndex({ 'source': 1 });

db.malformed_packets.createIndex({ 'received_at': -1 });
db.malformed_packets.createIndex({ 'source': 1 });
db.malformed_packets.createIndex({ 'packet_id': 1 });

// Create TTL index for malformed packets (optional - keeps only last 30 days)
db.malformed_packets.createIndex({ 'received_at': 1 }, { expireAfterSeconds: 2592000 });

print('MongoDB initialization completed successfully');
