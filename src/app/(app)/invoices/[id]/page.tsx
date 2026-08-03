'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { Mail, Printer, XCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, money, num } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { ErrorState } from '@/components/shared/states';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import type { Invoice } from '@/lib/types';

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const invoice = useApi<Invoice>(`/invoices/${id}`);

  const [sending, setSending] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      const result = await api.post<{ to: string; sent: boolean; note?: string }>(`/invoices/${id}/send`, {});
      if (result.data.sent) toast.success(`Emailed to ${result.data.to}`);
      else toast.info(result.data.note ?? 'SMTP is disabled — the message was logged instead');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not send this invoice');
    } finally {
      setSending(false);
    }
  };

  if (invoice.error) return <ErrorState error={invoice.error} onRetry={invoice.refetch} />;

  if (invoice.loading || !invoice.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const data = invoice.data;
  const company = data.company ?? {};
  const address = data.customerSnapshot?.address ?? {};
  const orderId = typeof data.salesOrder === 'object' ? data.salesOrder._id : data.salesOrder;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Invoices', href: '/invoices' }, { label: data.invoiceNumber }]}
        eyebrow={data.customerSnapshot?.name}
        title={data.invoiceNumber}
        description={`Raised against order ${data.orderNumber}.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden />
              Print
            </Button>
            {can('invoice:write') && (
              <Button variant="secondary" loading={sending} onClick={send}>
                <Mail aria-hidden />
                Email to customer
              </Button>
            )}
            {can('invoice:void') && data.status !== 'void' && (
              <Button variant="ghost" onClick={() => setVoidOpen(true)}>
                <XCircle aria-hidden />
                Void
              </Button>
            )}
          </>
        }
      />

      {/* Print-friendly document: white surface, no chrome, real hierarchy. */}
      <Card className="mx-auto max-w-3xl print:border-0 print:shadow-none">
        <CardContent className="p-6 sm:p-8">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
            <div>
              <p className="text-lg font-semibold tracking-tight">{company.name ?? 'Your company'}</p>
              <span className="hazard-rule mt-1 block h-[3px] w-12 rounded-full" />
              <address className="mt-3 text-xs not-italic leading-relaxed text-muted-foreground">
                {company.address && <span className="block">{company.address}</span>}
                {company.email && <span className="block">{company.email}</span>}
                {company.phone && <span className="block">{company.phone}</span>}
                {company.taxId && <span className="block">Tax {company.taxId}</span>}
              </address>
            </div>

            <div className="text-right">
              <p className="eyebrow">Invoice</p>
              <p className="mt-0.5 font-mono text-xl font-semibold">{data.invoiceNumber}</p>
              <div className="mt-2">
                <StatusBadge kind="invoice" status={data.status} />
              </div>
              <dl className="mt-3 space-y-0.5 text-xs">
                <div className="flex justify-end gap-3">
                  <dt className="text-muted-foreground">Issued</dt>
                  <dd className="font-mono">{dateShort(data.issuedAt)}</dd>
                </div>
                <div className="flex justify-end gap-3">
                  <dt className="text-muted-foreground">Due</dt>
                  <dd className="font-mono">{dateShort(data.dueAt)}</dd>
                </div>
                <div className="flex justify-end gap-3">
                  <dt className="text-muted-foreground">Order</dt>
                  <dd className="font-mono">
                    <Link href={`/sales-orders/${orderId}`} className="hover:underline print:no-underline">
                      {data.orderNumber}
                    </Link>
                  </dd>
                </div>
              </dl>
            </div>
          </header>

          <div className="grid gap-6 py-6 sm:grid-cols-2">
            <div>
              <p className="eyebrow mb-1.5">Billed to</p>
              <p className="text-sm font-medium">{data.customerSnapshot?.name}</p>
              <address className="mt-1 text-xs not-italic leading-relaxed text-muted-foreground">
                {[address.line1, address.line2, address.city, address.postalCode, address.country]
                  .filter(Boolean)
                  .map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                {data.customerSnapshot?.email && <span className="mt-1 block">{data.customerSnapshot.email}</span>}
              </address>
            </div>

            <div className="sm:text-right">
              <p className="eyebrow mb-1.5">Amount due</p>
              <p className="text-3xl font-semibold tabular-nums tracking-tight">
                {money(data.totals.balance, data.currency)}
              </p>
              {data.totals.paid > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {money(data.totals.paid, data.currency)} already received
                </p>
              )}
            </div>
          </div>

          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead numeric>Qty</TableHead>
                  <TableHead numeric>Unit price</TableHead>
                  <TableHead numeric>Disc</TableHead>
                  <TableHead numeric>Tax</TableHead>
                  <TableHead numeric>Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.lines.map((line, index) => (
                  <TableRow key={`${line.sku}-${index}`}>
                    <TableCell>
                      <span className="block text-sm">{line.name}</span>
                      <span className="ident text-muted-foreground">{line.sku}</span>
                    </TableCell>
                    <TableCell numeric>{num(line.quantity)}</TableCell>
                    <TableCell numeric>{money(line.unitPrice, data.currency)}</TableCell>
                    <TableCell numeric className="text-muted-foreground">
                      {line.discountPercent || 0}%
                    </TableCell>
                    <TableCell numeric className="text-muted-foreground">
                      {line.taxPercent || 0}%
                    </TableCell>
                    <TableCell numeric>{money(line.lineTotal, data.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>

          <div className="mt-6 flex justify-end">
            <dl className="w-full max-w-xs space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-mono tabular-nums">{money(data.totals.subtotal, data.currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Discount</dt>
                <dd className="font-mono tabular-nums">−{money(data.totals.discount, data.currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tax</dt>
                <dd className="font-mono tabular-nums">{money(data.totals.tax, data.currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Delivery</dt>
                <dd className="font-mono tabular-nums">{money(data.totals.shipping, data.currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-1 text-base font-semibold">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{money(data.totals.total, data.currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Paid</dt>
                <dd className="font-mono tabular-nums text-state-ok">{money(data.totals.paid, data.currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-1 font-semibold">
                <dt>Balance</dt>
                <dd className="font-mono tabular-nums">{money(data.totals.balance, data.currency)}</dd>
              </div>
            </dl>
          </div>

          <footer className="mt-8 border-t border-border pt-4 text-2xs text-muted-foreground">
            Payment is due by {dateShort(data.dueAt)}. Quote{' '}
            <span className="ident">{data.invoiceNumber}</span> on any remittance.
          </footer>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        title={`Void ${data.invoiceNumber}?`}
        description="Voiding is only possible while no payment has been applied. Use a return for anything already paid."
        confirmLabel="Void invoice"
        destructive
        requireReason
        reasonLabel="Why is this being voided?"
        onConfirm={async (reason) => {
          await api.post(`/invoices/${id}/void`, { reason });
          toast.success(`${data.invoiceNumber} voided`);
          invoice.refetch();
        }}
      />
    </>
  );
}
