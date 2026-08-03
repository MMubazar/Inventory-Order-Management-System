'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { money } from '@/lib/format';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SalesOrder } from '@/lib/types';

const METHODS = [
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'credit', label: 'On account' },
  { value: 'other', label: 'Other' },
];

/** Payments cannot exceed the balance, so the amount is capped and pre-filled. */
export function PaymentDialog({
  open,
  onOpenChange,
  order,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrder;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('card');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmount(order.totals.balance.toFixed(2));
    setReference('');
    setError(null);
  }, [open, order.totals.balance]);

  const value = Number(amount) || 0;
  const over = value > order.totals.balance + 0.005;
  const remaining = order.totals.balance - value;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post(`/sales-orders/${order._id}/payments`, {
        amount: value,
        method,
        reference: reference.trim() || undefined,
      });
      toast.success(`${money(value, order.currency)} recorded`);
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record this payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Take payment</DialogTitle>
          <DialogDescription>
            {order.orderNumber} · balance {money(order.totals.balance, order.currency)}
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

            <Field
              label="Amount"
              htmlFor="payment-amount"
              required
              hint={order.currency}
              error={over ? 'More than the outstanding balance.' : undefined}
            >
              <Input
                id="payment-amount"
                type="number"
                min={0.01}
                max={order.totals.balance}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
                autoFocus
                aria-invalid={over}
              />
            </Field>

            <Field label="Method" required>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Reference" htmlFor="payment-reference" description="Card auth code, transfer reference.">
              <Input
                id="payment-reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                mono
              />
            </Field>

            {value > 0 && !over && (
              <p className="rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
                {remaining <= 0.005 ? (
                  <>This settles the order in full.</>
                ) : (
                  <>
                    Leaves a balance of{' '}
                    <span className="font-mono font-semibold text-foreground">
                      {money(remaining, order.currency)}
                    </span>
                    .
                  </>
                )}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={over || value <= 0}>
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
