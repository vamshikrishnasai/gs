import React, { useMemo, useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

export function TelemetryChart({ data }: { data?: any[] }) {
  const [storedData, setStoredData] = useState<any[]>([]);

  // Load saved chart data from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("telemetry_chart_data");
    if (saved) {
      try {
        setStoredData(JSON.parse(saved));
      } catch {
        console.warn("Failed to parse saved telemetry data.");
      }
    }
  }, []);

  // Merge new data with stored data
  useEffect(() => {
    if (Array.isArray(data) && data.length > 0) {
      const updated = [...storedData, ...data].slice(-200); // keep only last 200 packets
      setStoredData(updated);
      localStorage.setItem("telemetry_chart_data", JSON.stringify(updated));
    }
  }, [data]);

  // Prepare chartData from storedData
  const chartData = useMemo(() => {
    if (!Array.isArray(storedData)) return [];

    return storedData.map((packet: any, index: number) => {
      if (packet && packet.telemetry) {
        return {
          time: packet.received_at
            ? new Date(packet.received_at).toLocaleTimeString()
            : packet.time ?? `t${index}`,
          serial:
            packet.telemetry.serial ??
            packet.id ??
            packet.serial ??
            index,
          temperature: packet.telemetry.temperature ?? undefined,
          pressure: packet.telemetry.pressure ?? undefined,
          altitude: packet.telemetry.altitude ?? undefined,
          accel_x: packet.telemetry.acceleration?.x ?? undefined,
          accel_y: packet.telemetry.acceleration?.y ?? undefined,
          accel_z: packet.telemetry.acceleration?.z ?? undefined,
          accel_mag: packet.accel_mag ?? undefined,
          rot_x: packet.telemetry.rotation?.x ?? undefined,
          rot_y: packet.telemetry.rotation?.y ?? undefined,
          rot_z: packet.telemetry.rotation?.z ?? undefined,
          ppm: packet.telemetry.ppm ?? undefined,
        };
      }

      return {
        time:
          packet.time ??
          (packet.received_at
            ? new Date(packet.received_at).toLocaleTimeString()
            : `t${index}`),
        serial: packet.serial ?? packet.id ?? index,
        temperature: packet.temperature ?? packet.temp ?? undefined,
        pressure: packet.pressure ?? undefined,
        altitude: packet.altitude ?? undefined,
        accel_x: packet.accel_x ?? undefined,
        accel_y: packet.accel_y ?? undefined,
        accel_mag: packet.accel_mag ?? undefined,
        rot_x: packet.rot_x ?? undefined,
        rot_y: packet.rot_y ?? undefined,
        rot_z: packet.rot_z ?? undefined,
        ppm: packet.ppm ?? undefined,
      };
    });
  }, [storedData]);

  if (!chartData.length) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        <div className="text-center">
          <div className="text-lg font-medium">No telemetry data</div>
          <div className="text-sm">Waiting for incoming packets...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis
            dataKey="time"
            stroke="#9CA3AF"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#9CA3AF"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1F2937",
              border: "1px solid #374151",
              borderRadius: "6px",
              color: "#F9FAFB",
            }}
            labelStyle={{ color: "#D1D5DB" }}
          />
          <Legend />

          {chartData.some((d) => d.temperature !== undefined) && (
            <Line
              type="monotone"
              dataKey="temperature"
              stroke="#EF4444"
              strokeWidth={2}
              dot={false}
              name="Temperature (°C)"
            />
          )}

          {chartData.some((d) => d.pressure !== undefined) && (
            <Line
              type="monotone"
              dataKey="pressure"
              stroke="#3B82F6"
              strokeWidth={2}
              dot={false}
              name="Pressure (hPa)"
            />
          )}

          {chartData.some((d) => d.altitude !== undefined) && (
            <Line
              type="monotone"
              dataKey="altitude"
              stroke="#10B981"
              strokeWidth={2}
              dot={false}
              name="Altitude (m)"
            />
          )}

          {chartData.some((d) => d.ppm !== undefined) && (
            <Line
              type="monotone"
              dataKey="ppm"
              stroke="#8B5CF6"
              strokeWidth={2}
              dot={false}
              name="PPM"
            />
          )}

          {chartData.some((d) => d.accel_mag !== undefined) && (
            <Line
              type="monotone"
              dataKey="accel_mag"
              stroke="#06B6D4"
              strokeWidth={2}
              dot={false}
              name="Acceleration (g)"
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
