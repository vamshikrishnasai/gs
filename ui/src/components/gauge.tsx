import React from "react";

export default function GaugeMeter({ value = 0, max = 100, label = "", unit = "" }: { value?: number; max?: number; label?: string; unit?: string }) {
	const pct = Math.max(0, Math.min(1, (value ?? 0) / (max || 1)));
	const angle = -90 + pct * 180;
	return (
		<div className="w-40 h-28 flex flex-col items-center text-sm">
			<svg viewBox="0 0 120 60" className="w-full h-full">
				<defs>
					<linearGradient id="g1" x1="0" x2="1">
						<stop offset="0%" stopColor="#38bdf8" />
						<stop offset="100%" stopColor="#60a5fa" />
					</linearGradient>
				</defs>
				<path d="M10 50 A50 50 0 0 1 110 50" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" strokeLinecap="round" />
				<path d={`M10 50 A50 50 0 0 1 ${10 + 100 * pct} 50`} fill="none" stroke="url(#g1)" strokeWidth="10" strokeLinecap="round" />
				<circle cx={60 + Math.cos((angle * Math.PI) / 180) * 40} cy={50 + Math.sin((angle * Math.PI) / 180) * 40} r="4" fill="#fff" />
			</svg>
			<div className="mt-1 text-xs text-muted-foreground">{label}</div>
			<div className="font-mono text-white text-sm">{(value ?? 0).toFixed(2)} {unit}</div>
		</div>
	);
}
