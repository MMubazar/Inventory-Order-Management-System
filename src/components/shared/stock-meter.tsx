'use client';

import { cn } from '@/lib/utils';
import { num } from '@/lib/format';
import { useSweep } from '@/hooks/use-motion';
import { Tooltip } from '@/components/ui/misc';

export type StockLevel = 'ok' | 'low' | 'out';

export function stockLevel(available: number, reorderPoint: number): StockLevel {
  if (available <= 0) return 'out';
  if (available <= reorderPoint) return 'low';
  return 'ok';
}

interface StockMeterProps {
  available: number;
  reserved: number;
  incoming?: number;
  reorderPoint: number;
  /** Full-scale value. Defaults to a sensible headroom above what's present. */
  capacity?: number;
  size?: 'sm' | 'md' | 'lg';
  showLegend?: boolean;
  className?: string;
}

/**
 * The stock meter — a tank-level gauge, and the one component this app is
 * remembered by.
 *
 * It exists because the number people ask for ("how many do we have?") is not
 * the number that matters ("how many can I sell?"). The bar shows available and
 * reserved as separate segments of physical stock, inbound supply as a hatched
 * tail, and marks the reorder point with a tick. When available falls to or
 * below that tick the fill switches to hi-vis amber — the only place in the
 * interface that colour appears.
 */
export function StockMeter({
  available,
  reserved,
  incoming = 0,
  reorderPoint,
  capacity,
  size = 'md',
  showLegend = false,
  className,
}: StockMeterProps) {
  const safeAvailable = Math.max(0, available);
  const onHand = safeAvailable + Math.max(0, reserved);
  const level = stockLevel(available, reorderPoint);

  // Scale so the reorder tick always sits inside the track and never at the edge.
  const scale = Math.max(capacity ?? 0, onHand + incoming, reorderPoint * 2.5, 1);
  const ratio = (value: number) => Math.min(100, (Math.max(0, value) / scale) * 100);
  const pct = (value: number) => `${ratio(value)}%`;

  // The sellable fill is the only segment that sweeps — it is the only segment
  // whose figure someone is waiting on.
  const fillRef = useSweep(ratio(safeAvailable));

  const height = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-3' : 'h-2';

  const fillTone =
    level === 'out' ? 'bg-state-out' : level === 'low' ? 'bg-accent' : 'bg-state-ok';

  return (
    <div className={cn('w-full min-w-[7rem]', className)}>
      <Tooltip
        label={
          <span className="space-y-0.5">
            <span className="block">{num(safeAvailable)} available to sell</span>
            <span className="block text-rail-muted">{num(reserved)} reserved on open orders</span>
            {incoming > 0 && <span className="block text-rail-muted">{num(incoming)} inbound</span>}
            <span className="block text-rail-muted">Reorder at {num(reorderPoint)}</span>
          </span>
        }
      >
        <div
          className={cn('relative w-full overflow-hidden rounded-full bg-muted', height)}
          role="meter"
          aria-valuenow={safeAvailable}
          aria-valuemin={0}
          aria-valuemax={scale}
          aria-label={`${num(safeAvailable)} available, reorder point ${num(reorderPoint)}`}
        >
          {/* Inbound supply: hatched so it never reads as stock you can sell today. */}
          {incoming > 0 && (
            <div
              className="absolute inset-y-0 left-0 opacity-40"
              style={{
                width: pct(onHand + incoming),
                backgroundImage:
                  'repeating-linear-gradient(-45deg, hsl(var(--state-transit)) 0 3px, transparent 3px 6px)',
              }}
            />
          )}

          {/* Reserved: physically here, already promised. */}
          <div
            className="absolute inset-y-0 left-0 bg-state-hold/45"
            style={{ width: pct(onHand) }}
          />

          {/* Available: the number that decides whether an order can be taken. */}
          <div
            ref={fillRef}
            className={cn('absolute inset-y-0 left-0 origin-left', fillTone)}
            style={{ width: pct(safeAvailable) }}
          />

          {/* Reorder tick. */}
          {reorderPoint > 0 && (
            <div
              className="absolute inset-y-0 w-px bg-foreground/55"
              style={{ left: pct(reorderPoint) }}
              aria-hidden
            />
          )}
        </div>
      </Tooltip>

      {showLegend && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
          <LegendKey className={fillTone} label={`${num(safeAvailable)} available`} />
          <LegendKey className="bg-state-hold/45" label={`${num(reserved)} reserved`} />
          {incoming > 0 && <LegendKey className="bg-state-transit/45" label={`${num(incoming)} inbound`} />}
          <span className="ml-auto">Reorder at {num(reorderPoint)}</span>
        </div>
      )}
    </div>
  );
}

function LegendKey({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2 rounded-sm', className)} aria-hidden />
      {label}
    </span>
  );
}
