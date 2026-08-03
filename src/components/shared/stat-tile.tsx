'use client';

import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { signedPercent } from '@/lib/format';
import { useReveal } from '@/hooks/use-motion';
import type { KpiCard } from '@/lib/types';

/**
 * KPI tile. The comparison figure is always "versus the previous window of the
 * same length", stated in the sublabel so the percentage is never ambiguous.
 *
 * `value` takes a node rather than a string so a tile can hand the figure to
 * <Counter /> and have it roll. Plain strings still work and stay static.
 *
 * `invertTrend` is for metrics where up is bad (returns, overdue balances).
 */
export function StatTile({
  eyebrow,
  value,
  kpi,
  sublabel,
  href,
  invertTrend = false,
  index = 0,
  className,
}: {
  eyebrow: string;
  value: React.ReactNode;
  kpi?: KpiCard;
  sublabel?: string;
  href?: string;
  invertTrend?: boolean;
  index?: number;
  className?: string;
}) {
  const trend = kpi?.trend ?? 'flat';
  const good = invertTrend ? trend === 'down' : trend === 'up';
  const Icon = trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : ArrowRight;

  // Staggered entry: the KPI row is the one orchestrated moment on the dashboard.
  const revealRef = useReveal({ index });

  const body = (
    <>
      <p className="eyebrow">{eyebrow}</p>
      <p className="mt-2 truncate text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {kpi && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-medium tabular-nums',
              trend === 'flat' ? 'text-muted-foreground' : good ? 'text-state-ok' : 'text-state-out'
            )}
          >
            <Icon className="size-3" aria-hidden />
            {signedPercent(kpi.changePercent)}
          </span>
        )}
        {sublabel && <span className="truncate text-muted-foreground">{sublabel}</span>}
      </div>
    </>
  );

  const shell = cn('panel block p-4', href && 'panel-interactive', className);

  return href ? (
    <Link ref={revealRef} href={href} className={shell}>
      {body}
    </Link>
  ) : (
    <div ref={revealRef} className={shell}>
      {body}
    </div>
  );
}

/** Compact counter used in secondary rows and warehouse cards. */
export function MiniStat({
  label,
  value,
  tone = 'default',
  href,
  index = 0,
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'warn' | 'danger' | 'ok';
  href?: string;
  index?: number;
}) {
  const revealRef = useReveal({ index, y: 6 });

  const content = (
    <>
      <span className="eyebrow">{label}</span>
      <span
        className={cn(
          'mt-1 block text-lg font-semibold tabular-nums',
          tone === 'warn' && 'text-state-low',
          tone === 'danger' && 'text-state-out',
          tone === 'ok' && 'text-state-ok'
        )}
      >
        {value}
      </span>
    </>
  );

  const shell = cn('panel block rounded-md px-3 py-2', href && 'panel-interactive');

  return href ? (
    <Link ref={revealRef} href={href} className={shell}>
      {content}
    </Link>
  ) : (
    <div ref={revealRef} className={shell}>
      {content}
    </div>
  );
}
