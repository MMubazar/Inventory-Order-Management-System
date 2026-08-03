'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Product, Warehouse } from '@/lib/types';

const REASONS = [
  { value: 'adjustment', label: 'Correction', hint: 'System count was wrong' },
  { value: 'write_off', label: 'Write-off', hint: 'Damaged, lost or expired' },
  { value: 'stock_count', label: 'Stock count', hint: 'Result of a physical count' },
];

/**
 * Manual stock adjustment. The delta is entered as a signed number because that
 * is what the ledger records — the preview line spells out the resulting balance
 * so nobody has to do the arithmetic in their head.
 */
export function AdjustStockDialog({
  open,
  onOpenChange,
  product,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product;
  onDone: () => void;
}) {
  const warehouses = useApi<Warehouse[]>(open ? '/warehouses?limit=100&isActive=true' : null);

  const [warehouseId, setWarehouseId] = useState('');
  const [direction, setDirection] = useState<'add' | 'remove'>('remove');
  const [quantity, setQuantity] = useState('');
  const [type, setType] = useState('adjustment');
  const [reason, setReason] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const first = product.stock?.[0]?.warehouse._id ?? warehouses.data?.[0]?._id ?? '';
    setWarehouseId(first);
    setQuantity('');
    setReason('');
    setBatchNumber('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product, warehouses.data]);

  const current = product.stock?.find((row) => row.warehouse._id === warehouseId);
  const delta = (direction === 'remove' ? -1 : 1) * (Number(quantity) || 0);
  const resulting = (current?.onHand ?? 0) + delta;
  const invalid = direction === 'remove' && resulting < 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!warehouseId || delta === 0) return;

    setSaving(true);
    setError(null);
    try {
      await api.post('/inventory/adjust', {
        product: product._id,
        warehouse: warehouseId,
        quantityDelta: delta,
        reason,
        type,
        ...(batchNumber ? { batchNumber } : {}),
      });
      toast.success(`Stock adjusted by ${delta > 0 ? '+' : ''}${num(delta)}`);
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not adjust stock');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust stock</DialogTitle>
          <DialogDescription>
            {product.name} · <span className="ident">{product.sku}</span>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit}>
          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
              >
                {error}
              </p>
            )}

            <Field label="Warehouse" required>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a warehouse" />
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

            <div className="grid grid-cols-2 gap-3">
              <Field label="Direction" required>
                <Select value={direction} onValueChange={(value) => setDirection(value as 'add' | 'remove')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="add">Add stock</SelectItem>
                    <SelectItem value="remove">Remove stock</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Quantity" required hint={current ? `${num(current.onHand)} on hand` : undefined}>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                  aria-invalid={invalid}
                />
              </Field>
            </div>

            <Field label="Kind" required>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REASONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label} — {option.hint}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {product.trackBatches && (
              <Field
                label="Batch number"
                description={
                  direction === 'remove'
                    ? 'Leave blank to consume the earliest-expiring batch first.'
                    : 'A new batch is created if this number is not already on hand.'
                }
              >
                <Input value={batchNumber} onChange={(event) => setBatchNumber(event.target.value)} mono />
              </Field>
            )}

            <Field
              label="Reason"
              required
              description="Recorded in the movement ledger and the audit trail."
            >
              <Textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Two units crushed in bay 4"
                minLength={3}
                required
              />
            </Field>

            {quantity && current && (
              <p
                className={`rounded-md border px-3 py-2 text-xs ${
                  invalid
                    ? 'border-state-out/30 bg-state-out-soft text-state-out'
                    : 'border-border bg-muted text-muted-foreground'
                }`}
              >
                {invalid ? (
                  <>
                    Cannot remove {num(Math.abs(delta))} — only {num(current.onHand)} on hand at this
                    warehouse.
                  </>
                ) : (
                  <>
                    On hand goes from <span className="font-mono">{num(current.onHand)}</span> to{' '}
                    <span className="font-mono font-semibold text-foreground">{num(resulting)}</span>. Available
                    becomes <span className="font-mono">{num(resulting - current.reserved)}</span>.
                  </>
                )}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={invalid || !quantity || reason.length < 3}>
              Adjust stock
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
