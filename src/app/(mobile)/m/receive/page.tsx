'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, ChevronLeft, MapPin, PackageCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { dateShort, money, num } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/shared/states';
import type { PurchaseOrder } from '@/lib/types';

interface PutawaySuggestion {
  bin: string;
  code: string;
  zone: string;
  reason: string;
}

interface ReceiptLine {
  productId: string;
  sku: string;
  name: string;
  outstanding: number;
  unitCost: number;
  quantity: string;
  batchNumber: string;
  expiryDate: string;
  putaway?: PutawaySuggestion | null;
}

/** Goods-in on a handheld: pick the PO, count each line in, note batch and bin. */
export default function MobileReceivePage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [busy, setBusy] = useState(false);

  const open = useApi<PurchaseOrder[]>('/purchase-orders?status=approved&limit=25');
  const partial = useApi<PurchaseOrder[]>('/purchase-orders?status=partially_received&limit=25');
  const detail = useApi<PurchaseOrder>(selected ? `/purchase-orders/${selected}` : null, [selected]);

  const start = async (po: PurchaseOrder) => {
    setSelected(po._id);

    const full = await api.data<PurchaseOrder>(`/purchase-orders/${po._id}`);

    const prepared = await Promise.all(
      full.items
        .filter((item) => item.quantityOrdered > item.quantityReceived)
        .map(async (item) => {
          const productId = typeof item.product === 'object' ? item.product._id : String(item.product);
          const warehouseId = typeof full.warehouse === 'object' ? full.warehouse._id : String(full.warehouse);

          // Ask where it should go before anyone walks anywhere.
          let putaway: PutawaySuggestion | null = null;
          try {
            putaway = await api.data<PutawaySuggestion | null>(
              `/bins/putaway-suggestion${qs({ product: productId, warehouse: warehouseId })}`
            );
          } catch {
            putaway = null;
          }

          return {
            productId,
            sku: item.sku,
            name: item.name,
            outstanding: item.quantityOrdered - item.quantityReceived,
            unitCost: item.unitCost,
            quantity: String(item.quantityOrdered - item.quantityReceived),
            batchNumber: '',
            expiryDate: '',
            putaway,
          } satisfies ReceiptLine;
        })
    );

    setLines(prepared);
  };

  const submit = async () => {
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!selected || !ready.length) return;

    setBusy(true);
    try {
      const result = await api.post<PurchaseOrder>(`/purchase-orders/${selected}/receive`, {
        lines: ready.map((line) => ({
          product: line.productId,
          quantity: Number(line.quantity),
          unitCost: line.unitCost,
          ...(line.batchNumber.trim() ? { batchNumber: line.batchNumber.trim() } : {}),
          ...(line.expiryDate ? { expiryDate: line.expiryDate } : {}),
        })),
      });

      toast.success(
        `${num(ready.reduce((sum, line) => sum + Number(line.quantity), 0))} units booked in`,
        { description: `${result.data.poNumber} is now ${result.data.status.replace(/_/g, ' ')}` }
      );

      setSelected(null);
      setLines([]);
      open.refetch();
      partial.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not record this receipt');
    } finally {
      setBusy(false);
    }
  };

  const candidates = [...(open.data ?? []), ...(partial.data ?? [])];
  const totalUnits = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  const overReceipt = lines.some((line) => Number(line.quantity) > line.outstanding);

  /* ------------------------------ PO chooser ------------------------------ */
  if (!selected) {
    return (
      <div className="space-y-4">
        <header>
          <p className="eyebrow">Goods in</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Receive a delivery</h1>
        </header>

        {open.loading || partial.loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20" />
            ))}
          </div>
        ) : !candidates.length ? (
          <Card>
            <EmptyState
              icon={PackageCheck}
              title="Nothing to receive"
              message="Approved purchase orders appear here. Ask a manager to approve one first."
            />
          </Card>
        ) : (
          <ul className="space-y-2">
            {candidates.map((po) => (
              <li key={po._id}>
                <button
                  type="button"
                  onClick={() => void start(po)}
                  className="w-full rounded-lg border border-border bg-card p-3 text-left shadow-card active:bg-muted"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="ident font-semibold">{po.poNumber}</p>
                      <p className="mt-0.5 truncate text-sm">{po.supplier?.name}</p>
                      <p className="mt-0.5 text-2xs text-muted-foreground">
                        {po.warehouse?.name} · expected {dateShort(po.expectedDate)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge tone={po.status === 'partially_received' ? 'transit' : 'hold'}>
                        {po.status === 'partially_received' ? 'Part received' : 'Approved'}
                      </Badge>
                      <p className="mt-1 font-mono text-2xs tabular-nums text-muted-foreground">
                        {po.items.length} lines
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  /* ------------------------------ Receipt form ---------------------------- */
  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            setSelected(null);
            setLines([]);
          }}
          aria-label="Back to deliveries"
        >
          <ChevronLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="ident font-semibold">{detail.data?.poNumber ?? '…'}</p>
          <p className="truncate text-2xs text-muted-foreground">
            {detail.data?.supplier?.name} → {detail.data?.warehouse?.name}
          </p>
        </div>
      </header>

      {lines.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-muted-foreground">Everything on this order has already been received.</p>
        </Card>
      ) : (
        <>
          <ul className="space-y-2">
            {lines.map((line, index) => {
              const update = (patch: Partial<ReceiptLine>) => {
                const next = [...lines];
                next[index] = { ...next[index], ...patch };
                setLines(next);
              };
              const over = Number(line.quantity) > line.outstanding;

              return (
                <li key={line.productId}>
                  <Card className="space-y-3 p-3">
                    <div>
                      <p className="text-sm font-medium leading-tight">{line.name}</p>
                      <p className="ident mt-0.5 text-muted-foreground">
                        {line.sku} · {num(line.outstanding)} outstanding · {money(line.unitCost)}
                      </p>
                    </div>

                    {line.putaway && (
                      <p className="flex items-start gap-1.5 rounded-md border border-primary/25 bg-primary/5 px-2.5 py-2 text-2xs">
                        <MapPin className="mt-px size-3 shrink-0 text-primary" aria-hidden />
                        <span>
                          Put away at <span className="font-mono font-semibold">{line.putaway.code}</span>
                          <span className="block text-muted-foreground">{line.putaway.reason}</span>
                        </span>
                      </p>
                    )}

                    <Field label="Received" error={over ? `Only ${num(line.outstanding)} outstanding` : undefined}>
                      <Input
                        type="number"
                        min={0}
                        max={line.outstanding}
                        inputMode="numeric"
                        value={line.quantity}
                        onChange={(event) => update({ quantity: event.target.value })}
                        className="h-14 text-center text-2xl"
                        aria-invalid={over}
                      />
                    </Field>

                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Batch">
                        <Input
                          value={line.batchNumber}
                          onChange={(event) => update({ batchNumber: event.target.value })}
                          placeholder="LOT-1234"
                          className="h-11"
                          mono
                        />
                      </Field>
                      <Field label="Expiry">
                        <Input
                          type="date"
                          value={line.expiryDate}
                          onChange={(event) => update({ expiryDate: event.target.value })}
                          className="h-11"
                        />
                      </Field>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          <div
            className="sticky bottom-24 space-y-2 rounded-lg border border-border bg-card p-3 shadow-raised"
          >
            <p className="text-xs text-muted-foreground">
              Booking in <span className="font-mono font-semibold text-foreground">{num(totalUnits)}</span> units.
              Stock goes up immediately.
            </p>
            <Button
              className="h-14 w-full text-base"
              loading={busy}
              disabled={overReceipt || totalUnits === 0}
              onClick={submit}
            >
              <Check aria-hidden />
              Receive {num(totalUnits)} units
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
