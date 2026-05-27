import {
  Area, AreaChart, Bar, BarChart, Cell, LabelList, Legend, Pie, PieChart,
  ResponsiveContainer, XAxis, YAxis,
} from "recharts";
import { compact, money } from "../lib/format";
import { Card } from "./ui";

const COLORS = ["#0a84ff", "#34c759", "#ff9f0a", "#ff3b30", "#af52de", "#5ac8fa", "#ffcc00"];

export function ChartCard({
  title,
  children,
  hint,
  action,
}: {
  title: string;
  children: React.ReactNode;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <div className="mb-1 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-ink">{title}</div>
          {hint && <div className="mt-0.5 text-[11px] text-ink-muted">{hint}</div>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </Card>
  );
}

// Donut with an inline legend that shows each value (no hover needed).
export function Donut({ data }: { data: { name: string; value: number; color?: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data.length && total ? data : [{ name: "—", value: 1 }]} dataKey="value" innerRadius={44} outerRadius={66} paddingAngle={2} stroke="none">
              {data.map((d, i) => <Cell key={i} fill={d.color ?? COLORS[i % COLORS.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-semibold leading-none">{total}</span>
          <span className="text-[10px] text-ink-muted">total</span>
        </div>
      </div>
      <ul className="flex-1 space-y-1.5">
        {data.map((d, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color ?? COLORS[i % COLORS.length] }} />
            <span className="flex-1 text-ink-soft">{d.name}</span>
            <span className="font-semibold tabular-nums">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Bar chart with value labels rendered on top of each bar (always visible).
export function ValueBars({ data, money: asMoney = false }: { data: { name: string; value: number; color?: string }[]; money?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 22, right: 8, left: 8, bottom: 0 }}>
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#8e8e93" }} axisLine={false} tickLine={false} />
        <YAxis hide />
        <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
          {data.map((d, i) => <Cell key={i} fill={d.color ?? COLORS[i % COLORS.length]} />)}
          <LabelList dataKey="value" position="top" formatter={(v: number) => (asMoney ? compact(v) : String(v))}
            style={{ fontSize: 11, fontWeight: 600, fill: "#1c1c1e" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Trend area chart (e.g. 6-month revenue) with value labels.
export function Trend({ data }: { data: { month: string; amount: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={190}>
      <AreaChart data={data} margin={{ top: 22, right: 12, left: 12, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a84ff" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#0a84ff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#8e8e93" }} axisLine={false} tickLine={false} />
        <YAxis hide />
        <Area type="monotone" dataKey="amount" stroke="#0a84ff" strokeWidth={2.5} fill="url(#trendFill)" dot={{ r: 3, fill: "#0a84ff" }}>
          <LabelList dataKey="amount" position="top" formatter={(v: number) => compact(v)}
            style={{ fontSize: 10, fontWeight: 600, fill: "#0a84ff" }} />
        </Area>
      </AreaChart>
    </ResponsiveContainer>
  );
}

// Grouped two-series bars (e.g. expected vs received) with labels.
export function GroupedBars({ data }: { data: { name: string; a: number; b: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={190}>
      <BarChart data={data} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barGap={4}>
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#8e8e93" }} axisLine={false} tickLine={false} />
        <YAxis hide />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="a" name="Expected" fill="#c7c7cc" radius={[6, 6, 0, 0]} maxBarSize={40}>
          <LabelList dataKey="a" position="top" formatter={(v: number) => compact(v)} style={{ fontSize: 10, fill: "#8e8e93" }} />
        </Bar>
        <Bar dataKey="b" name="Received" fill="#34c759" radius={[6, 6, 0, 0]} maxBarSize={40}>
          <LabelList dataKey="b" position="top" formatter={(v: number) => compact(v)} style={{ fontSize: 10, fontWeight: 600, fill: "#1c1c1e" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export { money };
