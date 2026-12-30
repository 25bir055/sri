"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money } from "../data";

export type DailyPoint = {
  date: string;
  label: string;
  revenue: number;
  orders: number;
};

export type StatusPoint = {
  status: string;
  count: number;
};

const STATUS_COLORS: Record<string, string> = {
  pending: "#d97706",
  confirmed: "#2563eb",
  shipped: "#7c3aed",
  delivered: "#059669",
  cancelled: "#dc2626",
};

export function SalesTrendChart({ data }: { data: DailyPoint[] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[#eadfd6] bg-[#fffaf2] text-sm text-[#766967]">
        No paid or delivered order data yet for this period.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="wineFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#800020" stopOpacity={0.32} />
              <stop offset="95%" stopColor="#800020" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#eadfd6" />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#766967" }} />
          <YAxis
            tick={{ fontSize: 12, fill: "#766967" }}
            tickFormatter={(v) => `₹${v >= 1000 ? Math.round(v / 1000) + "k" : v}`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#fffdfa",
              borderColor: "#eadfd6",
              borderRadius: "8px",
              fontSize: "13px",
            }}
            formatter={(value: unknown, name: unknown) => [
              name === "revenue" ? money(Number(value || 0)) : Number(value || 0),
              name === "revenue" ? "Revenue" : "Orders",
            ]}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="#800020"
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#wineFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OrderVolumeChart({ data }: { data: StatusPoint[] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[#eadfd6] bg-[#fffaf2] text-sm text-[#766967]">
        No orders recorded yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eadfd6" />
          <XAxis dataKey="status" tick={{ fontSize: 12, fill: "#766967" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#766967" }} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#fffdfa",
              borderColor: "#eadfd6",
              borderRadius: "8px",
              fontSize: "13px",
            }}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]}>
            {data.map((entry) => (
              <Cell
                key={entry.status}
                fill={STATUS_COLORS[entry.status] || "#800020"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
