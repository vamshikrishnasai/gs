import { useMemo } from "react";
import { MapPin, Navigation } from "lucide-react";

interface TelemetryData {
  serial: number;
  latitude?: number;
  longitude?: number;
  altitude?: number;
}

interface ProcessedTelemetry {
  id: string;
  telemetry: TelemetryData;
  received_at: string;
  source: string;
  processed: boolean;
}

interface TelemetryMapProps {
  data: ProcessedTelemetry[];
  currentPosition?: ProcessedTelemetry | null;
}

export function TelemetryMap({ data, currentPosition }: TelemetryMapProps) {
  const gpsData = useMemo(() => {
    return data
      .filter(packet => 
        packet.telemetry.latitude !== undefined && 
        packet.telemetry.longitude !== undefined &&
        packet.telemetry.latitude !== null &&
        packet.telemetry.longitude !== null
      )
      .slice(0, 100) // Keep last 100 GPS points
      .reverse();
  }, [data]);

  const currentGPS = currentPosition?.telemetry.latitude !== undefined && 
                    currentPosition?.telemetry.longitude !== undefined &&
                    currentPosition?.telemetry.latitude !== null &&
                    currentPosition?.telemetry.longitude !== null
                    ? currentPosition.telemetry 
                    : null;

  const bounds = useMemo(() => {
    if (!gpsData.length) return null;
    
    const lats = gpsData.map(p => p.telemetry.latitude!);
    const lngs = gpsData.map(p => p.telemetry.longitude!);
    
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
      centerLat: (Math.min(...lats) + Math.max(...lats)) / 2,
      centerLng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
    };
  }, [gpsData]);

  if (!gpsData.length) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        <div className="text-center">
          <MapPin className="h-12 w-12 mx-auto mb-2 text-gray-500" />
          <div className="text-lg font-medium">No GPS data</div>
          <div className="text-sm">Waiting for location packets...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-64 bg-slate-900 rounded-lg border border-slate-700 overflow-hidden relative">
      {/* Map placeholder - In a real implementation, you'd use a map library like Leaflet or Mapbox */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-900/20 to-green-900/20">
        
        {/* Current position indicator */}
        {currentGPS && (
          <div className="absolute top-4 left-4 bg-slate-800/90 backdrop-blur-sm rounded-lg p-3 border border-slate-600">
            <div className="flex items-center space-x-2 text-green-400 mb-1">
              <Navigation className="h-4 w-4" />
              <span className="text-sm font-medium">Current Position</span>
            </div>
            <div className="text-xs text-white space-y-1">
              <div>Lat: {currentGPS.latitude!.toFixed(6)}</div>
              <div>Lng: {currentGPS.longitude!.toFixed(6)}</div>
              {currentGPS.altitude !== undefined && currentGPS.altitude !== null && (
                <div>Alt: {currentGPS.altitude.toFixed(1)}m</div>
              )}
            </div>
          </div>
        )}

        {/* Statistics */}
        <div className="absolute top-4 right-4 bg-slate-800/90 backdrop-blur-sm rounded-lg p-3 border border-slate-600">
          <div className="text-sm font-medium text-white mb-1">GPS Statistics</div>
          <div className="text-xs text-slate-300 space-y-1">
            <div>Points: {gpsData.length}</div>
            {bounds && (
              <>
                <div>Range: {((bounds.maxLat - bounds.minLat) * 111000).toFixed(0)}m N-S</div>
                <div>Range: {((bounds.maxLng - bounds.minLng) * 111000 * Math.cos(bounds.centerLat * Math.PI / 180)).toFixed(0)}m E-W</div>
              </>
            )}
          </div>
        </div>

        {/* Flight path visualization */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-3/4 h-3/4 border border-slate-600 rounded-lg bg-slate-800/50">
            
            {/* Draw trajectory points */}
            {gpsData.map((packet, index) => {
              if (!bounds) return null;
              
              const x = ((packet.telemetry.longitude! - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100;
              const y = ((bounds.maxLat - packet.telemetry.latitude!) / (bounds.maxLat - bounds.minLat)) * 100;
              
              const isRecent = index < 10;
              const isCurrent = index === 0;
              
              return (
                <div
                  key={packet.id}
                  className={`absolute w-2 h-2 rounded-full transform -translate-x-1 -translate-y-1 ${
                    isCurrent 
                      ? 'bg-red-400 w-3 h-3 shadow-lg shadow-red-400/50' 
                      : isRecent 
                        ? 'bg-yellow-400' 
                        : 'bg-blue-400 opacity-60'
                  }`}
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                  }}
                  title={`Packet #${packet.telemetry.serial} - ${packet.telemetry.latitude!.toFixed(6)}, ${packet.telemetry.longitude!.toFixed(6)}`}
                />
              );
            })}

            {/* Center crosshair */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-8 h-8 border border-slate-500 rounded-full opacity-30" />
              <div className="absolute w-4 h-0.5 bg-slate-500 opacity-30" />
              <div className="absolute w-0.5 h-4 bg-slate-500 opacity-30" />
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="absolute bottom-4 left-4 bg-slate-800/90 backdrop-blur-sm rounded-lg p-3 border border-slate-600">
          <div className="text-sm font-medium text-white mb-2">Legend</div>
          <div className="space-y-1 text-xs">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-red-400 rounded-full"></div>
              <span className="text-slate-300">Current Position</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-yellow-400 rounded-full"></div>
              <span className="text-slate-300">Recent Points</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-blue-400 rounded-full opacity-60"></div>
              <span className="text-slate-300">Flight Path</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
