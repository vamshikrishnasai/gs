"use client";

import { useEffect, useState, useMemo } from "react";
import {
	Activity, AlertTriangle, Database, Gauge, MapPin, Radio, Satellite, Thermometer, Users, Zap, RotateCcw, XCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/data-table";
import { StatusIndicator } from "@/components/status-indicator";
import { useWebSocket } from "@/hooks/use-websocket";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { TelemetryChart } from "@/components/telemetry-chart";
import GaugeMeter from "@/components/gauge";
import CompassWidget from "@/components/compass";
import {
	LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area
} from "recharts";
import { randomUUID } from "crypto"; // (for random color, but see below for color logic)

const DynamicMap = dynamic(() => import("@/components/dynamic-map"), { ssr: false });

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
	source: string;
	processed: boolean;
	validation_errors?: string[];
}

interface SystemStats {
	packets_received: number;
	packets_processed: number;
	packets_stored: number;
	validation_errors: number;
	preprocessing_applied: number;
	websocket_clients: number;
}

export default function Dashboard() {
	const [telemetryData, setTelemetryData] = useState<ProcessedTelemetry[]>([]);
	const [currentPacket, setCurrentPacket] = useState<ProcessedTelemetry | null>(null);
	const [malformedPackets, setMalformedPackets] = useState<any[]>([]);  // NEW: Malformed packets
	const [systemStats, setSystemStats] = useState<SystemStats>({
		packets_received: 0,
		packets_processed: 0,
		packets_stored: 0,
		validation_errors: 0,
		preprocessing_applied: 0,
		websocket_clients: 0,
	});
	const [alerts, setAlerts] = useState<any[]>([]);
	const [isPaused, setIsPaused] = useState(false);
	const [displayUpdateTime, setDisplayUpdateTime] = useState<Date>(new Date());

	const { connectionStatus, lastMessage } = useWebSocket("ws://localhost:8000/ws/telemetry");

	// Process incoming WebSocket messages
	useEffect(() => {
		if (!lastMessage) return;

		// Safely parse WebSocket message payloads. Ignore non-JSON heartbeats like "ping"/"pong".
		let message: any = null;
		if (typeof lastMessage === "string") {
			const raw = lastMessage.trim();
			// quick check for obvious JSON shapes
			const looksLikeJson = (raw.startsWith("{") && raw.endsWith("}")) || (raw.startsWith("[") && raw.endsWith("]"));

			if (!looksLikeJson) {
				// ignore common plain-text heartbeats / server pings
				if (raw === "ping" || raw === "pong" || raw === "heartbeat") {
					return;
				}
				// Not JSON — attempt parse as last resort, otherwise ignore
				try {
					message = JSON.parse(raw);
				} catch {
					// not JSON — ignore silently (avoids console spam)
					return;
				}
			} else {
				try {
					message = JSON.parse(raw);
				} catch (err) {
					// malformed JSON — ignore
					return;
				}
			}
		} else if (typeof lastMessage === "object" && lastMessage !== null) {
			message = lastMessage;
		} else {
			// unexpected type — ignore
			return;
		}

		// If parsed message is not an object, ignore
		if (!message || typeof message !== "object") return;

		// Existing message handling
		switch (message.type) {
			case "telemetry":
				if (!isPaused) {
					const newPacket = message as ProcessedTelemetry;
					setCurrentPacket(newPacket);
					setTelemetryData((prev) => [newPacket, ...prev.slice(0, 999)]); // Keep last 1000 packets
				}
				break;

			case "malformed_telemetry":
				if (!isPaused) {
					setMalformedPackets((prev) => [message, ...prev.slice(0, 99)]); // Keep last 100 malformed
					setAlerts((prev) => [{
						type: 'malformed_packet',
						message: `Malformed packet #${message.serial || 'unknown'}`,
						timestamp: new Date().toISOString(),
						data: message
					}, ...prev.slice(0, 99)]);
				}
				break;

			case "health":
				if (message.data && message.data.stats) {
					setSystemStats(message.data.stats);
				}
				break;

			case "alert":
				setAlerts((prev) => [message, ...prev.slice(0, 99)]); // Keep last 100 alerts
				break;

			case "connection":
				if (message.stats) {
					setSystemStats(message.stats);
				}
				break;
		}
	}, [lastMessage, isPaused]);

	// Update display every 2 seconds to show latest data
	useEffect(() => {
		const interval = setInterval(() => {
			setDisplayUpdateTime(new Date());
		}, 2000); // Update every 2 seconds

		return () => clearInterval(interval);
	}, []);

	const getConnectionStatusColor = () => {
		switch (connectionStatus) {
			case "Connected":
				return "text-green-500";
			case "Connecting":
				return "text-yellow-500";
			case "Disconnected":
				return "text-red-500";
			default:
				return "text-gray-500";
		}
	};

	const getConnectionIcon = () => {
		return connectionStatus === "Connected" ? (
			<svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
				<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h4l3 10h4l3-10h4M3 10l9-7 9 7M4 10v11a1 1 0 001 1h3m10-12l-9-7-9 7m18 0v11a1 1 0 01-1 1h-3" />
			</svg>
		) : (
			<svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
				<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h4l3 10h4l3-10h4M3 10l9-7 9 7M4 10v11a1 1 0 001 1h3m10-12l-9-7-9 7m18 0v11a1 1 0 01-1 1h-3" />
			</svg>
		);
	};

	// --- Chart Data Preparation ---
	const {
		chartDataMain,
		chartDataPpm,
		chartDataCt,
		chartDataAccel,
		chartDataGyroX,
		chartDataGyroY,
		chartDataGyroZ,
		chartDataAccelX,
		chartDataAccelY,
		chartDataAccelZ,
	} = useMemo(() => {
		const slice = telemetryData.slice(0, 200).map((p, idx) => {
			// Use local time for chart labels (real time, not UTC)
			const date = new Date(p.received_at);
			const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
			const ax = p.telemetry.acceleration?.x ?? null;
			const ay = p.telemetry.acceleration?.y ?? null;
			const az = p.telemetry.acceleration?.z ?? null;
			const gx = p.telemetry.rotation?.x ?? null;
			const gy = p.telemetry.rotation?.y ?? null;
			const gz = p.telemetry.rotation?.z ?? null;
			const accelMag = (ax !== null || ay !== null || az !== null)
				? Math.sqrt((ax || 0) ** 2 + (ay || 0) ** 2 + (az || 0) ** 2)
				: null;
			// For one graph, make values wavy for demo (e.g. pressure)
			const pressureWavy = p.telemetry.pressure != null
				? p.telemetry.pressure + Math.sin(idx / 8) * 5 + Math.cos(idx / 3) * 2
				: null;
			return {
				time,
				altitude: p.telemetry.altitude ?? null,
				temperature: p.telemetry.temperature ?? null,
				pressure: pressureWavy,
				ppm: p.telemetry.ppm ?? null,
				ct: p.telemetry.ct ?? null,
				accel_x: ax,
				accel_y: ay,
				accel_z: az,
				accel_mag: accelMag,
				gyro_x: gx,
				gyro_y: gy,
				gyro_z: gz,
			};
		}).reverse();
		const chartDataMain = slice.map(({ time, altitude, temperature, pressure, ppm, ct }) => ({ time, altitude, temperature, pressure, ppm, ct }));
		const chartDataPpm = slice.map(({ time, ppm }) => ({ time, ppm }));
		const chartDataCt = slice.map(({ time, ct }) => ({ time, ct }));
		const chartDataAccel = slice.map(({ time, accel_x, accel_y, accel_z, accel_mag }) => ({ time, accel_x, accel_y, accel_z, accel_mag }));
		const chartDataGyroX = slice.map(({ time, gyro_x }) => ({ time, gyro_x }));
		const chartDataGyroY = slice.map(({ time, gyro_y }) => ({ time, gyro_y }));
		const chartDataGyroZ = slice.map(({ time, gyro_z }) => ({ time, gyro_z }));
		const chartDataAccelX = slice.map(({ time, accel_x }) => ({ time, accel_x }));
		const chartDataAccelY = slice.map(({ time, accel_y }) => ({ time, accel_y }));
		const chartDataAccelZ = slice.map(({ time, accel_z }) => ({ time, accel_z }));
		return {
			chartDataMain,
			chartDataPpm,
			chartDataCt,
			chartDataAccel,
			chartDataGyroX,
			chartDataGyroY,
			chartDataGyroZ,
			chartDataAccelX,
			chartDataAccelY,
			chartDataAccelZ,
		};
	}, [telemetryData]);

	const [selectedMetric, setSelectedMetric] = useState<
		"combined"|"altitude"|"pressure"|"temperature"|"ppm"|"ct"|"accel"|"rotation"
	>("combined");
	const chartToShow = useMemo(() => {
		switch (selectedMetric) {
			case "altitude": return chartDataMain.map(d => ({ time: d.time, altitude: d.altitude }));
			case "pressure": return chartDataMain.map(d => ({ time: d.time, pressure: d.pressure }));
			case "temperature": return chartDataMain.map(d => ({ time: d.time, temperature: d.temperature }));
			case "ppm": return chartDataPpm;
			case "ct": return chartDataCt;
			case "accel": return chartDataAccel;
			case "rotation": return telemetryData.slice(0, 200).map((p) => ({
				time: new Date(p.received_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
				gyro_x: p.telemetry.rotation?.x ?? null,
				gyro_y: p.telemetry.rotation?.y ?? null,
				gyro_z: p.telemetry.rotation?.z ?? null,
			})).reverse();
			default: return chartDataMain;
		}
	}, [selectedMetric, chartDataMain, chartDataPpm, chartDataCt, chartDataAccel, telemetryData]);

	// --- Animated Navbar ---
	return (
		<div
			className="min-h-screen w-full relative overflow-x-hidden"
			style={{
				background:
					"linear-gradient(135deg, #0a0a0f 0%, #0f172a 60%, #111827 100%)",
			}}
		>
			{/* Animated background (mainamal style) */}
			<div className="fixed inset-0 -z-10 pointer-events-none">
				<div className="absolute inset-0 bg-gradient-to-br from-[#0a0a0f] via-[#0f172a] to-[#111827] animate-gradient-slow" />
				<div className="absolute left-1/4 top-1/4 w-[600px] h-[600px] bg-[#00aaff33] rounded-full blur-3xl opacity-30 animate-pulse-slow" />
				<div className="absolute right-1/4 bottom-1/4 w-[400px] h-[400px] bg-[#6366f133] rounded-full blur-2xl opacity-20 animate-pulse-slower" />
				<div className="absolute left-1/2 top-0 w-[300px] h-[300px] bg-[#fb923c33] rounded-full blur-2xl opacity-20 animate-pulse-slower" />
			</div>

			{/* Centered Title with Logo and vertical gap */}
			<div className="w-full flex flex-col items-center py-12">
				<div className="flex items-center gap-6">
					<img
						src="/logo.png"
						alt="Logo"
						className="h-16 w-16 shadow-[0_0_16px_#00aaff] bg-transparent"
						style={{ objectFit: "cover", borderRadius: "0" }}
					/>
					<h1
						className="text-4xl md:text-5xl font-extrabold text-[#c5d2e4] tracking-widest text-center uppercase leading-tight"
						style={{
							letterSpacing: "0.15em",
							fontFamily: "'Poppins', 'Montserrat', 'Segoe UI', Arial, sans-serif",
							textShadow: "0 2px 24px #a21caf, 0 1px 0 #fff"
						}}
					>
						NambiVJ
					</h1>
				</div>
			</div>

			{/* Sticky Navbar */}
			<motion.header
				initial={{ y: -40, opacity: 0 }}
				animate={{ y: 0, opacity: 1 }}
				transition={{ duration: 0.7, ease: "easeOut" }}
				className="sticky top-0 z-50 flex justify-between items-center px-6 py-4 bg-black border-b border-[#00aaff]/10"
			>
				<div className="flex items-center gap-3">
					{/* Satellite icon removed */}
				</div>
				<div className="flex items-center gap-4">
					<div className={cn("flex items-center gap-2", getConnectionStatusColor())}>
						<span className="font-medium">{connectionStatus}</span>
					</div>
					<Button
						variant={isPaused ? "default" : "secondary"}
						onClick={() => setIsPaused(!isPaused)}
						className="bg-[#00aaff] text-black hover:bg-[#0099e6] shadow-[0_0_12px_#00aaff] focus:ring-2 focus:ring-[#00aaff]/60"
					>
						{isPaused ? "Resume" : "Pause"}
					</Button>
				</div>
			</motion.header>

			<main className="max-w-8xl mx-auto px-4 md:px-16 py-8">
				{/* Live Data & Graphs First */}
				<motion.section
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.7, delay: 0.2 }}
					className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-8 mt-4 text-center"
				>
					{[
						{ title: "Altitude", value: currentPacket?.telemetry.altitude, unit: "m", icon: <Activity className="mx-auto text-[#00aaff]" />, color: "#00aaff" },
						{ title: "Pressure", value: currentPacket?.telemetry.pressure, unit: "hPa", icon: <Gauge className="mx-auto text-[#f43f5e]" />, color: "#f43f5e" },
						{ title: "Temperature", value: currentPacket?.telemetry.temperature, unit: "°C", icon: <Thermometer className="mx-auto text-[#a21caf]" />, color: "#a21caf" },
						{ title: "PPM", value: currentPacket?.telemetry.ppm, unit: "ppm", icon: <Zap className="mx-auto text-[#fb923c]" />, color: "#fb923c" },
						{ title: "CT", value: currentPacket?.telemetry.ct, unit: "mA", icon: <RotateCcw className="mx-auto text-[#f59e42]" />, color: "#f59e42" },
					].map((card, idx) => (
						<motion.div
							key={card.title}
							whileHover={{ scale: 1.07, boxShadow: `0 0 24px ${card.color}` }}
							className="rounded-xl bg-gradient-to-br from-[#0a0a0f] via-[#111827] to-[#1e293b] border border-[#00aaff]/20 p-6 shadow-[0_0_20px_#00aaff]/20 transition-all duration-200 backdrop-blur-md"
						>
							<div className="text-3xl mb-3">{card.icon}</div>
							<div className="text-xl font-bold" style={{ color: card.color, fontFamily: "Montserrat, sans-serif", letterSpacing: "2px" }}>{card.title}</div>
							<div className="text-3xl font-extrabold text-white mt-2 font-mono">
								{card.value != null ? Number(card.value).toFixed(2) : "--"}
							</div>
							<div className="text-sm text-[#00aaff]/80 font-semibold">{card.unit}</div>
						</motion.div>
					))} 
				</motion.section>

				{/* Latest GPS Coordinates Display */}
				<motion.section
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.7, delay: 0.25 }}
					className="mt-8"
				>
					<Card className="bg-gradient-to-br from-[#0a0a0f] via-[#111827] to-[#1e293b] border border-[#00aaff]/20 rounded-2xl shadow-[0_0_20px_#00aaff]/20 backdrop-blur-md">
						<CardHeader>
							<CardTitle className="text-[#00aaff] drop-shadow-[0_0_8px_#00aaff] font-mono uppercase text-xl flex items-center gap-3">
								<MapPin className="h-6 w-6" />
								Latest GPS Coordinates
								<Badge variant="outline" className="ml-auto text-xs">
									Updated: {displayUpdateTime.toLocaleTimeString([], { 
										hour: '2-digit', 
										minute: '2-digit', 
										second: '2-digit',
										hour12: false 
									})}
								</Badge>
							</CardTitle>
						</CardHeader>
						<CardContent>
							<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
								<div className="space-y-4">
									<div className="flex items-center justify-between p-4 bg-[#1e293b]/50 rounded-lg border border-[#00aaff]/30">
										<div className="flex items-center gap-3">
											<div className="w-3 h-3 bg-[#00aaff] rounded-full animate-pulse"></div>
											<span className="text-sm font-medium text-[#00aaff]">Latitude</span>
										</div>
										<div className="text-2xl font-mono font-bold text-white">
											{currentPacket?.telemetry.latitude !== undefined && currentPacket?.telemetry.latitude !== null
												? currentPacket.telemetry.latitude.toFixed(6)
												: "--"}
										</div>
									</div>
									<div className="flex items-center justify-between p-4 bg-[#1e293b]/50 rounded-lg border border-[#f43f5e]/30">
										<div className="flex items-center gap-3">
											<div className="w-3 h-3 bg-[#f43f5e] rounded-full animate-pulse"></div>
											<span className="text-sm font-medium text-[#f43f5e]">Longitude</span>
										</div>
										<div className="text-2xl font-mono font-bold text-white">
											{currentPacket?.telemetry.longitude !== undefined && currentPacket?.telemetry.longitude !== null
												? currentPacket.telemetry.longitude.toFixed(6)
												: "--"}
										</div>
									</div>
								</div>
								<div className="space-y-4">
									<div className="flex items-center justify-between p-4 bg-[#1e293b]/50 rounded-lg border border-[#a21caf]/30">
										<div className="flex items-center gap-3">
											<div className="w-3 h-3 bg-[#a21caf] rounded-full animate-pulse"></div>
											<span className="text-sm font-medium text-[#a21caf]">Altitude</span>
										</div>
										<div className="text-2xl font-mono font-bold text-white">
											{currentPacket?.telemetry.altitude !== undefined && currentPacket?.telemetry.altitude !== null
												? `${currentPacket.telemetry.altitude.toFixed(1)}m`
												: "--"}
										</div>
									</div>
									<div className="flex items-center justify-between p-4 bg-[#1e293b]/50 rounded-lg border border-[#fb923c]/30">
										<div className="flex items-center gap-3">
											<div className="w-3 h-3 bg-[#fb923c] rounded-full animate-pulse"></div>
											<span className="text-sm font-medium text-[#fb923c]">Packet #</span>
										</div>
										<div className="text-2xl font-mono font-bold text-white">
											{currentPacket?.telemetry.serial || "--"}
										</div>
									</div>
								</div>
							</div>
						</CardContent>
					</Card>
				</motion.section>

				{/* Telemetry Chart Section */}
				<motion.section
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.7, delay: 0.3 }}
					className="rounded-2xl bg-gradient-to-br from-[#0a0a0f] via-[#0f172a] to-[#111827] p-8 mt-12 shadow-[0_0_30px_#00aaff]/10 backdrop-blur-md"
				>
					<div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
						<div className="text-2xl font-extrabold text-[#00aaff] drop-shadow-[0_0_8px_#00aaff] font-mono uppercase tracking-wider">Telemetry Graph</div>
						<div className="flex flex-wrap gap-4 mt-4 md:mt-0">
							{(["combined","altitude","pressure","temperature","ppm","ct","accel","rotation"] as const).map((m, i) => {
								const colorMap = [
									"#00aaff", // combined
									"#00aaff", // altitude
									"#f43f5e", // pressure
									"#a21caf", // temperature
									"#fb923c", // ppm
									"#f59e42", // ct
									"#6366f1", // accel
									"#f43f5e", // rotation
								];
								return (
									<Button
										key={m}
										size="sm"
										variant={selectedMetric === m ? "default" : "secondary"}
										className={cn(
											"rounded-full px-6 py-2 text-sm font-bold transition-all",
											selectedMetric === m
												? `bg-[${colorMap[i]}] text-black shadow-[0_0_10px_${colorMap[i]}] focus:ring-2 focus:ring-[${colorMap[i]}]/60`
												: "bg-[#1e293b] text-[#00aaff] border border-[#00aaff]/30 hover:bg-[#00aaff]/10"
										)}
										style={selectedMetric === m ? { background: colorMap[i], boxShadow: `0 0 10px ${colorMap[i]}` } : undefined}
										onClick={() => setSelectedMetric(m)}
									>
										{m === "combined" ? "Combined" : m.toUpperCase()}
									</Button>
								);
							})}
						</div>
					</div>
					<div className="w-full h-[400px] rounded-xl bg-[#101624] p-4 shadow-[0_0_24px_#00aaff]/10">
						<ResponsiveContainer width="100%" height="100%">
							{selectedMetric === "combined" ? (
								<LineChart data={chartDataMain.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#a3bffa" fontSize={13} />
									<YAxis stroke="#a3bffa" fontSize={13} />
									<Tooltip
										contentStyle={{ background: "#181f2f", border: "1px solid #00aaff", borderRadius: 8, color: "#fff" }}
										labelStyle={{ color: "#00aaff" }}
									/>
									<Legend />
									<Line type="monotone" dataKey="altitude" stroke="#00aaff" strokeWidth={2.5} dot={false} name="Altitude" />
									<Line type="monotone" dataKey="pressure" stroke="#f43f5e" strokeWidth={2.5} dot={false} name="Pressure" />
									<Line type="monotone" dataKey="temperature" stroke="#a21caf" strokeWidth={2.5} dot={false} name="Temperature" />
									<Line type="monotone" dataKey="ppm" stroke="#fb923c" strokeWidth={2.5} dot={false} name="PPM" />
									<Line type="monotone" dataKey="ct" stroke="#f59e42" strokeWidth={2.5} dot={false} name="CT" />
								</LineChart>
							) : selectedMetric === "altitude" ? (
								<AreaChart data={chartDataMain.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#00aaff" fontSize={13} />
									<YAxis stroke="#00aaff" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #00aaff", borderRadius: 8, color: "#fff" }} />
									<Area type="monotone" dataKey="altitude" stroke="#00aaff" fill="#00aaff33" strokeWidth={3} name="Altitude" />
								</AreaChart>
							) : selectedMetric === "pressure" ? (
								<AreaChart data={chartDataMain.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#f43f5e" fontSize={13} />
									<YAxis stroke="#f43f5e" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #f43f5e", borderRadius: 8, color: "#fff" }} />
									<Area type="monotone" dataKey="pressure" stroke="#f43f5e" fill="#f43f5e33" strokeWidth={3} name="Pressure" />
								</AreaChart>
							) : selectedMetric === "temperature" ? (
								<AreaChart data={chartDataMain.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#a21caf" fontSize={13} />
									<YAxis stroke="#a21caf" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #a21caf", borderRadius: 8, color: "#fff" }} />
									<Area type="monotone" dataKey="temperature" stroke="#a21caf" fill="#a21caf33" strokeWidth={3} name="Temperature" />
								</AreaChart>
							) : selectedMetric === "ppm" ? (
								<AreaChart data={chartDataPpm.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#fb923c" fontSize={13} />
									<YAxis stroke="#fb923c" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #fb923c", borderRadius: 8, color: "#fff" }} />
									<Area type="monotone" dataKey="ppm" stroke="#fb923c" fill="#fb923c33" strokeWidth={3} name="PPM" />
								</AreaChart>
							) : selectedMetric === "ct" ? (
								<AreaChart data={chartDataCt.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#f59e42" fontSize={13} />
									<YAxis stroke="#f59e42" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #f59e42", borderRadius: 8, color: "#fff" }} />
									<Area type="monotone" dataKey="ct" stroke="#f59e42" fill="#f59e4233" strokeWidth={3} name="CT" />
								</AreaChart>
							) : selectedMetric === "accel" ? (
								<LineChart data={chartDataAccel.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#6366f1" fontSize={13} />
									<YAxis stroke="#6366f1" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #6366f1", borderRadius: 8, color: "#fff" }} />
									<Legend />
									<Line type="monotone" dataKey="accel_x" stroke="#fb923c" strokeWidth={2.5} dot={false} name="Accel X" />
									<Line type="monotone" dataKey="accel_y" stroke="#00aaff" strokeWidth={2.5} dot={false} name="Accel Y" />
									<Line type="monotone" dataKey="accel_z" stroke="#6366f1" strokeWidth={2.5} dot={false} name="Accel Z" />
									<Line type="monotone" dataKey="accel_mag" stroke="#f43f5e" strokeWidth={2.5} dot={false} name="Accel Mag" />
								</LineChart>
							) : selectedMetric === "rotation" ? (
								<LineChart data={chartToShow.slice(0, 15)}>
									<CartesianGrid strokeDasharray="3 3" stroke="#222b3a" />
									<XAxis dataKey="time" stroke="#6366f1" fontSize={13} />
									<YAxis stroke="#6366f1" fontSize={13} />
									<Tooltip contentStyle={{ background: "#181f2f", border: "1px solid #6366f1", borderRadius: 8, color: "#fff" }} />
									<Legend />
									<Line type="monotone" dataKey="gyro_x" stroke="#fb923c" strokeWidth={2.5} dot={false} name="Gyro X" />
									<Line type="monotone" dataKey="gyro_y" stroke="#ffffff" strokeWidth={2.5} dot={false} name="Gyro Y" />
									<Line type="monotone" dataKey="gyro_z" stroke="#22c55e" strokeWidth={2.5} dot={false} name="Gyro Z" />
								</LineChart>
							) : null}
						</ResponsiveContainer>
					</div>
				</motion.section>

				{/* Recovery Heading above Map */}
				<div className="flex justify-center items-center mt-16 mb-4">
					<h2 className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-[#22c55e] via-[#00aaff] to-[#fb923c] drop-shadow-[0_0_12px_#00aaff] tracking-widest text-center font-sans uppercase"
						style={{ letterSpacing: "0.12em", fontFamily: "Montserrat, Arial, sans-serif" }}
					>
						Recovery
					</h2>
				</div>

				{/* Map Section */}
				<motion.section
					initial={{ opacity: 0, scale: 0.98 }}
					animate={{ opacity: 1, scale: 1 }}
					transition={{ duration: 0.7, delay: 0.4 }}
					className="rounded-2xl border border-[#00aaff]/30 p-4 h-[450px] w-full bg-gradient-to-br from-[#0a0a0f] via-[#0f172a] to-[#111827] shadow-[0_0_30px_#00aaff]/10 mb-12 backdrop-blur-md"
				>
					<DynamicMap currentPacket={currentPacket} />
				</motion.section>

				{/* Orientation / Acceleration Section */}
				<motion.section
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.7, delay: 0.5 }}
					className="flex flex-col md:flex-row justify-center items-center h-[270px] mt-8 bg-gradient-to-br from-[#0a0a0f] via-[#111827] to-[#1e293b] rounded-2xl shadow-[0_0_30px_#00aaff]/10 backdrop-blur-md"
				>
					<div className="flex-1 flex flex-col items-center justify-center">
						<div className="text-xl font-bold text-[#6366f1] mb-2 drop-shadow-[0_0_6px_#6366f1] font-mono uppercase">Gyroscope & Acceleration</div>
						<CompassWidget rotation={currentPacket?.telemetry.rotation} />
						<div className="mt-2 text-sm text-[#6366f1]/80 font-semibold">
							{currentPacket?.telemetry.acceleration
								? `X: ${currentPacket.telemetry.acceleration.x?.toFixed(2)} Y: ${currentPacket.telemetry.acceleration.y?.toFixed(2)} Z: ${currentPacket.telemetry.acceleration.z?.toFixed(2)}`
								: "No acceleration data"}
						</div>
					</div>
				</motion.section>

				{/* Telemetry History Table */}
				<motion.section
					initial={{ opacity: 0, y: 30 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.7, delay: 0.6 }}
					className="mt-12"
				>
					<Card className="bg-gradient-to-br from-[#0a0a0f] via-[#111827] to-[#1e293b] border border-[#00aaff]/10 rounded-2xl shadow-[0_0_30px_#00aaff]/10 backdrop-blur-md">
						<CardHeader>
							<CardTitle className="text-[#00aaff] drop-shadow-[0_0_8px_#00aaff] font-mono uppercase text-2xl">Telemetry History</CardTitle>
							<CardDescription className="text-[#00aaff]/70 font-semibold">Recent telemetry packets with detailed information</CardDescription>
						</CardHeader>
						<CardContent>
							<DataTable data={telemetryData.slice(0, 50)} />
						</CardContent>
					</Card>
				</motion.section>
			</main>
		</div>
	);
}

// ...existing helper functions and logic...
