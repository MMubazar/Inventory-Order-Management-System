'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { DUR, EASE } from '@/lib/motion';
import { relative } from '@/lib/format';
import { usePolling, useApi } from '@/hooks/use-api';
import { useRealtime } from '@/hooks/use-realtime';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/misc';
import type { Notification } from '@/lib/types';

const SEVERITY_DOT: Record<string, string> = {
  info: 'bg-state-hold',
  warning: 'bg-accent',
  critical: 'bg-state-out',
};

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  // Realtime does the heavy lifting; the slow poll is a safety net for a dropped
  // socket rather than the primary mechanism.
  const counts = usePolling<{ unread: number; critical: number }>('/notifications/unread-count', 300_000);
  const list = useApi<Notification[]>(open ? '/notifications?limit=8' : null);

  useRealtime(
    (message) => {
      counts.refetch();
      if (open) list.refetch();

      // Surface critical alerts even when the bell is closed — an out-of-stock
      // product is something someone needs to see now, not on next refresh.
      const payload = message.payload as { severity?: string; title?: string; body?: string };
      if (payload.severity === 'critical' && payload.title) {
        toast.error(payload.title, { description: payload.body });
      }
    },
    ['notification.created']
  );

  const unread = counts.data?.unread ?? 0;
  const critical = counts.data?.critical ?? 0;

  const markAllRead = async () => {
    await api.post('/notifications/read', {});
    counts.refetch();
    list.refetch();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${unread} unread)`}>
          <Bell aria-hidden />
          {/* The badge grows in when the first alert lands, and re-grows on every
              change after it, so an arriving alert registers peripherally. */}
          <AnimatePresence>
            {unread > 0 && (
              <motion.span
                key={unread}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: DUR.hover, ease: EASE }}
                className={cn(
                  'absolute right-1 top-1 min-w-[1rem] rounded-full px-1 text-2xs font-semibold leading-4 tabular-nums',
                  critical > 0 ? 'bg-state-out text-white' : 'bg-accent text-accent-foreground'
                )}
              >
                {unread > 99 ? '99+' : unread}
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="eyebrow">Alerts</p>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead} className="h-6 text-2xs">
              <CheckCheck aria-hidden />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto">
          {list.loading ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : !list.data?.length ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Nothing needs attention right now.
            </p>
          ) : (
            <ul>
              {list.data.map((item) => (
                <li
                  key={item._id}
                  className={cn(
                    'flex gap-2.5 border-b border-border/60 px-3 py-2.5 last:border-0',
                    !item.isRead && 'bg-muted/40'
                  )}
                >
                  <span
                    className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', SEVERITY_DOT[item.severity])}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-snug">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{item.body}</p>
                    <p className="mt-1 text-2xs text-muted-foreground/80">{relative(item.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border px-3 py-2">
          <Link
            href="/inventory?status=low"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-primary hover:underline"
          >
            Review low stock
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
