'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MapPin, PackageSearch } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { money, num } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScanField } from '@/components/shared/scan-field';
import { StockMeter, stockLevel } from '@/components/shared/stock-meter';
import type { Product, WarehouseStock } from '@/lib/types';

interface ScanResult {
  product: Product;
  batch?: string;
  stock: WarehouseStock[];
}

/** Look up a product and its live stock. The most-used screen on the floor. */
export default function MobileScanPage() {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ sku: string; name: string; id: string }>>([]);
  const [busy, setBusy] = useState(false);

  const lookup = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await api.post<ScanResult>('/inventory/scan', { code });
      setResult(response.data);
      setHistory((previous) =>
        [
          {
            sku: response.data.product.sku,
            name: response.data.product.name,
            id: response.data.product._id,
          },
          ...previous.filter((entry) => entry.sku !== response.data.product.sku),
        ].slice(0, 5)
      );
    } catch (err) {
      setResult(null);
      setError(
        err instanceof ApiError
          ? err.code === 'OFFLINE'
            ? 'No connection, so stock cannot be checked. Reconnect and scan again.'
            : err.message
          : 'Could not read that code.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Look up</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Scan a product</h1>
      </header>

      <ScanField onScan={lookup} disabled={busy} placeholder="Barcode, QR or SKU" />

      {error && (
        <p role="alert" className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2.5 text-sm text-state-out">
          {error}
        </p>
      )}

      {result && (
        <Card className="overflow-hidden">
          <div className="border-b border-border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-lg font-semibold leading-tight">{result.product.name}</p>
                <p className="ident mt-0.5 text-muted-foreground">{result.product.sku}</p>
              </div>
              <p className="shrink-0 font-mono text-base tabular-nums">
                {money(result.product.sellingPrice, result.product.currency)}
              </p>
            </div>

            {result.batch && (
              <Badge tone="transit" className="mt-2">
                Batch {result.batch}
              </Badge>
            )}
          </div>

          {result.stock.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No stock record yet. Receive a purchase order to put this on a shelf.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {result.stock.map((row) => {
                const level = stockLevel(row.available, row.reorderPoint);
                return (
                  <li key={row.warehouse._id} className="p-4">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{row.warehouse.name}</p>
                        {row.binLocation && (
                          <p className="ident mt-0.5 flex items-center gap-1 text-muted-foreground">
                            <MapPin className="size-3" aria-hidden />
                            {row.binLocation}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`font-mono text-2xl font-semibold tabular-nums ${
                            level === 'out' ? 'text-state-out' : level === 'low' ? 'text-state-low' : 'text-state-ok'
                          }`}
                        >
                          {num(row.available)}
                        </p>
                        <p className="text-2xs text-muted-foreground">available</p>
                      </div>
                    </div>

                    <StockMeter
                      available={row.available}
                      reserved={row.reserved}
                      incoming={row.incoming}
                      reorderPoint={row.reorderPoint}
                      showLegend
                    />

                    {row.batches.length > 0 && (
                      <ul className="mt-3 space-y-1 border-t border-border pt-2">
                        {row.batches.slice(0, 4).map((batch) => (
                          <li
                            key={`${batch.batchNumber}-${batch.receivedAt}`}
                            className="flex items-baseline justify-between gap-2 text-2xs"
                          >
                            <span className="ident text-muted-foreground">{batch.batchNumber}</span>
                            <span className="font-mono tabular-nums">{num(batch.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {history.length > 0 && (
        <section aria-labelledby="recent">
          <h2 id="recent" className="eyebrow mb-2">
            Recently scanned
          </h2>
          <Card className="divide-y divide-border">
            {history.map((entry) => (
              <Link
                key={entry.sku}
                href={`/products/${entry.id}`}
                className="flex items-center gap-3 px-4 py-2.5 active:bg-muted"
              >
                <PackageSearch className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{entry.name}</span>
                  <span className="ident block text-muted-foreground">{entry.sku}</span>
                </span>
              </Link>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}
