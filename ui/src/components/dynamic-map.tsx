"use client";

import React, { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";

export default function DynamicMap({ currentPacket }: { currentPacket?: any }) {
	// avoid rendering Leaflet until we're on the client and DOM is ready
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);

		// guard DOM access
		if (typeof document === "undefined" || !document.head) return;

		// inject leaflet CSS once
		const id = "leaflet-css-cdn";
		if (!document.getElementById(id)) {
			const link = document.createElement("link");
			link.id = id;
			link.rel = "stylesheet";
			link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
			link.crossOrigin = "";
			document.head.appendChild(link);
		}

		// ensure default marker icons resolve from CDN (fix common bundler issue)
		if (typeof L !== "undefined" && (L as any).Icon && (L as any).Icon.Default) {
			try {
				// safe delete in case bundler created a getter
				delete (L as any).Icon.Default.prototype._getIconUrl;
			} catch (e) {
				/* ignore */
			}
			(L as any).Icon.Default.mergeOptions({
				iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
				iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
				shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
			});
		}
	}, []);

	// Render placeholder until mounted to avoid calling into Leaflet before DOM is ready
	if (!mounted) {
		return (
			<div className="h-full w-full flex items-center justify-center text-sm text-muted-foreground">
				Loading map…
			</div>
		);
	}

	// safe default position (center) when no GPS yet
	const defaultPosition: [number, number] = [0, 0];
	const hasCoords =
		currentPacket &&
		currentPacket.telemetry &&
		currentPacket.telemetry.latitude != null &&
		currentPacket.telemetry.longitude != null;
	const position: [number, number] = hasCoords
		? [currentPacket.telemetry.latitude, currentPacket.telemetry.longitude]
		: defaultPosition;
	const zoom = hasCoords ? 13 : 2;

	return (
		<MapContainer center={position} zoom={zoom} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
			<TileLayer
				attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
				url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
			/>
			{hasCoords && (
				<Marker position={position}>
					<Popup>
						<div className="font-mono text-xs">
							<strong>Packet:</strong> {currentPacket.id || currentPacket.telemetry.serial || "—"}
							<br />
							<strong>Lat,Lng:</strong> {position[0].toFixed(5)}, {position[1].toFixed(5)}
						</div>
					</Popup>
				</Marker>
			)}
		</MapContainer>
	);
}
