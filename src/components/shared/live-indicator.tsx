'use client';

import { Radio, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip } from '@/components/ui/misc';
import type { ConnectionState } from '@/hooks/use-realtime';

/**
 * Shows whether the page is receiving live updates. Worth being explicit about:
 * a stale figure that *looks* live is worse than one you know is stale.
 */
export function LiveIndicator({
  state,
  label = 'Live',
  className,
}: {
  state: ConnectionState;
  label?: string;
  className?: string;
}) {
  const copy: Record<ConnectionState, { text: string; help: string }> = {
    open: { text: label, help: 'Receiving live updates as the warehouse works' },
    connecting: { text: 'Connecting', help: 'Opening the live connection…' },
    closed: { text: 'Offline', help: 'Not receiving live updates. Reconnecting automatically.' },
    unsupported: { text: 'Polling', help: 'This browser has no WebSocket support, so figures refresh on an interval.' },
  };

  const { text, help } = copy[state];

  return (
    <Tooltip label={help}>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-eyebrow',
          state === 'open' && 'border-state-ok/25 bg-state-ok-soft text-state-ok',
          state === 'connecting' && 'border-border bg-muted text-muted-foreground',
          state === 'closed' && 'border-state-low/25 bg-state-low-soft text-state-low',
          state === 'unsupported' && 'border-border bg-muted text-muted-foreground',
          className
        )}
        role="status"
        aria-live="polite"
      >
        {state === 'closed' ? (
          <WifiOff className="size-2.5" aria-hidden />
        ) : (
          <span className="relative flex size-1.5" aria-hidden>
            {state === 'open' && (
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
            )}
            <span className="relative inline-flex size-1.5 rounded-full bg-current" />
          </span>
        )}
        {text}
      </span>
    </Tooltip>
  );
}
