'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, PackageCheck, Send, XCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, dateTime, humanise, money, num } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { DetailRow, PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { ReceiveGoodsDialog } from '@/components/shared/receive-goods-dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Skeleton } from '@/components/ui/misc';
import { StatusBadge } from '@/components/shared/status-badge';
import type { PurchaseOrder } from '@/lib/types';

/** The PO lifecycle is a genuine sequence, so it is numbered. */
const STAGES: Array<{ status: string; label: string }> = [
  { status: 'draft', label: 'Drafted' },
  { status: 'submitted', label: 'Submitted' },
  { status: 'approved', label: 'Approved' },
  { status: 'partially_received', label: 'Receiving' },
  { status: 'received', label: 'Received' },
];

export default function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const order = useApi<PurchaseOrder>(`/purchase-orders/${id}`);

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (action: 'submit' | 'approve', label: string) => {
    setBusy(action);
    try {
      await api.post(`/purchase-orders/${id}/${action}`);
      toast.success(label);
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
        <Skeleton className="h-56" />
      </div>
    );
  }

  const data = order.data;
  const currentStageIndex = STAGES.findIndex((stage) => stage.status === data.status);
  const cancelled = data.status === 'cancelled';
  const orderedUnits = data.items.reduce((sum, item) => sum + item.quantityOrdered, 0);
  const receivedUnits = data.items.reduce((sum, item) => sum + item.quantityReceived, 0);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Purchase orders', href: '/purchase-orders' }, { label: data.poNumber }]}
        eyebrow={data.supplier?.name}
        title={data.poNumber}
        description={`Delivering to ${data.warehouse?.name}. ${num(receivedUnits)} of ${num(orderedUnits)} units received.`}
        actions={
          <>
            {data.status === 'draft' && can('purchase_order:write') && (
              <Button loading={busy === 'submit'} onClick={() => act('submit', 'Submitted for approval')}>
                <Send aria-hidden />
                Submit for approval
              </Button>
            )}
            {data.status === 'submitted' && can('purchase_order:approve') && (
              <Button loading={busy === 'approve'} onClick={() => act('approve', 'Approved — quantities booked as inbound')}>
                <CheckCircle2 aria-hidden />
                Approve
              </Button>
            )}
            {['approved', 'partially_received'].includes(data.status) && can('purchase_order:receive') && (
              <Button onClick={() => setReceiveOpen(true)}>
                <PackageCheck aria-hidden />
                Receive goods
              </Button>
            )}
            {!cancelled && data.status !== 'received' && can('purchase_order:cancel') && (
              <Button variant="ghost" onClick={() => setCancelOpen(true)}>
                <XCircle aria-hidden />
                Cancel
              </Button>
            )}
          </>
        }
      />

      {/* Numbered stepper: the order genuinely moves through these in sequence. */}
      <ol className="mb-5 flex flex-wrap items-center gap-x-1 gap-y-2">
        {STAGES.map((stage, index) => {
          const done = !cancelled && currentStageIndex >= index;
          const current = !cancelled && currentStageIndex === index;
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

      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Lines</CardEyebrow>
                <CardTitle className="mt-0.5">Ordered and received</CardTitle>
              </div>
              <StatusBadge kind="purchaseOrder" status={data.status} />
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead numeric>Ordered</TableHead>
                      <TableHead numeric>Received</TableHead>
                      <TableHead numeric>Outstanding</TableHead>
                      <TableHead numeric>Unit cost</TableHead>
                      <TableHead numeric>Tax</TableHead>
                      <TableHead numeric>Line total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => {
                      const outstanding = item.quantityOrdered - item.quantityReceived;
                      return (
                        <TableRow key={item.sku}>
                          <TableCell>
                            <span className="block max-w-[18rem] truncate text-sm">{item.name}</span>
                            <span className="ident text-muted-foreground">{item.sku}</span>
                          </TableCell>
                          <TableCell numeric>{num(item.quantityOrdered)}</TableCell>
                          <TableCell numeric className={item.quantityReceived > 0 ? 'text-state-ok' : 'text-muted-foreground'}>
                            {num(item.quantityReceived)}
                          </TableCell>
                          <TableCell numeric className={outstanding > 0 ? 'text-state-low' : 'text-muted-foreground'}>
                            {num(outstanding)}
                          </TableCell>
                          <TableCell numeric>{money(item.unitCost, data.currency)}</TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {item.taxPercent}%
                          </TableCell>
                          <TableCell numeric>{money(item.lineTotal, data.currency)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={6} className="text-right text-xs uppercase tracking-eyebrow">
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
                <CardEyebrow>Goods received</CardEyebrow>
                <CardTitle className="mt-0.5">Receipt history</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-1">
              {!data.receipts.length ? (
                <p className="py-3 text-sm text-muted-foreground">
                  Nothing received yet. Receiving goods increases stock and records the batch and expiry, if tracked.
                </p>
              ) : (
                <ul className="space-y-3">
                  {data.receipts.map((receipt) => (
                    <li key={receipt.receiptNumber} className="rounded-md border border-border bg-muted/40 p-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="ident font-medium">{receipt.receiptNumber}</span>
                        <span className="text-2xs text-muted-foreground">
                          {dateTime(receipt.receivedAt)}
                          {receipt.receivedBy?.name ? ` · ${receipt.receivedBy.name}` : ''}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-0.5 text-xs">
                        {receipt.lines.map((line, index) => {
                          // Receipt lines store the product id; order items may hold a populated ref.
                          const item = data.items.find((candidate) => {
                            const candidateId =
                              typeof candidate.product === 'object' ? candidate.product._id : candidate.product;
                            return candidateId === line.product;
                          });
                          return (
                            <li key={index} className="flex items-baseline justify-between gap-3">
                              <span className="ident text-muted-foreground">{item?.sku ?? 'line'}</span>
                              <span className="tabular-nums">
                                {num(line.quantity)} @ {money(line.unitCost, data.currency)}
                                {line.batchNumber && <span className="ml-2 ident">batch {line.batchNumber}</span>}
                                {line.expiryDate && (
                                  <span className="ml-2 text-muted-foreground">exp {dateShort(line.expiryDate)}</span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {receipt.notes && <p className="mt-2 text-2xs text-muted-foreground">{receipt.notes}</p>}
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
                <DetailRow label="Freight" mono>
                  {money(data.totals.shipping, data.currency)}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Details</CardEyebrow>
                <CardTitle className="mt-0.5">Order record</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Supplier">{data.supplier?.name}</DetailRow>
                <DetailRow label="Terms">{humanise((data.supplier as { paymentTerms?: string })?.paymentTerms)}</DetailRow>
                <DetailRow label="Deliver to">{data.warehouse?.name}</DetailRow>
                <DetailRow label="Expected">{dateShort(data.expectedDate)}</DetailRow>
                <DetailRow label="Raised">{dateShort(data.createdAt)}</DetailRow>
                <DetailRow label="Raised by">{data.createdBy?.name ?? '—'}</DetailRow>
                {data.approvedAt && (
                  <>
                    <DetailRow label="Approved">{dateShort(data.approvedAt)}</DetailRow>
                    <DetailRow label="Approved by">{data.approvedBy?.name ?? '—'}</DetailRow>
                  </>
                )}
                {data.completedAt && <DetailRow label="Completed">{dateShort(data.completedAt)}</DetailRow>}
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

      <ReceiveGoodsDialog
        open={receiveOpen}
        onOpenChange={setReceiveOpen}
        order={data}
        onDone={order.refetch}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel ${data.poNumber}?`}
        description="Any quantities not yet received are removed from the inbound forecast. Received stock stays put."
        confirmLabel="Cancel order"
        destructive
        requireReason
        reasonLabel="Why is this being cancelled?"
        onConfirm={async (reason) => {
          await api.post(`/purchase-orders/${id}/cancel`, { reason });
          toast.success(`${data.poNumber} cancelled`);
          order.refetch();
        }}
      />
    </>
  );
}
