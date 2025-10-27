"use client";
import React from "react";
import { motion } from "framer-motion";

export default function CompassWidget({ rotation }: { rotation?: { x: number; y: number; z: number } }) {
	const yaw = rotation?.z ?? 0;
	return (
		<div className="w-28 h-28 rounded-lg bg-gradient-to-b from-slate-800/60 to-slate-900/40 flex items-center justify-center shadow-glow">
			<motion.div
				animate={{ rotate: yaw }}
				transition={{ type: "spring", stiffness: 70, damping: 12 }}
				className="w-20 h-20 rounded-full bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-xs text-white"
			>
				<div className="font-mono">{Math.round(yaw)}°</div>
			</motion.div>
		</div>
	);
}
