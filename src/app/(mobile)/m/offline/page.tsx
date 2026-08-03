'use client';

import Link from 'next/link';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** Shown by the service worker when a navigation happens with no connection. */
export default function OfflinePage() {
  const { online, pending, flush } = useOfflineQueue();

  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-lg border border-border bg-muted">
        <CloudOff className="size-6 text-muted-foreground" aria-hidden />
      </div>

      <h1 className="text-xl font-semibold tracking-tight">
        {online ? 'Back online' : 'No connection'}
      </h1>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        {online
          ? 'The connection is back. Anything saved on this device is syncing now.'
          : 'Stock figures need a connection, so they are not available. Counts and picks you record are saved on this device and will sync automatically.'}
      </p>

      {pending > 0 && (
        <Card className="mt-4 w-full max-w-xs p-3">
          <p className="text-sm">
            <span className="font-mono font-semibold">{pending}</span> action
            {pending === 1 ? '' : 's'} waiting to sync
          </p>
          <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={flush} disabled={!online}>
            <RefreshCw aria-hidden />
            Sync now
          </Button>
        </Card>
      )}

      <Button asChild className="mt-5">
        <Link href="/m">Back to tasks</Link>
      </Button>
    </div>
  );
}
