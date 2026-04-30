"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type SignalPoint = {
  symbol: string;
  expected_return: number;
};

export function ReturnsChart({ data }: { data: SignalPoint[] }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-72 w-full rounded-[28px] surface-soft" />;
  }

  return (
    <div className="h-72 min-w-0 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="rgba(148, 163, 184, 0.1)" vertical={false} />
          <XAxis dataKey="symbol" tick={{ fill: "#9fb0c2", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis
            tickFormatter={(value) => `${(Number(value) * 100).toFixed(0)}%`}
            tick={{ fill: "#9fb0c2", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value) => `${(Number(value) * 100).toFixed(2)}%`}
            contentStyle={{
              background: "rgba(7, 17, 29, 0.92)",
              border: "1px solid rgba(148, 163, 184, 0.18)",
              borderRadius: 12,
            }}
          />
          <Bar dataKey="expected_return" radius={[6, 6, 0, 0]} fill="#f59e0b" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
