import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

interface TelemetryData {
  serial: number;
  ppm?: number;
  temperature?: number;
  ct?: number;
  pressure?: number;
  altitude?: number;
  latitude?: number;
  longitude?: number;
  rotation?: { x: number; y: number; z: number };
  acceleration?: { x: number; y: number; z: number };
}

interface ProcessedTelemetry {
  id: string;
  telemetry: TelemetryData;
  received_at: string;
  source: string; // "mongo", "serial", "random"
  processed: boolean;
  validation_errors?: string[];
  fallback_mode?: boolean;
}

interface DataTableProps {
  data: ProcessedTelemetry[];
}

export function DataTable({ data }: DataTableProps) {
  const [mongoPackets, setMongoPackets] = useState<ProcessedTelemetry[]>([]);

  // 🔹 Load saved MongoDB packets from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("mongo_latest_100");
    if (saved) {
      try {
        setMongoPackets(JSON.parse(saved));
      } catch {
        console.warn("Failed to parse saved MongoDB telemetry data.");
      }
    }
  }, []);

  // 🔹 Filter and store latest 100 MongoDB packets whenever data updates
  useEffect(() => {
    if (data && data.length > 0) {
      const mongoData = data.filter(
        (pkt) => pkt.source === "mongo" || pkt.source === "db"
      );
      if (mongoData.length > 0) {
        const latest100 = [...mongoPackets, ...mongoData].slice(-100);
        setMongoPackets(latest100);
        localStorage.setItem("mongo_latest_100", JSON.stringify(latest100));
      }
    }
  }, [data]);

  // 🧠 Decide which data to render — prefer live data, else fallback to localStorage data
  const displayData = data.length > 0 ? data : mongoPackets;

  if (!displayData.length) {
    return (
      <div className="flex items-center justify-center h-32 text-muted-foreground">
        <div className="text-center">
          <div className="text-lg font-medium">No data available</div>
          <div className="text-sm">Telemetry packets will appear here</div>
        </div>
      </div>
    );
  }

  const formatValue = (value: number | undefined | null, decimals = 2): string =>
    value !== undefined && value !== null ? value.toFixed(decimals) : "—";

  const formatVector = (
    vector: { x: number; y: number; z: number } | undefined | null
  ): string => {
    if (!vector) return "—";
    const x = vector.x ?? 0;
    const y = vector.y ?? 0;
    const z = vector.z ?? 0;
    return `(${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`;
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-700">
            <th className="text-left p-2 font-medium text-slate-300">Serial</th>
            <th className="text-left p-2 font-medium text-slate-300">Time</th>
            <th className="text-left p-2 font-medium text-slate-300">Status</th>
            <th className="text-left p-2 font-medium text-slate-300">Temp (°C)</th>
            <th className="text-left p-2 font-medium text-slate-300">Pressure (hPa)</th>
            <th className="text-left p-2 font-medium text-slate-300">Altitude (m)</th>
            <th className="text-left p-2 font-medium text-slate-300">GPS</th>
            <th className="text-left p-2 font-medium text-slate-300">PPM</th>
            <th className="text-left p-2 font-medium text-slate-300">Acceleration</th>
            <th className="text-left p-2 font-medium text-slate-300">Rotation</th>
          </tr>
        </thead>
        <tbody>
          {displayData.map((packet, index) => (
            <tr
              key={packet.id}
              className={`border-b border-slate-800 hover:bg-slate-800/30 ${
                index % 2 === 0 ? "bg-slate-900/20" : ""
              }`}
            >
              <td className="p-2">
                <span className="font-mono text-white">{packet.telemetry.serial}</span>
              </td>

              <td className="p-2">
                <div className="text-slate-300 text-xs">
                  <div className="font-mono">
                    {new Date(packet.received_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    })}
                  </div>
                  <div className="text-slate-400 text-xs">
                    {new Date(packet.received_at).toLocaleDateString([], {
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                </div>
              </td>

              <td className="p-2">
                <div className="flex items-center space-x-2">
                  {packet.validation_errors && packet.validation_errors.length > 0 ? (
                    <XCircle className="h-4 w-4 text-red-400" />
                  ) : packet.processed ? (
                    <AlertTriangle className="h-4 w-4 text-yellow-400" />
                  ) : (
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        packet.source === "serial" && !packet.fallback_mode
                          ? "text-green-400"
                          : packet.source === "mongo"
                          ? "text-purple-400"
                          : "text-blue-400"
                      }`}
                    />
                  )}

                  <Badge
                    variant="outline"
                    className={`text-xs ${
                      packet.source === "serial" && !packet.fallback_mode
                        ? "border-blue-400 text-blue-400"
                        : packet.source === "mongo"
                        ? "border-purple-400 text-purple-400"
                        : "border-green-400 text-green-400"
                    }`}
                  >
                    {packet.source === "mongo"
                      ? "MongoDB"
                      : packet.source === "serial" && !packet.fallback_mode
                      ? "Serial"
                      : "Random"}
                  </Badge>
                </div>
              </td>

              <td className="p-2">
                <span className="font-mono text-white">
                  {formatValue(packet.telemetry.temperature, 1)}
                </span>
              </td>

              <td className="p-2">
                <span className="font-mono text-white">
                  {formatValue(packet.telemetry.pressure, 1)}
                </span>
              </td>

              <td className="p-2">
                <span className="font-mono text-white">
                  {formatValue(packet.telemetry.altitude, 1)}
                </span>
              </td>

              <td className="p-2">
                {packet.telemetry.latitude !== undefined &&
                packet.telemetry.longitude !== undefined ? (
                  <span className="font-mono text-white text-xs">
                    {packet.telemetry.latitude.toFixed(4)},{" "}
                    {packet.telemetry.longitude.toFixed(4)}
                  </span>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </td>

              <td className="p-2">
                <span className="font-mono text-white">
                  {formatValue(packet.telemetry.ppm)}
                </span>
              </td>

              <td className="p-2">
                <span className="font-mono text-white text-xs">
                  {formatVector(packet.telemetry.acceleration)}
                </span>
              </td>

              <td className="p-2">
                <span className="font-mono text-white text-xs">
                  {formatVector(packet.telemetry.rotation)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
