'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { money, num } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { useDebounced } from '@/hooks/use-api';
import { Input } from '@/components/ui/input';
import type { Suggestion } from '@/lib/types';

/**
 * Inline product picker used by every order and transfer builder. Deliberately
 * shows availability next to each result: the person building the order needs to
 * know whether a line can be fulfilled before they add it, not after they submit.
 */
export function ProductPicker({
  onSelect,
  placeholder = 'Search by name, SKU or barcode',
  excludeIds = [],
  autoFocus = false,
}: {
  onSelect: (suggestion: Suggestion) => void;
  placeholder?: string;
  excludeIds?: string[];
  autoFocus?: boolean;
}) {
  const [term, setTerm] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const debounced = useDebounced(term, 180);

  useEffect(() => {
    const query = debounced.trim();
    if (!query) {
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    api
      .data<Suggestion[]>(`/search/autocomplete${qs({ q: query, limit: 10 })}`)
      .then((data) => {
        if (cancelled) return;
        setItems(data.filter((item) => !excludeIds.includes(item.id)));
        setHighlight(0);
      })
      .catch(() => !cancelled && setItems([]))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, excludeIds.join(',')]);

  useEffect(() => {
    const away = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const choose = (suggestion: Suggestion) => {
    onSelect(suggestion);
    setTerm('');
    setItems([]);
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={term}
          autoFocus={autoFocus}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setHighlight((h) => Math.min(h + 1, items.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setHighlight((h) => Math.max(h - 1, 0));
            } else if (event.key === 'Enter' && items[highlight]) {
              event.preventDefault();
              choose(items[highlight]);
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className="pl-8"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
        />
        {loading && (
          <Loader2
            className="absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-hidden
          />
        )}
      </div>

      {open && term.trim() && (
        <div className="absolute left-0 right-0 top-10 z-40 overflow-hidden rounded-md border border-border bg-popover shadow-pop">
          {items.length === 0 ? (
            <p className="px-3 py-3 text-center text-sm text-muted-foreground">
              {loading ? 'Searching…' : 'No product matches that. Check the spelling or the SKU.'}
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1" role="listbox">
              {items.map((item, index) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === highlight}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => choose(item)}
                    className={cn(
                      'flex w-full items-center gap-3 px-3 py-2 text-left',
                      index === highlight ? 'bg-muted' : 'hover:bg-muted/60'
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      <span className="ident block text-muted-foreground">{item.sku}</span>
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
                    {index === highlight && <Check className="size-3.5 shrink-0 text-primary" aria-hidden />}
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
