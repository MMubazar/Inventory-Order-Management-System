'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dayLabel, money, moneyCompact, num } from '@/lib/format';
import { AXIS_PROPS, ChartEmpty, ChartTooltip, GRID_PROPS, SERIES } from './chart-kit';
import type { TimeSeriesPoint } from '@/lib/types';

/** Revenue against order count — the dashboard's primary chart. */
export function RevenueChart({ data, currency = 'USD' }: { data: TimeSeriesPoint[]; currency?: string }) {
  if (!data.length) return <ChartEmpty message="No shipped orders in this window yet." />;

  const allZero = data.every((point) => point.revenue === 0);
  if (allZero) {
    return <ChartEmpty message="No revenue recorded in this window. Ship an order to see the trend build." />;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.22} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID_PROPS} />
        <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={28} {...AXIS_PROPS} />
        <YAxis
          tickFormatter={(value: number) => moneyCompact(value, currency)}
          width={62}
          {...AXIS_PROPS}
        />
        <Tooltip
          content={
            <ChartTooltip
              formatter={(value, key) =>
                key === 'revenue' || key === 'returns' ? money(value, currency) : num(value)
              }
            />
          }
          labelFormatter={(label: string) => dayLabel(label)}
        />
        <Area
          type="monotone"
          dataKey="revenue"
          name="Revenue"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          fill="url(#revenueFill)"
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
        />
        <Line
          type="monotone"
          dataKey="returns"
          name="Refunds"
          stroke="hsl(var(--state-out))"
          strokeWidth={1.5}
          strokeDasharray="3 3"
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Units shipped per day. */
export function UnitsChart({ data }: { data: TimeSeriesPoint[] }) {
  if (!data.length) return <ChartEmpty message="No fulfilment activity yet." />;

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
        <CartesianGrid {...GRID_PROPS} />
        <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={28} {...AXIS_PROPS} />
        <YAxis width={44} {...AXIS_PROPS} />
        <Tooltip content={<ChartTooltip formatter={(value) => num(value)} />} labelFormatter={dayLabel} />
        <Bar dataKey="units" name="Units shipped" fill="hsl(var(--state-ok))" radius={[2, 2, 0, 0]} maxBarSize={28} />
        <Bar dataKey="orders" name="Orders" fill="hsl(var(--state-hold))" radius={[2, 2, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Revenue share by category. */
export function CategoryDonut({
  data,
  currency = 'USD',
}: {
  data: Array<{ category: string; revenue: number; units: number }>;
  currency?: string;
}) {
  if (!data.length) return <ChartEmpty message="Categories appear here once orders ship." />;

  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie
          data={data}
          dataKey="revenue"
          nameKey="category"
          innerRadius={52}
          outerRadius={82}
          paddingAngle={2}
          stroke="hsl(var(--card))"
          strokeWidth={2}
        >
          {data.map((entry, index) => (
            <Cell key={entry.category} fill={SERIES[index % SERIES.length]} />
          ))}
        </Pie>
        <Tooltip content={<ChartTooltip formatter={(value) => money(value, currency)} />} />
        <Legend
          verticalAlign="bottom"
          iconType="square"
          iconSize={8}
          formatter={(value: string) => <span className="text-xs text-muted-foreground">{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

/** Stacked movement volume by type. */
export function MovementChart({ data }: { data: Array<Record<string, string | number>> }) {
  if (!data.length) return <ChartEmpty message="Stock movements appear here as goods come and go." />;

  const keys = [...new Set(data.flatMap((row) => Object.keys(row)))].filter((key) => key !== 'date');

  const LABELS: Record<string, string> = {
    purchase_receipt: 'Received',
    sale_shipment: 'Shipped',
    reservation: 'Reserved',
    reservation_release: 'Released',
    transfer_in: 'Transferred in',
    transfer_out: 'Transferred out',
    adjustment: 'Adjusted',
    return_inbound: 'Returned',
    stock_count: 'Counted',
    write_off: 'Written off',
  };

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
        <CartesianGrid {...GRID_PROPS} />
        <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={24} {...AXIS_PROPS} />
        <YAxis width={44} {...AXIS_PROPS} />
        <Tooltip content={<ChartTooltip formatter={(value) => `${num(value)} units`} />} labelFormatter={dayLabel} />
        <Legend
          verticalAlign="top"
          align="left"
          iconType="square"
          iconSize={8}
          wrapperStyle={{ paddingBottom: 8 }}
          formatter={(value: string) => (
            <span className="text-xs text-muted-foreground">{LABELS[value] ?? value}</span>
          )}
        />
        {keys.map((key, index) => (
          <Bar
            key={key}
            dataKey={key}
            name={LABELS[key] ?? key}
            stackId="movements"
            fill={SERIES[index % SERIES.length]}
            maxBarSize={26}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
