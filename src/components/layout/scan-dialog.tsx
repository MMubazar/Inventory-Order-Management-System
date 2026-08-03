'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ScanLine } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { money, num } from '@/lib/format';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { StockMeter } from '@/components/shared/stock-meter';
import type { Product, WarehouseStock } from '@/lib/types';

interface ScanResult {
  product: Product;
  batch?: string;
  stock: WarehouseStock[];
}

/**
 * Scan handler. A hardware scanner types the code and presses Enter, so the
 * form submits on Enter and the field re-focuses for the next scan — no clicks
 * needed to work through a shelf.
 */
export function ScanDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim();
    if (!value) return;

    setLoading(true);
    setError(null);
    try {
      const data = await api.post<ScanResult>('/inventory/scan', { code: value });
      setResult(data.data);
      setCode('');
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiError ? err.message : 'Could not read that code.');
    } finally {
      setLoading(false);
    }
  };

  const close = () => {
    onOpenChange(false);
    setResult(null);
    setError(null);
    setCode('');
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Scan a product</DialogTitle>
          <DialogDescription>
            Point a scanner at a barcode or QR label, or type a SKU and press Enter.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <form onSubmit={submit}>
            <Field label="Barcode, QR payload or SKU" htmlFor="scan-code" error={error ?? undefined}>
              <div className="flex gap-2">
                <Input
                  id="scan-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="2000000000017"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  mono
                  className="h-10 text-sm"
                />
                <Button type="submit" loading={loading} className="h-10 shrink-0">
                  <ScanLine aria-hidden />
                  Look up
                </Button>
              </div>
            </Field>
          </form>

          {result && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{result.product.name}</p>
                  <p className="ident text-muted-foreground">
                    {result.product.sku} · {result.product.barcode}
                    {result.batch ? ` · batch ${result.batch}` : ''}
                  </p>
                </div>
                <p className="font-mono text-sm tabular-nums">
                  {money(result.product.sellingPrice, result.product.currency)}
                </p>
              </div>

              {result.stock.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No stock record yet. Receive a purchase order to put this product on a shelf.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {result.stock.map((row) => (
                    <li key={row.warehouse._id}>
                      <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                        <span className="font-medium">
                          {row.warehouse.name}
                          {row.binLocation && (
                            <span className="ml-2 ident text-muted-foreground">{row.binLocation}</span>
                          )}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {num(row.available)} available · {num(row.onHand)} on hand
                        </span>
                      </div>
                      <StockMeter
                        available={row.available}
                        reserved={row.reserved}
                        incoming={row.incoming}
                        reorderPoint={row.reorderPoint}
                        size="sm"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
          {result && (
            <Button
              onClick={() => {
                const id = result.product._id ?? result.product.id;
                close();
                router.push(`/products/${id}`);
              }}
            >
              Open product
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
