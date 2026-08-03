'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Check, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScanField } from '@/components/shared/scan-field';
import type { InventoryRow, Warehouse } from '@/lib/types';

interface Line {
  productId: string;
  sku: string;
  name: string;
  available: number;
  quantity: string;
}

/** Move stock between sites from the floor. */
export default function MobileTransferPage() {
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);

  const addByCode = async (code: string) => {
    if (!from) {
      toast.error('Choose where the stock is coming from first');
      return;
    }

    try {
      const scan = await api.post<{ product: { _id: string; sku: string; name: string } }>('/inventory/scan', {
        code,
        warehouse: from,
      });
      const product = scan.data.product;

      if (lines.some((line) => line.productId === product._id)) {
        toast.info(`${product.sku} is already on this transfer`);
        return;
      }

      const rows = await api.data<InventoryRow[]>(
        `/inventory${qs({ product: product._id, warehouse: from, limit: 1 })}`
      );
      const available = rows[0]?.available ?? 0;

      if (available <= 0) {
        toast.error(`${product.sku} has nothing available at this site`);
        return;
      }

      setLines((previous) => [
        ...previous,
        { productId: product._id, sku: product.sku, name: product.name, available, quantity: '1' },
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not find that product');
    }
  };

  const submit = async () => {
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!from || !to || !ready.length) return;

    setBusy(true);
    try {
      const result = await api.post<{ transferNumber: string }>('/inventory/transfers', {
        fromWarehouse: from,
        toWarehouse: to,
        lines: ready.map((line) => ({ product: line.productId, quantity: Number(line.quantity) })),
      });

      toast.success(`${result.data.transferNumber} completed`, {
        description: `${num(ready.reduce((sum, line) => sum + Number(line.quantity), 0))} units moved`,
      });

      setLines([]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not complete the transfer');
    } finally {
      setBusy(false);
    }
  };

  const overCommitted = lines.some((line) => Number(line.quantity) > line.available);
  const sameSite = Boolean(from && to && from === to);
  const totalUnits = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Stock movement</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Move stock</h1>
      </header>

      <Card className="space-y-3 p-3">
        <Field label="From" required>
          <Select
            value={from}
            onValueChange={(value) => {
              setFrom(value);
              setLines([]);
            }}
          >
            <SelectTrigger className="h-11">
              <SelectValue placeholder="Taking stock out of…" />
            </SelectTrigger>
            <SelectContent>
              {warehouses.data?.map((warehouse) => (
                <SelectItem key={warehouse._id} value={warehouse._id}>
                  {warehouse.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="flex justify-center">
          <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
        </div>

        <Field label="To" required error={sameSite ? 'Pick a different destination' : undefined}>
          <Select value={to} onValueChange={setTo}>
            <SelectTrigger className="h-11">
              <SelectValue placeholder="Bringing stock into…" />
            </SelectTrigger>
            <SelectContent>
              {warehouses.data
                ?.filter((warehouse) => warehouse._id !== from)
                .map((warehouse) => (
                  <SelectItem key={warehouse._id} value={warehouse._id}>
                    {warehouse.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
      </Card>

      <ScanField
        onScan={addByCode}
        label="Add items"
        placeholder={from ? 'Scan a product' : 'Choose the source site first'}
        disabled={!from}
      />

      {lines.length > 0 && (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border">
            {lines.map((line, index) => {
              const over = Number(line.quantity) > line.available;

              return (
                <li key={line.productId} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{line.name}</p>
                      <p className="ident mt-0.5 text-muted-foreground">
                        {line.sku} ·{' '}
                        <span className={over ? 'text-state-out' : ''}>{num(line.available)} available</span>
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${line.sku}`}
                      onClick={() => setLines(lines.filter((_, i) => i !== index))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>

                  <Input
                    type="number"
                    min={1}
                    max={line.available}
                    inputMode="numeric"
                    value={line.quantity}
                    onChange={(event) => {
                      const next = [...lines];
                      next[index] = { ...next[index], quantity: event.target.value };
                      setLines(next);
                    }}
                    className={cn('mt-2 h-12 text-center text-lg', over && 'border-destructive')}
                    aria-label={`Quantity to move for ${line.sku}`}
                    aria-invalid={over}
                  />
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t border-border p-3">
            {overCommitted && (
              <p className="text-xs text-state-out">One or more lines exceed what is available at the source.</p>
            )}
            <Button
              className="h-14 w-full text-base"
              loading={busy}
              disabled={!from || !to || sameSite || overCommitted || totalUnits === 0}
              onClick={submit}
            >
              <Check aria-hidden />
              Move {num(totalUnits)} units
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
