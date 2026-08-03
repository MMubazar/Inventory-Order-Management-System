'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, ShoppingCart } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, money, num } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { SalesOrder, Warehouse } from '@/lib/types';

const STATUSES = ['draft', 'pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['unpaid', 'partially_paid', 'paid', 'refunded'];

function SalesOrdersView() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useAuth();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [warehouse, setWarehouse] = useState('all');
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [page, setPage] = useState(1);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    status: status === 'all' ? undefined : status,
    paymentStatus: paymentStatus === 'all' ? undefined : paymentStatus,
    warehouse: warehouse === 'all' ? undefined : warehouse,
    unpaidOnly: unpaidOnly ? 'true' : undefined,
    page,
    limit: 20,
  });

  const orders = useApi<SalesOrder[]>(`/sales-orders${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  return (
    <>
      <PageHeader
        eyebrow="Selling"
        title="Sales orders"
        description="Confirming an order reserves stock. Shipping consumes it and issues an invoice."
        actions={
          can('sales_order:write') && (
            <Button asChild>
              <Link href="/sales-orders/new">
                <Plus aria-hidden />
                New order
              </Link>
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Order number"
            className="min-w-[10rem] flex-1"
            aria-label="Search sales orders"
          />

          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[10.5rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={paymentStatus} onValueChange={setPaymentStatus}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue placeholder="Payment" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any payment state</SelectItem>
              {PAYMENT_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={warehouse} onValueChange={setWarehouse}>
            <SelectTrigger className="w-[12rem]">
              <SelectValue placeholder="Shipping from" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any warehouse</SelectItem>
              {warehouses.data?.map((item) => (
                <SelectItem key={item._id} value={item._id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant={unpaidOnly ? 'accent' : 'secondary'}
            onClick={() => {
              setUnpaidOnly((value) => !value);
              setPage(1);
            }}
            aria-pressed={unpaidOnly}
          >
            Has balance
          </Button>
        </div>

        {orders.error ? (
          <ErrorState error={orders.error} onRetry={orders.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead numeric>Units</TableHead>
                    <TableHead numeric>Total</TableHead>
                    <TableHead numeric>Balance</TableHead>
                    <TableHead>Placed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.loading ? (
                    <TableSkeleton rows={8} cols={8} />
                  ) : !orders.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={8} className="p-0">
                        <EmptyState
                          icon={ShoppingCart}
                          title={status === 'all' ? 'No sales orders yet' : 'Nothing matches this filter'}
                          message={
                            status === 'all'
                              ? 'Create an order to reserve stock against a customer.'
                              : 'Try a different status or clear the filters.'
                          }
                          action={
                            can('sales_order:write') && status === 'all'
                              ? { label: 'New order', href: '/sales-orders/new' }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    orders.data.map((order) => (
                      <TableRow
                        key={order._id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/sales-orders/${order._id}`)}
                      >
                        <TableCell mono>
                          <Link
                            href={`/sales-orders/${order._id}`}
                            className="hover:underline"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {order.orderNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-[14rem] truncate text-xs">{order.customer?.name}</TableCell>
                        <TableCell>
                          <StatusBadge kind="salesOrder" status={order.status} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="payment" status={order.paymentStatus} />
                        </TableCell>
                        <TableCell numeric className="text-muted-foreground">
                          {num(order.unitCount ?? order.items.reduce((sum, item) => sum + item.quantity, 0))}
                        </TableCell>
                        <TableCell numeric>{money(order.totals.total, order.currency)}</TableCell>
                        <TableCell numeric>
                          <span className={order.totals.balance > 0 ? 'font-semibold text-state-low' : 'text-muted-foreground'}>
                            {money(order.totals.balance, order.currency)}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {dateShort(order.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={orders.meta} onPageChange={setPage} label="orders" />
          </>
        )}
      </Card>
    </>
  );
}

export default function SalesOrdersPage() {
  return (
    <Suspense fallback={null}>
      <SalesOrdersView />
    </Suspense>
  );
}
