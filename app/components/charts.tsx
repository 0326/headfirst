import { useEffect, useState } from "react";
import {
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Scatter,
	ScatterChart,
	Tooltip,
	XAxis,
	YAxis,
	ZAxis,
} from "recharts";

/**
 * Charts are interactive islands: they render only after hydration to avoid
 * SSR/Recharts (window-dependent) markup mismatch. The surrounding page is
 * fully server-rendered for GEO; only the chart hydrates.
 */
function useMounted() {
	const [m, setM] = useState(false);
	// Hydration gate: flip to true once on the client so SSR markup (which can't
	// run Recharts' window-dependent layout) matches the first server render.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- canonical hydration gate
		setM(true);
	}, []);
	return m;
}

const AXIS = "#9a958a";
const GRID = "#e7e3d8";

export function GrowthChart({
	data,
}: {
	data: { label: string; value: number }[];
}) {
	const mounted = useMounted();
	if (!mounted) return <ChartSkeleton />;
	return (
		<ResponsiveContainer width="100%" height={240}>
			<LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
				<CartesianGrid stroke={GRID} vertical={false} />
				<XAxis dataKey="label" stroke={AXIS} fontSize={12} tickLine={false} />
				<YAxis stroke={AXIS} fontSize={12} tickLine={false} width={48} />
				<Tooltip
					contentStyle={{
						borderRadius: 8,
						border: "1px solid #e7e3d8",
						fontSize: 12,
					}}
				/>
				<Line
					type="monotone"
					dataKey="value"
					stroke="#cc785c"
					strokeWidth={2}
					dot={false}
				/>
			</LineChart>
		</ResponsiveContainer>
	);
}

interface ScatterPoint {
	model: string;
	sim: number;
	real: number;
}

interface ScatterTooltipProps {
	active?: boolean;
	payload?: ReadonlyArray<{ payload?: ScatterPoint }>;
}

function ScatterTooltip({ active, payload }: ScatterTooltipProps) {
	const point = active ? payload?.[0]?.payload : undefined;
	if (!point) return null;
	const gap = point.real - point.sim;
	return (
		<div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-sm">
			<div className="font-medium text-ink">{point.model}</div>
			<div className="tnum text-muted">Simulation: {point.sim.toFixed(1)}%</div>
			<div className="tnum text-muted">Real-world: {point.real.toFixed(1)}%</div>
			<div className="tnum text-faint">Gap: {gap >= 0 ? "+" : ""}{gap.toFixed(1)} pp</div>
		</div>
	);
}

export function SimVsRealScatter({
	data,
}: {
	data: ScatterPoint[];
}) {
	const mounted = useMounted();
	if (!mounted) return <ChartSkeleton />;
	return (
		<ResponsiveContainer width="100%" height={320}>
			<ScatterChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
				<CartesianGrid stroke={GRID} />
				<XAxis
					type="number"
					dataKey="sim"
					name="Simulation"
					unit="%"
					stroke={AXIS}
					fontSize={12}
					domain={[0, 100]}
				>
				</XAxis>
				<YAxis
					type="number"
					dataKey="real"
					name="Real-world"
					unit="%"
					stroke={AXIS}
					fontSize={12}
					domain={[0, 100]}
				/>
				<ZAxis range={[80, 80]} />
				<Tooltip
					cursor={{ strokeDasharray: "3 3" }}
					content={<ScatterTooltip />}
				/>
				<Scatter data={data} fill="#cc785c" />
			</ScatterChart>
		</ResponsiveContainer>
	);
}

function ChartSkeleton() {
	return (
		<div className="h-[240px] w-full animate-pulse rounded-lg bg-surface-soft" />
	);
}
