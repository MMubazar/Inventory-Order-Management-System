'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import type { PurchaseOrder } from '@/lib/types';

interface ReceiptLine {
  productId: string;
  sku: string;
  name: string;
  outstanding: number;
  unitCost: number;
  quantity: string;
  batchNumber: string;
  expiryDate: string;
  tracksBatches: boolean;
}

/**
 * Goods-in. Every line defaults to the full outstanding quantity because that is
 * the common case; a short delivery is corrected by editing the figure. Receiving
 * more than was ordered is rejected by the API, so the input is capped here too.
 */
export function ReceiveGoodsDialog({
  open,
  onOpenChange,
  order,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PurchaseOrder;
  onDone: () => void;
}) {
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setLines(
      order.items
        .filter((item) => item.quantityOrdered > item.quantityReceived)
        .map((item) => {
          const product = item.product as { _id?: string; trackBatches?: boolean } | string;
          const productId = typeof product === 'object' ? (product._id ?? '') : product;
          const outstanding = item.quantityOrdered - item.quantityReceived;
          return {
            productId,
            sku: item.sku,
            name: item.name,
            outstanding,
            unitCost: item.unitCost,
            quantity: String(outstanding),
            batchNumber: '',
            expiryDate: '',
            tracksBatches: typeof product === 'object' ? Boolean(product.trackBatches) : false,
          };
        })
    );
    setNotes('');
    setError(null);
  }, [open, order]);

  const submit = async () => {
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!ready.length) return;

    setSaving(true);
    setError(null);
    try {
      await api.post(`/purchase-orders/${order._id}/receive`, {
        lines: ready.map((line) => ({
          product: line.productId,
          quantity: Number(line.quantity),
          unitCost: line.unitCost,
          ...(line.batchNumber.trim() ? { batchNumber: line.batchNumber.trim() } : {}),
          ...(line.expiryDate ? { expiryDate: line.expiryDate } : {}),
        })),
        notes: notes.trim() || undefined,
      });
      toast.success(`${num(ready.reduce((sum, line) => sum + Number(line.quantity), 0))} units added to stock`);
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record this receipt');
    } finally {
      setSaving(false);
    }
  };

  const overReceipt = lines.some((line) => Number(line.quantity) > line.outstanding);
  const totalUnits = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  const totalValue = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * line.unitCost, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>Receive goods — {order.poNumber}</DialogTitle>
          <DialogDescription>
            Stock goes up as soon as you save. Batch and expiry are captured for tracked products.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {error && (
            <p
              role="alert"
              className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
            >
              {error}
            </p>
          )}

          {lines.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Everything on this order has already been received.
            </p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead numeric>Outstanding</TableHead>
                      <TableHead numeric className="w-24">
                        Receiving
                      </TableHead>
                      <TableHead className="w-32">Batch</TableHead>
                      <TableHead className="w-36">Expiry</TableHead>
                      <TableHead numeric>Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((line, index) => {
                      const update = (patch: Partial<ReceiptLine>) => {
                        const next = [...lines];
                        next[index] = { ...next[index], ...patch };
                        setLines(next);
                      };
                      const over = Number(line.quantity) > line.outstanding;

                      return (
                        <TableRow key={line.sku}>
                          <TableCell>
                            <span className="block max-w-[14rem] truncate text-sm">{line.name}</span>
                            <span className="ident text-muted-foreground">{line.sku}</span>
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {num(line.outstanding)}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              max={line.outstanding}
                              value={line.quantity}
                              onChange={(event) => update({ quantity: event.target.value })}
                              className="h-8"
                              aria-label={`Quantity received for ${line.sku}`}
                              aria-invalid={over}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={line.batchNumber}
                              onChange={(event) => update({ batchNumber: event.target.value })}
                              placeholder={line.tracksBatches ? 'LOT-1234' : 'auto'}
                              className="h-8"
                              mono
                              aria-label={`Batch number for ${line.sku}`}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="date"
                              value={line.expiryDate}
                              onChange={(event) => update({ expiryDate: event.target.value })}
                              className="h-8"
                              aria-label={`Expiry date for ${line.sku}`}
                            />
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {money((Number(line.quantity) || 0) * line.unitCost, order.currency)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableWrap>
            </div>
          )}

          {overReceipt && (
            <p className="text-xs text-state-out">
              One or more lines exceed what is still outstanding. Receiving more than was ordered is not allowed.
            </p>
          )}

          <Field label="Delivery notes" description="Condition on arrival, missing cartons, driver name.">
            <Textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="All seals intact, 2 cartons short on the last line"
            />
          </Field>

          {totalUnits > 0 && (
            <p className="rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
              Receiving <span className="font-mono font-semibold text-foreground">{num(totalUnits)}</span> units worth{' '}
              <span className="font-mono font-semibold text-foreground">{money(totalValue, order.currency)}</span> into{' '}
              {order.warehouse?.name}.
            </p>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} disabled={overReceipt || totalUnits === 0}>
            Receive {num(totalUnits)} units
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
