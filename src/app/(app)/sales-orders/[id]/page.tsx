'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { BadgeCheck, Box, CheckCircle2, CreditCard, Receipt, Truck, Undo2, XCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, dateTime, humanise, money, num, relative } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { DetailRow, PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { ErrorState } from '@/components/shared/states';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PaymentDialog } from '@/components/shared/payment-dialog';
import { ShipDialog } from '@/components/shared/ship-dialog';
import { RaiseReturnDialog } from '@/components/shared/raise-return-dialog';
import type { Invoice, SalesOrder } from '@/lib/types';

/** Fulfilment is a real sequence, so it is numbered. */
const STAGES = [
  { status: 'pending', label: 'Placed' },
  { status: 'confirmed', label: 'Stock reserved' },
  { status: 'packed', label: 'Packed' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' },
];

export default function SalesOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const order = useApi<SalesOrder>(`/sales-orders/${id}`);

  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [shipOpen, setShipOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);

  const act = async (action: 'confirm' | 'pack' | 'deliver', message: string) => {
    setBusy(action);
    try {
      await api.post(`/sales-orders/${id}/${action}`);
      toast.success(message);
      order.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'That action did not go through');
    } finally {
      setBusy(null);
    }
  };

  if (order.error) return <ErrorState error={order.error} onRetry={order.refetch} />;

  if (order.loading || !order.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const data = order.data;
  const cancelled = data.status === 'cancelled';
  const stageIndex = STAGES.findIndex((stage) => stage.status === data.status);
  const invoice = typeof data.invoice === 'object' ? (data.invoice as Invoice) : null;
  const reservationLapsing =
    !data.inventoryReserved && data.reservationExpiresAt && new Date(data.reservationExpiresAt) > new Date();

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Sales orders', href: '/sales-orders' }, { label: data.orderNumber }]}
        eyebrow={data.customer?.name}
        title={data.orderNumber}
        description={`Shipping from ${data.warehouse?.name}. ${data.items.length} line${
          data.items.length === 1 ? '' : 's'
        }, ${num(data.fulfilment?.totalUnits ?? 0)} units.`}
        actions={
          <>
            {['draft', 'pending'].includes(data.status) && can('sales_order:confirm') && (
              <Button loading={busy === 'confirm'} onClick={() => act('confirm', 'Confirmed — stock reserved')}>
                <CheckCircle2 aria-hidden />
                Confirm and reserve
              </Button>
            )}
            {data.status === 'confirmed' && can('sales_order:fulfil') && (
              <Button variant="secondary" loading={busy === 'pack'} onClick={() => act('pack', 'Marked as packed')}>
                <Box aria-hidden />
                Mark packed
              </Button>
            )}
            {['confirmed', 'packed'].includes(data.status) && can('sales_order:fulfil') && (
              <Button onClick={() => setShipOpen(true)}>
                <Truck aria-hidden />
                Ship order
              </Button>
            )}
            {data.status === 'shipped' && can('sales_order:fulfil') && (
              <Button loading={busy === 'deliver'} onClick={() => act('deliver', 'Marked as delivered')}>
                <BadgeCheck aria-hidden />
                Confirm delivery
              </Button>
            )}
            {data.totals.balance > 0 && !cancelled && can('sales_order:payment') && (
              <Button variant="secondary" onClick={() => setPaymentOpen(true)}>
                <CreditCard aria-hidden />
                Take payment
              </Button>
            )}
            {['shipped', 'delivered'].includes(data.status) && can('return:write') && (
              <Button variant="secondary" onClick={() => setReturnOpen(true)}>
                <Undo2 aria-hidden />
                Raise return
              </Button>
            )}
            {!cancelled && data.status !== 'delivered' && can('sales_order:cancel') && (
              <Button variant="ghost" onClick={() => setCancelOpen(true)}>
                <XCircle aria-hidden />
                Cancel
              </Button>
            )}
          </>
        }
      />

      <ol className="mb-5 flex flex-wrap items-center gap-x-1 gap-y-2">
        {STAGES.map((stage, index) => {
          const done = !cancelled && stageIndex >= index;
          const current = !cancelled && stageIndex === index;
          return (
            <li key={stage.status} className="flex items-center gap-1">
              <span
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                  current
                    ? 'border-primary bg-primary/10 font-medium text-primary'
                    : done
                      ? 'border-state-ok/30 bg-state-ok-soft text-state-ok'
                      : 'border-border text-muted-foreground'
                }`}
              >
                <span className="font-mono text-2xs">{String(index + 1).padStart(2, '0')}</span>
                {stage.label}
              </span>
              {index < STAGES.length - 1 && <span className="h-px w-3 bg-border" aria-hidden />}
            </li>
          );
        })}
        {cancelled && (
          <li className="ml-2">
            <Badge tone="out" dot>
              Cancelled
            </Badge>
          </li>
        )}
      </ol>

      {reservationLapsing && (
        <div className="mb-4 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs">
          Stock is <strong>not</strong> reserved for this order. Confirm it before{' '}
          {dateTime(data.reservationExpiresAt)} or another order may take the units.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Lines</CardEyebrow>
                <CardTitle className="mt-0.5">Ordered, reserved, shipped</CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusBadge kind="salesOrder" status={data.status} />
                <StatusBadge kind="payment" status={data.paymentStatus} />
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead numeric>Qty</TableHead>
                      <TableHead numeric>Reserved</TableHead>
                      <TableHead numeric>Shipped</TableHead>
                      <TableHead numeric>Returned</TableHead>
                      <TableHead numeric>Price</TableHead>
                      <TableHead numeric>Disc</TableHead>
                      <TableHead numeric>Line total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={item.sku}>
                        <TableCell>
                          <Link
                            href={`/products/${typeof item.product === 'object' ? item.product._id : item.product}`}
                            className="block max-w-[16rem] truncate text-sm hover:underline"
                          >
                            {item.name}
                          </Link>
                          <span className="ident text-muted-foreground">{item.sku}</span>
                        </TableCell>
                        <TableCell numeric>{num(item.quantity)}</TableCell>
                        <TableCell numeric className={item.reservedQuantity > 0 ? 'text-state-hold' : 'text-muted-foreground'}>
                          {num(item.reservedQuantity)}
                        </TableCell>
                        <TableCell numeric className={item.shippedQuantity > 0 ? 'text-state-ok' : 'text-muted-foreground'}>
                          {num(item.shippedQuantity)}
                        </TableCell>
                        <TableCell numeric className={item.returnedQuantity > 0 ? 'text-state-out' : 'text-muted-foreground'}>
                          {num(item.returnedQuantity)}
                        </TableCell>
                        <TableCell numeric>{money(item.unitPrice, data.currency)}</TableCell>
                        <TableCell numeric className="text-muted-foreground">
                          {item.discountPercent}%
                        </TableCell>
                        <TableCell numeric>{money(item.lineTotal, data.currency)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right text-xs uppercase tracking-eyebrow">
                        Total
                      </TableCell>
                      <TableCell numeric className="text-sm font-semibold">
                        {money(data.totals.total, data.currency)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Payments</CardEyebrow>
                <CardTitle className="mt-0.5">
                  {money(data.totals.paid, data.currency)} of {money(data.totals.total, data.currency)} received
                </CardTitle>
              </div>
              {invoice && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/invoices/${invoice._id}`}>
                    <Receipt aria-hidden />
                    {invoice.invoiceNumber}
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent className="pt-1">
              {!data.payments.length ? (
                <p className="py-2 text-sm text-muted-foreground">
                  No payments recorded. The balance is {money(data.totals.balance, data.currency)}.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.payments.map((payment, index) => (
                    <li key={index} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                      <span>
                        {humanise(payment.method)}
                        {payment.reference && <span className="ml-2 ident text-muted-foreground">{payment.reference}</span>}
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="text-2xs text-muted-foreground">{dateShort(payment.receivedAt)}</span>
                        <span className="font-mono tabular-nums">{money(payment.amount, data.currency)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Value</CardEyebrow>
                <CardTitle className="mt-0.5">{money(data.totals.total, data.currency)}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Subtotal" mono>
                  {money(data.totals.subtotal, data.currency)}
                </DetailRow>
                <DetailRow label="Discount" mono>
                  −{money(data.totals.discount, data.currency)}
                </DetailRow>
                <DetailRow label="Tax" mono>
                  {money(data.totals.tax, data.currency)}
                </DetailRow>
                <DetailRow label="Delivery" mono>
                  {money(data.totals.shipping, data.currency)}
                </DetailRow>
                <DetailRow label="Paid" mono>
                  <span className="text-state-ok">{money(data.totals.paid, data.currency)}</span>
                </DetailRow>
                <DetailRow label="Balance" mono>
                  <span className={data.totals.balance > 0 ? 'font-semibold text-state-low' : 'text-muted-foreground'}>
                    {money(data.totals.balance, data.currency)}
                  </span>
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Delivery</CardEyebrow>
                <CardTitle className="mt-0.5">Shipping</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="From">{data.warehouse?.name}</DetailRow>
                <DetailRow label="Carrier">{data.shipping?.carrier ?? '—'}</DetailRow>
                <DetailRow label="Tracking" mono>
                  {data.shipping?.trackingNumber ?? '—'}
                </DetailRow>
                {data.shippedAt && <DetailRow label="Shipped">{dateShort(data.shippedAt)}</DetailRow>}
                {data.deliveredAt && <DetailRow label="Delivered">{dateShort(data.deliveredAt)}</DetailRow>}
              </dl>

              {data.shipping?.address && Object.values(data.shipping.address).some(Boolean) && (
                <address className="mt-3 border-t border-border pt-3 text-xs not-italic text-muted-foreground">
                  {[
                    data.shipping.address.line1,
                    data.shipping.address.line2,
                    data.shipping.address.city,
                    data.shipping.address.postalCode,
                    data.shipping.address.country,
                  ]
                    .filter(Boolean)
                    .map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                </address>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Record</CardEyebrow>
                <CardTitle className="mt-0.5">History</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Placed">{relative(data.createdAt)}</DetailRow>
                <DetailRow label="Salesperson">{data.salesperson?.name ?? '—'}</DetailRow>
                {data.confirmedAt && <DetailRow label="Confirmed">{dateShort(data.confirmedAt)}</DetailRow>}
                {data.packedAt && <DetailRow label="Packed">{dateShort(data.packedAt)}</DetailRow>}
                <DetailRow label="Stock reserved">{data.inventoryReserved ? 'Yes' : 'No'}</DetailRow>
              </dl>

              {data.notes && (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="eyebrow mb-1">Notes</p>
                  <p className="text-xs text-muted-foreground">{data.notes}</p>
                </div>
              )}

              {cancelled && data.cancelReason && (
                <div className="mt-3 rounded-md border border-state-out/30 bg-state-out-soft p-2">
                  <p className="eyebrow mb-0.5 text-state-out">Cancelled</p>
                  <p className="text-xs text-state-out">{data.cancelReason}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <ShipDialog open={shipOpen} onOpenChange={setShipOpen} order={data} onDone={order.refetch} />
      <PaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} order={data} onDone={order.refetch} />
      <RaiseReturnDialog open={returnOpen} onOpenChange={setReturnOpen} order={data} />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel ${data.orderNumber}?`}
        description="Reserved stock is released. Anything already shipped is put back on the shelf and the invoice is voided."
        confirmLabel="Cancel order"
        destructive
        requireReason
        reasonLabel="Why is this order being cancelled?"
        onConfirm={async (reason) => {
          await api.post(`/sales-orders/${id}/cancel`, { reason });
          toast.success(`${data.orderNumber} cancelled and stock released`);
          order.refetch();
        }}
      />
    </>
  );
}
