'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, Boxes, ClipboardCheck, Download } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useRealtimeRefresh } from '@/hooks/use-realtime';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { dateShort, money, num, relative } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StockMeter } from '@/components/shared/stock-meter';
import { LiveIndicator } from '@/components/shared/live-indicator';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import { StockCountDialog } from '@/components/shared/stock-count-dialog';
import type { InventoryRow, Warehouse } from '@/lib/types';

const STATUS_FILTERS = [
  { value: 'all', label: 'All stock' },
  { value: 'low', label: 'At reorder point' },
  { value: 'out', label: 'Out of stock' },
  { value: 'in_stock', label: 'In stock' },
];

function InventoryView() {
  const params = useSearchParams();
  const { can } = useAuth();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [warehouse, setWarehouse] = useState(params.get('warehouse') ?? 'all');
  const [sort, setSort] = useState('available');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [countOpen, setCountOpen] = useState(false);

  const debouncedSearch = useDebounced(search, 300);

  const query = qs({
    q: debouncedSearch || undefined,
    status: status === 'all' ? undefined : status,
    warehouse: warehouse === 'all' ? undefined : warehouse,
    sort,
    page,
    limit,
  });

  const rows = useApi<InventoryRow[]>(`/inventory${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  // Stock is the most volatile data in the system, so this list stays live.
  const { state: liveState } = useRealtimeRefresh(() => rows.refetch(), ['stock.changed'], 1500);

  return (
    <>
      <PageHeader
        eyebrow="Stock"
        title="Inventory"
        description="Available is what you can promise a customer today. Reserved is already spoken for."
        actions={
          <>
            <LiveIndicator state={liveState} />
            <Button
              variant="secondary"
              onClick={() =>
                void api.download(
                  `/reports/low-stock/export${qs({ warehouse: warehouse === 'all' ? undefined : warehouse })}`,
                  `reorder-list-${new Date().toISOString().slice(0, 10)}.csv`
                )
              }
            >
              <Download aria-hidden />
              Export
            </Button>
            {can('inventory:count') && (
              <Button variant="secondary" onClick={() => setCountOpen(true)}>
                <ClipboardCheck aria-hidden />
                Stock count
              </Button>
            )}
            {can('inventory:transfer') && (
              <Button asChild>
                <Link href="/inventory/transfers/new">
                  <ArrowLeftRight aria-hidden />
                  Transfer stock
                </Link>
              </Button>
            )}
          </>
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
            placeholder="Product name, SKU or barcode"
            className="min-w-[13rem] flex-1"
            aria-label="Search stock"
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
              {STATUS_FILTERS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={warehouse}
            onValueChange={(value) => {
              setWarehouse(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[12rem]">
              <SelectValue placeholder="Warehouse" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All warehouses</SelectItem>
              {warehouses.data?.map((item) => (
                <SelectItem key={item._id} value={item._id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="available">Least available</SelectItem>
              <SelectItem value="-available">Most available</SelectItem>
              <SelectItem value="-onHand">Most on hand</SelectItem>
              <SelectItem value="-lastMovementAt">Recently moved</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {rows.error ? (
          <ErrorState error={rows.error} onRetry={rows.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Bin</TableHead>
                    <TableHead className="w-[11rem]">Level</TableHead>
                    <TableHead numeric>Available</TableHead>
                    <TableHead numeric>Reserved</TableHead>
                    <TableHead numeric>Inbound</TableHead>
                    <TableHead numeric>Value</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Last move</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.loading ? (
                    <TableSkeleton rows={9} cols={10} />
                  ) : !rows.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={10} className="p-0">
                        <EmptyState
                          icon={Boxes}
                          title={status === 'all' ? 'No stock records yet' : 'Nothing matches this filter'}
                          message={
                            status === 'all'
                              ? 'Stock records are created the first time you receive or transfer a product into a warehouse.'
                              : 'Try a different filter, or clear the search.'
                          }
                          action={
                            can('purchase_order:write') && status === 'all'
                              ? { label: 'Raise a purchase order', href: '/purchase-orders/new' }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.data.map((row) => (
                      <TableRow key={row._id}>
                        <TableCell>
                          <Link
                            href={`/products/${row.product?._id}`}
                            className="block max-w-[16rem] truncate font-medium hover:underline"
                          >
                            {row.product?.name ?? '—'}
                          </Link>
                          <span className="ident text-muted-foreground">
                            {row.product?.sku}
                            {row.batchCount > 0 && (
                              <span className="ml-2">
                                <Badge tone="neutral">{row.batchCount} batch</Badge>
                              </span>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[9rem] truncate text-xs">{row.warehouse?.name}</TableCell>
                        <TableCell mono className="text-muted-foreground">
                          {row.binLocation ?? '—'}
                        </TableCell>
                        <TableCell>
                          <StockMeter
                            available={row.available}
                            reserved={row.reserved}
                            incoming={row.incoming}
                            reorderPoint={row.reorderPoint}
                            size="sm"
                          />
                        </TableCell>
                        <TableCell numeric>
                          <span
                            className={
                              row.stockStatus === 'out'
                                ? 'font-semibold text-state-out'
                                : row.stockStatus === 'low'
                                  ? 'font-semibold text-state-low'
                                  : ''
                            }
                          >
                            {num(row.available)}
                          </span>
                        </TableCell>
                        <TableCell numeric className="text-state-hold">
                          {num(row.reserved)}
                        </TableCell>
                        <TableCell numeric className="text-state-transit">
                          {num(row.incoming)}
                        </TableCell>
                        <TableCell numeric className="text-muted-foreground">
                          {money(row.onHand * (row.averageCost || row.product?.costPrice || 0))}
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="stock" status={row.stockStatus} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-2xs text-muted-foreground">
                          {row.lastMovementAt ? relative(row.lastMovementAt) : dateShort(row.lastCountedAt)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={rows.meta} onPageChange={setPage} onLimitChange={setLimit} label="stock records" />
          </>
        )}
      </Card>

      <StockCountDialog open={countOpen} onOpenChange={setCountOpen} onDone={rows.refetch} />
    </>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={null}>
      <InventoryView />
    </Suspense>
  );
}
