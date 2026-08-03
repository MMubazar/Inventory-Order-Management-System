'use client';

import Link from 'next/link';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { TableCell, TableRow } from '@/components/ui/table';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useReveal } from '@/hooks/use-motion';

/** An empty screen is an invitation to act, so it always offers the next step. */
export function EmptyState({
  title,
  message,
  action,
  icon: Icon = Inbox,
  className,
}: {
  title: string;
  message: string;
  action?: { label: string; href?: string; onClick?: () => void };
  icon?: React.ElementType;
  className?: string;
}) {
  const revealRef = useReveal({ y: 6 });

  return (
    <div ref={revealRef} className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-3 flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
        <Icon className="size-5 text-muted-foreground" aria-hidden />
      </div>
      <p className="text-base font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
      {action && (
        <div className="mt-4">
          {action.href ? (
            <Button asChild size="sm">
              <Link href={action.href}>{action.label}</Link>
            </Button>
          ) : (
            <Button size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Errors explain what happened and how to fix it, in the interface's voice. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const revealRef = useReveal({ y: 6 });
  const apiError = error instanceof ApiError ? error : null;
  const message =
    apiError?.code === 'NETWORK'
      ? 'The API is not responding. Start the server, then try again.'
      : apiError?.message ?? (error instanceof Error ? error.message : 'Something went wrong.');

  return (
    <div ref={revealRef} className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-3 flex size-10 items-center justify-center rounded-lg border border-state-out/25 bg-state-out-soft">
        <AlertTriangle className="size-5 text-state-out" aria-hidden />
      </div>
      <p className="text-base font-semibold">Could not load this view</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      {apiError?.requestId && (
        <p className="mt-2 ident text-2xs text-muted-foreground">Request {apiError.requestId}</p>
      )}
      {onRetry && (
        <Button size="sm" variant="secondary" className="mt-4" onClick={onRetry}>
          <RefreshCw aria-hidden />
          Try again
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <TableRow key={rowIndex}>
          {Array.from({ length: cols }).map((__, colIndex) => (
            <TableCell key={colIndex}>
              <Skeleton className={cn('h-4', colIndex === 0 ? 'w-40' : 'w-16')} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('panel p-5', className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-7 w-32" />
      <Skeleton className="mt-3 h-3 w-20" />
    </div>
  );
}
