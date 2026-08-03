'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import type { ReturnDoc, SalesOrder } from '@/lib/types';

interface ReturnLine {
  productId: string;
  sku: string;
  name: string;
  eligible: number;
  unitPrice: number;
  quantity: string;
  reason: string;
  condition: 'sellable' | 'damaged';
}

const RESOLUTIONS = [
  { value: 'refund', label: 'Refund', hint: 'Money back against the invoice' },
  { value: 'replacement', label: 'Replacement', hint: 'A new zero-value order is raised' },
  { value: 'store_credit', label: 'Store credit', hint: 'Reduces what the customer owes' },
];

const REASONS = [
  'Damaged in transit',
  'Wrong item received',
  'Faulty on arrival',
  'No longer required',
  'Ordered in error',
];

export function RaiseReturnDialog({
  open,
  onOpenChange,
  order,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrder;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<ReturnLine[]>([]);
  const [resolution, setResolution] = useState('refund');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLines(
      order.items
        .filter((item) => item.shippedQuantity > item.returnedQuantity)
        .map((item) => ({
          productId: typeof item.product === 'object' ? item.product._id : item.product,
          sku: item.sku,
          name: item.name,
          eligible: item.shippedQuantity - item.returnedQuantity,
          // Refund reflects what the customer actually paid per unit, tax included.
          unitPrice: item.lineTotal / Math.max(1, item.quantity),
          quantity: '0',
          reason: REASONS[0],
          condition: 'sellable',
        }))
    );
    setResolution('refund');
    setNotes('');
    setError(null);
  }, [open, order]);

  const active = lines.filter((line) => Number(line.quantity) > 0);
  const refundTotal = active.reduce((sum, line) => sum + Number(line.quantity) * line.unitPrice, 0);
  const overReturn = lines.some((line) => Number(line.quantity) > line.eligible);

  const submit = async () => {
    if (!active.length) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.post<ReturnDoc>('/returns', {
        salesOrder: order._id,
        resolution,
        notes: notes.trim() || undefined,
        lines: active.map((line) => ({
          product: line.productId,
          quantity: Number(line.quantity),
          reason: line.reason,
          condition: line.condition,
        })),
      });
      toast.success(`${created.data.returnNumber} raised`);
      onOpenChange(false);
      router.push('/returns');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not raise this return');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>Raise a return — {order.orderNumber}</DialogTitle>
          <DialogDescription>
            Sellable units go back on the shelf when received. Damaged units are written off.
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
              Nothing on this order is eligible for return — either it has not shipped, or everything has already
              been returned.
            </p>
          ) : (
            <>
              <div className="overflow-hidden rounded-md border border-border">
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead numeric>Eligible</TableHead>
                        <TableHead numeric className="w-20">
                          Return
                        </TableHead>
                        <TableHead className="w-40">Reason</TableHead>
                        <TableHead className="w-32">Condition</TableHead>
                        <TableHead numeric>Refund</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.map((line, index) => {
                        const update = (patch: Partial<ReturnLine>) => {
                          const next = [...lines];
                          next[index] = { ...next[index], ...patch };
                          setLines(next);
                        };
                        const over = Number(line.quantity) > line.eligible;

                        return (
                          <TableRow key={line.sku}>
                            <TableCell>
                              <span className="block max-w-[12rem] truncate text-sm">{line.name}</span>
                              <span className="ident text-muted-foreground">{line.sku}</span>
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {num(line.eligible)}
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min={0}
                                max={line.eligible}
                                value={line.quantity}
                                onChange={(event) => update({ quantity: event.target.value })}
                                className="h-8"
                                aria-label={`Quantity to return for ${line.sku}`}
                                aria-invalid={over}
                              />
                            </TableCell>
                            <TableCell>
                              <Select value={line.reason} onValueChange={(value) => update({ reason: value })}>
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {REASONS.map((reason) => (
                                    <SelectItem key={reason} value={reason}>
                                      {reason}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select
                                value={line.condition}
                                onValueChange={(value) => update({ condition: value as 'sellable' | 'damaged' })}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="sellable">Sellable</SelectItem>
                                  <SelectItem value="damaged">Damaged</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell numeric>
                              {money(Number(line.quantity) * line.unitPrice, order.currency)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableWrap>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Resolution" required>
                  <Select value={resolution} onValueChange={setResolution}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RESOLUTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label} — {option.hint}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field label="Notes">
                  <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
                </Field>
              </div>

              {active.length > 0 && (
                <p className="rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
                  Returning <span className="font-mono font-semibold text-foreground">{num(active.reduce((sum, line) => sum + Number(line.quantity), 0))}</span>{' '}
                  units for a refund value of{' '}
                  <span className="font-mono font-semibold text-foreground">{money(refundTotal, order.currency)}</span>.
                  The return still needs approving before goods are booked back in.
                </p>
              )}
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} disabled={!active.length || overReturn}>
            Raise return
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
