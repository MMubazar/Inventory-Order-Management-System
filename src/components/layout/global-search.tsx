'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, PackageSearch, ScanLine, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { money, num } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { useDebounced } from '@/hooks/use-api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { Suggestion } from '@/lib/types';

/**
 * Command-bar search. Typing queries the autocomplete endpoint; scanning a
 * barcode (which ends in Enter) resolves straight to the product, because a
 * scanner user has no free hand for the mouse.
 */
export function GlobalSearch({ onScanClick }: { onScanClick: () => void }) {
  const router = useRouter();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const debounced = useDebounced(term, 180);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const query = debounced.trim();
    if (query.length < 1) {
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    api
      .data<Suggestion[]>(`/search/autocomplete${qs({ q: query, limit: 8 })}`)
      .then((data) => {
        if (cancelled) return;
        setItems(data);
        setHighlight(0);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debounced]);

  // Cmd/Ctrl+K focuses search from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClickAway = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickAway);
    return () => document.removeEventListener('mousedown', onClickAway);
  }, []);

  const go = (id: string) => {
    setOpen(false);
    setTerm('');
    router.push(`/products/${id}`);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((h) => Math.min(h + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = items[highlight];
      if (chosen) {
        go(chosen.id);
        return;
      }
      // No suggestion matched: treat the input as a scan or a full search.
      if (term.trim()) {
        setOpen(false);
        router.push(`/products${qs({ q: term.trim() })}`);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative w-full max-w-lg">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          ref={inputRef}
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search products, SKUs, barcodes"
          className="h-9 pl-8 pr-20"
          role="combobox"
          aria-expanded={open}
          aria-controls="global-search-results"
          aria-autocomplete="list"
        />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden />}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onScanClick}
            aria-label="Scan a barcode"
            title="Scan a barcode"
          >
            <ScanLine aria-hidden />
          </Button>
          <kbd className="hidden rounded border border-border bg-muted px-1 font-mono text-2xs text-muted-foreground sm:inline">
            ⌘K
          </kbd>
        </div>
      </div>

      {open && term.trim().length > 0 && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-md border border-border bg-popover shadow-pop"
        >
          {items.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">
              {loading ? 'Searching…' : `No product matches “${term.trim()}”.`}
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {items.map((item, index) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === highlight}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => go(item.id)}
                    className={cn(
                      'flex w-full items-center gap-3 px-3 py-2 text-left transition-colors',
                      index === highlight ? 'bg-muted' : 'hover:bg-muted/60'
                    )}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded border border-border bg-muted">
                      <PackageSearch className="size-3.5 text-muted-foreground" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      <span className="ident block truncate text-muted-foreground">
                        {item.sku}
                        {item.brand ? ` · ${item.brand}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-xs tabular-nums">{money(item.sellingPrice)}</span>
                      <span
                        className={cn(
                          'block text-2xs tabular-nums',
                          item.available > 0 ? 'text-muted-foreground' : 'font-medium text-state-out'
                        )}
                      >
                        {item.available > 0 ? `${num(item.available)} available` : 'Out of stock'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
