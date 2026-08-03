'use client';

import { cn } from '@/lib/utils';

/**
 * Chart palette. Series colours are drawn from the same reserved-hue system as
 * stock state, so a chart never invents a colour the rest of the UI does not use.
 * Ordered for categorical distinguishability, and checked in both themes.
 */
export const SERIES = [
  'hsl(var(--primary))',
  'hsl(var(--state-ok))',
  'hsl(var(--accent))',
  'hsl(var(--state-transit))',
  'hsl(var(--state-hold))',
  'hsl(var(--state-low))',
  'hsl(var(--state-out))',
  'hsl(var(--muted-foreground))',
] as const;

export const AXIS_PROPS = {
  stroke: 'hsl(var(--border))',
  tick: { fill: 'hsl(var(--muted-foreground))', fontSize: 11 },
  tickLine: false,
} as const;

export const GRID_PROPS = {
  stroke: 'hsl(var(--border))',
  strokeDasharray: '2 4',
  vertical: false,
} as const;

/** Shared tooltip so every chart reads the same way. */
export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; dataKey?: string | number; value?: number | string; color?: string }>;
  label?: string | number;
  formatter?: (value: number, key: string) => string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-md border border-border bg-popover px-2.5 py-2 shadow-pop">
      {label !== undefined && <p className="mb-1 text-2xs font-semibold uppercase tracking-eyebrow">{label}</p>}
      <ul className="space-y-0.5">
        {payload.map((entry) => {
          const key = String(entry.dataKey ?? entry.name ?? '');
          const value = Number(entry.value ?? 0);
          return (
            <li key={key} className="flex items-center gap-2 text-xs">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: entry.color }} aria-hidden />
              <span className="text-muted-foreground">{entry.name ?? key}</span>
              <span className="ml-auto font-mono tabular-nums">
                {formatter ? formatter(value, key) : value.toLocaleString()}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChartLegend({
  items,
  className,
}: {
  items: Array<{ label: string; color: string; value?: string }>;
  className?: string;
}) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5', className)}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 rounded-sm" style={{ background: item.color }} aria-hidden />
          {item.label}
          {item.value && <span className="font-mono tabular-nums text-foreground">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Charts must never be the only way to read a number — this is the fallback. */
export function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[12rem] items-center justify-center px-6 text-center">
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
