import {
  Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

export interface SparkPoint { x: string; y: number }

/** Recurring revenue line chart — soft orange fill, monthly x ticks. */
export function Spark({ data }: { data: SparkPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="muddato-spark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#e07347" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#e07347" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="x" axisLine={false} tickLine={false} stroke="#9aa1ad" fontSize={11} />
        <YAxis hide />
        <Tooltip
          cursor={{ stroke: 'rgba(20,22,28,0.1)' }}
          contentStyle={{
            borderRadius: 12, borderColor: 'rgba(20,22,28,0.08)', background: '#fff', fontSize: 12,
          }}
        />
        <Area
          type="monotone"
          dataKey="y"
          stroke="#e07347"
          strokeWidth={2}
          fill="url(#muddato-spark)"
          dot={{ r: 3, stroke: '#e07347', fill: '#fff', strokeWidth: 2 }}
          activeDot={{ r: 5 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
