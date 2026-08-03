'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { num } from '@/lib/format';
import type { PageMeta } from '@/lib/api';

export function Pagination({
  meta,
  onPageChange,
  onLimitChange,
  label = 'records',
}: {
  meta?: PageMeta;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  label?: string;
}) {
  if (!meta || meta.total === 0) return null;

  const first = (meta.page - 1) * meta.limit + 1;
  const last = Math.min(meta.page * meta.limit, meta.total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
      <p className="text-xs text-muted-foreground tabular-nums">
        {num(first)}–{num(last)} of {num(meta.total)} {label}
      </p>

      <div className="flex items-center gap-2">
        {onLimitChange && (
          <Select value={String(meta.limit)} onValueChange={(value) => onLimitChange(Number(value))}>
            <SelectTrigger className="h-8 w-[5.5rem] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[20, 50, 100].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} rows
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(meta.page - 1)}
            disabled={!meta.hasPrev}
            aria-label="Previous page"
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="px-1 text-xs tabular-nums text-muted-foreground">
            {meta.page} / {meta.totalPages}
          </span>
          <Button
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(meta.page + 1)}
            disabled={!meta.hasNext}
            aria-label="Next page"
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
