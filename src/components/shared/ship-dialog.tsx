'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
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
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SalesOrder } from '@/lib/types';

const CARRIERS = ['DPD', 'DHL', 'UPS', 'FedEx', 'Royal Mail', 'Own fleet'];

/**
 * Shipping is the point of no return: reserved stock leaves the building and an
 * invoice is issued. The dialog says so plainly before the button is pressed.
 */
export function ShipDialog({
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
  const router = useRouter();
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [method, setMethod] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCarrier(order.shipping?.carrier ?? '');
    setTrackingNumber(order.shipping?.trackingNumber ?? '');
    setMethod(order.shipping?.method ?? '');
    setError(null);
  }, [open, order]);

  const units = order.items.reduce((sum, item) => sum + (item.reservedQuantity - item.shippedQuantity), 0);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await api.post<{ order: SalesOrder; invoiceNumber: string }>(
        `/sales-orders/${order._id}/ship`,
        {
          carrier: carrier.trim() || undefined,
          trackingNumber: trackingNumber.trim() || undefined,
          method: method.trim() || undefined,
        }
      );
      toast.success(`Shipped — invoice ${result.data.invoiceNumber} issued`, {
        action: {
          label: 'View invoice',
          onClick: () => router.push('/invoices'),
        },
      });
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not ship this order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Ship {order.orderNumber}</DialogTitle>
          <DialogDescription>
            {num(units)} units leave {order.warehouse?.name}. An invoice is issued at the same time.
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

            <Field label="Carrier">
              <Select value={carrier || 'none'} onValueChange={(value) => setCarrier(value === 'none' ? '' : value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Who is delivering?" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not specified</SelectItem>
                  {CARRIERS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field
              label="Tracking number"
              htmlFor="tracking"
              description="Included in the shipping notification to the customer."
            >
              <Input
                id="tracking"
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                placeholder="TRK123456789"
                mono
              />
            </Field>

            <Field label="Service" htmlFor="method">
              <Input
                id="method"
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                placeholder="Next day"
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Not yet
            </Button>
            <Button type="submit" loading={saving}>
              Ship and invoice
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
