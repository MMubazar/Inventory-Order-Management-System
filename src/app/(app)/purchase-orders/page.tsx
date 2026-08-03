'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, Plus } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, money, num } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { PurchaseOrder, Supplier, Warehouse } from '@/lib/types';

const STATUSES = ['draft', 'submitted', 'approved', 'partially_received', 'received', 'cancelled'];

function PurchaseOrdersView() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useAuth();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [supplier, setSupplier] = useState('all');
  const [warehouse, setWarehouse] = useState('all');
  const [page, setPage] = useState(1);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    status: status === 'all' ? undefined : status,
    supplier: supplier === 'all' ? undefined : supplier,
    warehouse: warehouse === 'all' ? undefined : warehouse,
    page,
    limit: 20,
  });

  const orders = useApi<PurchaseOrder[]>(`/purchase-orders${query}`, [query]);
  const suppliers = useApi<Supplier[]>('/suppliers?limit=200');
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  return (
    <>
      <PageHeader
        eyebrow="Buying"
        title="Purchase orders"
        description="Draft, approve, then receive. Approving books the quantities as inbound stock."
        actions={
          can('purchase_order:write') && (
            <Button asChild>
              <Link href="/purchase-orders/new">
                <Plus aria-hidden />
                New purchase order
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
            placeholder="PO number"
            className="min-w-[10rem] flex-1"
            aria-label="Search purchase orders"
          />

          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[12rem]">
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

          <Select value={supplier} onValueChange={setSupplier}>
            <SelectTrigger className="w-[13rem]">
              <SelectValue placeholder="Supplier" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All suppliers</SelectItem>
              {suppliers.data?.map((item) => (
                <SelectItem key={item._id} value={item._id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={warehouse} onValueChange={setWarehouse}>
            <SelectTrigger className="w-[12rem]">
              <SelectValue placeholder="Delivering to" />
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
        </div>

        {orders.error ? (
          <ErrorState error={orders.error} onRetry={orders.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Delivering to</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-[8rem]">Received</TableHead>
                    <TableHead numeric>Lines</TableHead>
                    <TableHead numeric>Value</TableHead>
                    <TableHead>Expected</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.loading ? (
                    <TableSkeleton rows={7} cols={8} />
                  ) : !orders.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={8} className="p-0">
                        <EmptyState
                          icon={ClipboardList}
                          title={status === 'all' ? 'No purchase orders yet' : 'Nothing matches this filter'}
                          message={
                            status === 'all'
                              ? 'Raise a purchase order to bring stock in from a supplier.'
                              : 'Try a different status or clear the filters.'
                          }
                          action={
                            can('purchase_order:write') && status === 'all'
                              ? { label: 'New purchase order', href: '/purchase-orders/new' }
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
                        onClick={() => router.push(`/purchase-orders/${order._id}`)}
                      >
                        <TableCell mono>
                          <Link
                            href={`/purchase-orders/${order._id}`}
                            className="hover:underline"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {order.poNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-[13rem] truncate text-xs">{order.supplier?.name}</TableCell>
                        <TableCell className="max-w-[10rem] truncate text-xs text-muted-foreground">
                          {order.warehouse?.name}
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="purchaseOrder" status={order.status} />
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-2">
                            <span className="block h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                              <span
                                className={cn(
                                  'block h-full rounded-full',
                                  (order.receivedPercent ?? 0) >= 100 ? 'bg-state-ok' : 'bg-state-transit'
                                )}
                                style={{ width: `${order.receivedPercent ?? 0}%` }}
                              />
                            </span>
                            <span className="text-2xs tabular-nums text-muted-foreground">
                              {order.receivedPercent ?? 0}%
                            </span>
                          </span>
                        </TableCell>
                        <TableCell numeric>{order.items.length}</TableCell>
                        <TableCell numeric>{money(order.totals.total, order.currency)}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          <span className="flex items-center gap-2">
                            {dateShort(order.expectedDate)}
                            {order.isOverdue && <Badge tone="out">Late</Badge>}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={orders.meta} onPageChange={setPage} label="purchase orders" />
          </>
        )}
      </Card>
    </>
  );
}

export default function PurchaseOrdersPage() {
  return (
    <Suspense fallback={null}>
      <PurchaseOrdersView />
    </Suspense>
  );
}
