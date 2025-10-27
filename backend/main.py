from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from datetime import datetime
from motor.motor_asyncio import AsyncIOMotorClient
import uuid
import asyncio
import logging

# ===========================
#  Setup
# ===========================
app = FastAPI(title="CANSAT Telemetry API", version="2.0")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("telemetry")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # allow React UI access
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ===========================
#  MongoDB connection
# ===========================
MONGO_URI = "mongodb://localhost:27017"
DB_NAME = "cansat"
COLLECTION_NAME = "telemetry"

class AppState:
    def __init__(self):
        self.mongo_client: Optional[AsyncIOMotorClient] = None
        self.telemetry_collection = None
        self.ws_clients: List[WebSocket] = []

app_state = AppState()


@app.on_event("startup")
async def connect_mongo():
    app_state.mongo_client = AsyncIOMotorClient(MONGO_URI)
    db = app_state.mongo_client[DB_NAME]
    app_state.telemetry_collection = db[COLLECTION_NAME]
    logger.info("✅ Connected to MongoDB")


@app.on_event("shutdown")
async def disconnect_mongo():
    if app_state.mongo_client:
        app_state.mongo_client.close()
        logger.info("🛑 MongoDB connection closed")


# ===========================
#  Pydantic Models
# ===========================
class Vector3D(BaseModel):
    x: float
    y: float
    z: float


class TelemetryData(BaseModel):
    serial: int
    ppm: Optional[float] = None
    temperature: Optional[float] = None
    ct: Optional[float] = None
    pressure: Optional[float] = None
    altitude: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    rotation: Optional[Vector3D] = None
    acceleration: Optional[Vector3D] = None


class ProcessedTelemetry(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    telemetry: TelemetryData
    received_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    source: str = "mongo"  # "mongo", "serial", or "random"
    processed: bool = False
    validation_errors: Optional[List[str]] = []
    fallback_mode: Optional[bool] = False


# ===========================
#  Utility: WebSocket broadcast
# ===========================
async def broadcast_to_websockets(message: dict):
    living_clients = []
    for ws in app_state.ws_clients:
        try:
            await ws.send_json(message)
            living_clients.append(ws)
        except Exception:
            logger.warning("⚠️ WebSocket client disconnected")
    app_state.ws_clients = living_clients


# ===========================
#  Store telemetry in MongoDB
# ===========================
async def store_telemetry(packet: ProcessedTelemetry):
    if app_state.telemetry_collection is None:
        logger.error("MongoDB not initialized")
        return
    try:
        doc = packet.dict()
        doc["_id"] = packet.id
        await app_state.telemetry_collection.update_one(
            {"_id": packet.id},
            {"$set": doc},
            upsert=True
        )
    except Exception as e:
        logger.error(f"Mongo insert error: {e}")


# ===========================
#  REST Endpoints
# ===========================
@app.get("/api/telemetry/recent", response_model=List[ProcessedTelemetry])
async def get_recent_telemetry(limit: int = Query(100, ge=1, le=1000)):
    """
    Get the latest telemetry packets from MongoDB (default: 100)
    Returns a list directly compatible with the React DataTable.
    """
    try:
        if app_state.telemetry_collection is None:
            raise HTTPException(status_code=503, detail="MongoDB not available")

        cursor = app_state.telemetry_collection.find({}, {"_id": 0}).sort("received_at", -1).limit(limit)
        packets = await cursor.to_list(length=limit)

        processed_packets = []
        for p in packets:
            processed_packets.append({
                "id": p.get("id", str(uuid.uuid4())),
                "telemetry": p.get("telemetry", {}),
                "received_at": p.get("received_at", datetime.utcnow().isoformat()),
                "source": p.get("source", "mongo"),
                "processed": p.get("processed", False),
                "validation_errors": p.get("validation_errors", []),
                "fallback_mode": p.get("fallback_mode", False),
            })

        return processed_packets

    except Exception as e:
        logger.error(f"Error fetching telemetry: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/telemetry")
async def post_telemetry(packet: ProcessedTelemetry):
    """
    Receive new telemetry (from serial or random generator)
    Stores to MongoDB and broadcasts to WebSocket clients
    """
    try:
        await store_telemetry(packet)
        await broadcast_to_websockets(packet.dict())
        return {"status": "ok", "id": packet.id}
    except Exception as e:
        logger.error(f"Error storing telemetry: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/telemetry/sync")
async def sync_local_telemetry(packets: List[ProcessedTelemetry]):
    """
    Receive cached localStorage packets from frontend
    and insert them into MongoDB if not already stored.
    """
    if app_state.telemetry_collection is None:
        raise HTTPException(status_code=503, detail="MongoDB not available")

    inserted_count = 0
    for pkt in packets:
        existing = await app_state.telemetry_collection.find_one({"_id": pkt.id})
        if not existing:
            await app_state.telemetry_collection.insert_one(pkt.dict())
            inserted_count += 1

    return {"inserted": inserted_count, "total_received": len(packets)}


# ===========================
#  WebSocket for live data
# ===========================
@app.websocket("/ws/telemetry")
async def telemetry_ws(ws: WebSocket):
    await ws.accept()
    app_state.ws_clients.append(ws)
    logger.info("🔌 WebSocket client connected")

    try:
        while True:
            data = await ws.receive_json()
            packet = ProcessedTelemetry(**data)
            await store_telemetry(packet)
            await broadcast_to_websockets(packet.dict())
    except WebSocketDisconnect:
        app_state.ws_clients.remove(ws)
        logger.info("❌ WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        if ws in app_state.ws_clients:
            app_state.ws_clients.remove(ws)
