'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Receipt } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { dateShort, money, num } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { Invoice } from '@/lib/types';

const STATUSES = ['issued', 'partially_paid', 'paid', 'overdue', 'void'];

function InvoicesView() {
  const router = useRouter();
  const params = useSearchParams();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(params.get('overdueOnly') === 'true');
  const [page, setPage] = useState(1);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    status: status === 'all' ? undefined : status,
    overdueOnly: overdueOnly ? 'true' : undefined,
    page,
    limit: 20,
  });

  const invoices = useApi<Invoice[]>(`/invoices${query}`, [query]);
  const aged = useApi<Array<{ bucket: string; balance: number; orders: number }>>('/invoices/aged-receivables');

  const totalOutstanding = aged.data?.reduce((sum, bucket) => sum + bucket.balance, 0) ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Selling"
        title="Invoices"
        description="Issued automatically when an order ships. Payments recorded on the order flow through here."
      />

      {/* Aged receivables read first: they are what finance acts on. */}
      <section aria-label="Aged receivables" className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4">
          <CardEyebrow>Total outstanding</CardEyebrow>
          <CardTitle className="mt-1 text-2xl tabular-nums">{money(totalOutstanding)}</CardTitle>
        </Card>
        {(aged.data ?? []).map((bucket) => (
          <Card key={bucket.bucket} className="p-4">
            <CardEyebrow>{bucket.bucket}</CardEyebrow>
            <p
              className={`mt-1 text-2xl font-semibold tabular-nums ${
                bucket.bucket.startsWith('90') ? 'text-state-out' : bucket.bucket.startsWith('61') ? 'text-state-low' : ''
              }`}
            >
              {money(bucket.balance)}
            </p>
            <p className="mt-0.5 text-2xs text-muted-foreground">{num(bucket.orders)} orders</p>
          </Card>
        ))}
      </section>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Invoice, order number or customer"
            className="min-w-[13rem] flex-1"
            aria-label="Search invoices"
          />

          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[11rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant={overdueOnly ? 'accent' : 'secondary'}
            onClick={() => {
              setOverdueOnly((value) => !value);
              setPage(1);
            }}
            aria-pressed={overdueOnly}
          >
            Overdue only
          </Button>
        </div>

        {invoices.error ? (
          <ErrorState error={invoices.error} onRetry={invoices.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead numeric>Total</TableHead>
                    <TableHead numeric>Paid</TableHead>
                    <TableHead numeric>Balance</TableHead>
                    <TableHead>Due</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.loading ? (
                    <TableSkeleton rows={8} cols={8} />
                  ) : !invoices.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={8} className="p-0">
                        <EmptyState
                          icon={Receipt}
                          title={overdueOnly ? 'Nothing overdue' : 'No invoices yet'}
                          message={
                            overdueOnly
                              ? 'Every issued invoice is inside its payment terms.'
                              : 'An invoice is created the moment an order ships.'
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    invoices.data.map((invoice) => (
                      <TableRow
                        key={invoice._id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/invoices/${invoice._id}`)}
                      >
                        <TableCell mono>
                          <Link
                            href={`/invoices/${invoice._id}`}
                            className="hover:underline"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {invoice.invoiceNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-[14rem] truncate text-xs">
                          {invoice.customerSnapshot?.name ?? invoice.customer?.name}
                        </TableCell>
                        <TableCell mono className="text-muted-foreground">
                          {invoice.orderNumber}
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="invoice" status={invoice.status} />
                        </TableCell>
                        <TableCell numeric>{money(invoice.totals.total, invoice.currency)}</TableCell>
                        <TableCell numeric className="text-state-ok">
                          {money(invoice.totals.paid, invoice.currency)}
                        </TableCell>
                        <TableCell numeric>
                          <span className={invoice.totals.balance > 0 ? 'font-semibold text-state-low' : 'text-muted-foreground'}>
                            {money(invoice.totals.balance, invoice.currency)}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          <span className="flex items-center gap-2">
                            {dateShort(invoice.dueAt)}
                            {invoice.isOverdue && <Badge tone="out">{invoice.daysOverdue}d late</Badge>}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={invoices.meta} onPageChange={setPage} label="invoices" />
          </>
        )}
      </Card>
    </>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <InvoicesView />
    </Suspense>
  );
}
