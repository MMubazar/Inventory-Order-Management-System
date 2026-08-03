'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, ClipboardList, PackagePlus, ShoppingCart, TriangleAlert } from 'lucide-react';
import { useApi, usePolling } from '@/hooks/use-api';
import { useRealtimeRefresh } from '@/hooks/use-realtime';
import { useAuth } from '@/lib/auth-context';
import { money, moneyCompact, num, relative } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { Counter } from '@/components/motion/counter';
import { PageHeader } from '@/components/shared/page-header';
import { StatTile, MiniStat } from '@/components/shared/stat-tile';
import { LiveIndicator } from '@/components/shared/live-indicator';
import { StockMeter } from '@/components/shared/stock-meter';
import { StatusBadge } from '@/components/shared/status-badge';
import { CardSkeleton, EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import { CategoryDonut, RevenueChart } from '@/components/charts/revenue-chart';
import type { DashboardSummary, LowStockRow, SalesOrder, StockMovement, TimeSeriesPoint } from '@/lib/types';

const WINDOWS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];

interface ActivityFeed {
  recentOrders: SalesOrder[];
  recentMovements: StockMovement[];
  reorderAlerts: LowStockRow[];
}

export default function DashboardPage() {
  const { user, can } = useAuth();
  const [days, setDays] = useState('30');

  const summary = useApi<DashboardSummary>(`/analytics/dashboard?days=${days}`, [days]);
  const series = useApi<TimeSeriesPoint[]>(`/analytics/revenue-series?days=${days}`, [days]);
  const categories = useApi<Array<{ category: string; revenue: number; units: number }>>(
    `/analytics/revenue-by-category?days=${days}`,
    [days]
  );
  const activity = useApi<ActivityFeed>('/analytics/activity?limit=8');
  // Poll slowly as a fallback; realtime is what actually keeps this current.
  const pulse = usePolling<{ ordersCreated: number; revenue: number; stockMovements: number; activeAlerts: number }>(
    '/analytics/realtime',
    120_000
  );

  const { state: liveState } = useRealtimeRefresh(
    () => {
      summary.refetch();
      series.refetch();
      activity.refetch();
      pulse.refetch();
    },
    ['stock.changed', 'order.created', 'order.status', 'order.payment', 'purchase_order.received'],
    2000
  );

  const data = summary.data;
  const counts = data?.counts;
  const windowLabel = `vs previous ${days} days`;

  return (
    <>
      <PageHeader
        eyebrow={`${user?.name.split(' ')[0] ?? 'Welcome'} · ${new Date().toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}`}
        title="Operations dashboard"
        description="Stock position, order flow and money owed — refreshed as the warehouse works."
        actions={
          <>
            <LiveIndicator state={liveState} />
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="h-9 w-[9.5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WINDOWS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {can('sales_order:write') && (
              <Button asChild>
                <Link href="/sales-orders/new">
                  <ShoppingCart aria-hidden />
                  New order
                </Link>
              </Button>
            )}
          </>
        }
      />

      {summary.error ? (
        <ErrorState error={summary.error} onRetry={summary.refetch} />
      ) : (
        <div className="space-y-6">
          {/* KPI row — the one orchestrated entry animation in the app. */}
          <section aria-label="Key figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summary.loading || !data ? (
              Array.from({ length: 4 }).map((_, index) => <CardSkeleton key={index} />)
            ) : (
              <>
                <StatTile
                  index={0}
                  eyebrow="Revenue shipped"
                  value={<Counter value={data.revenue.value} format={moneyCompact} />}
                  kpi={data.revenue}
                  sublabel={windowLabel}
                />
                <StatTile
                  index={1}
                  eyebrow="Orders shipped"
                  value={<Counter value={data.orders.value} format={num} />}
                  kpi={data.orders}
                  sublabel={windowLabel}
                  href="/sales-orders?status=shipped"
                />
                <StatTile
                  index={2}
                  eyebrow="Average order"
                  value={<Counter value={data.averageOrderValue.value} format={money} />}
                  kpi={data.averageOrderValue}
                  sublabel={windowLabel}
                />
                <StatTile
                  index={3}
                  eyebrow="Refunds"
                  value={<Counter value={data.returnsValue.value} format={moneyCompact} />}
                  kpi={data.returnsValue}
                  sublabel={windowLabel}
                  invertTrend
                  href="/returns"
                />
              </>
            )}
          </section>

          {/* Things that need a person: shown before any chart. */}
          <section aria-label="Needs attention" className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {/* These stay static figures. Ten rolling numbers on one screen would
                make the roll meaningless; it belongs to the headline four. */}
            <MiniStat
              index={0}
              label="Low stock"
              value={num(counts?.lowStockItems ?? 0)}
              tone={counts?.lowStockItems ? 'warn' : 'default'}
              href="/inventory?status=low"
            />
            <MiniStat
              index={1}
              label="Out of stock"
              value={num(counts?.outOfStockItems ?? 0)}
              tone={counts?.outOfStockItems ? 'danger' : 'default'}
              href="/inventory?status=out"
            />
            <MiniStat
              index={2}
              label="To ship"
              value={num(counts?.ordersAwaitingShipment ?? 0)}
              href="/sales-orders?status=confirmed"
            />
            <MiniStat
              index={3}
              label="Open POs"
              value={num(counts?.openPurchaseOrders ?? 0)}
              href="/purchase-orders"
            />
            <MiniStat
              index={4}
              label="Overdue invoices"
              value={num(counts?.overdueInvoices ?? 0)}
              tone={counts?.overdueInvoices ? 'danger' : 'default'}
              href="/invoices?overdueOnly=true"
            />
            <MiniStat index={5} label="Open returns" value={num(counts?.openReturns ?? 0)} href="/returns" />
          </section>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <div>
                  <CardEyebrow>Revenue</CardEyebrow>
                  <CardTitle className="mt-0.5">Shipped value per day</CardTitle>
                </div>
                <div className="text-right">
                  <p className="eyebrow">Last 24h</p>
                  {/* Rolls on every realtime tick, so the live figure reads as live. */}
                  <p className="font-mono text-sm tabular-nums">
                    <Counter value={pulse.data?.revenue ?? 0} format={money} />
                  </p>
                </div>
              </CardHeader>
              <CardContent className="pt-1">
                {series.loading ? <Skeleton className="h-[260px]" /> : <RevenueChart data={series.data ?? []} />}
              </CardContent>
            </Card>

            <Card index={1}>
              <CardHeader>
                <div>
                  <CardEyebrow>Inventory</CardEyebrow>
                  <CardTitle className="mt-0.5">Stock on hand</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-1">
                <div>
                  <p className="text-3xl font-semibold tabular-nums tracking-tight">
                    <Counter value={data?.inventory.costValue ?? 0} format={moneyCompact} />
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    at weighted-average cost · retail {moneyCompact(data?.inventory.retailValue ?? 0)}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                  <div>
                    <dt className="eyebrow">Units on hand</dt>
                    <dd className="mt-0.5 font-mono text-lg tabular-nums">{num(data?.inventory.units ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Reserved</dt>
                    <dd className="mt-0.5 font-mono text-lg tabular-nums text-state-hold">
                      {num(data?.inventory.reservedUnits ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Owed to us</dt>
                    <dd className="mt-0.5 font-mono text-lg tabular-nums">
                      {moneyCompact(data?.receivables.outstanding ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Overdue</dt>
                    <dd className="mt-0.5 font-mono text-lg tabular-nums text-state-out">
                      {moneyCompact(data?.receivables.overdue ?? 0)}
                    </dd>
                  </div>
                </dl>

                <Button asChild variant="secondary" size="sm" className="w-full">
                  <Link href="/reports">
                    Open valuation report
                    <ArrowUpRight aria-hidden />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Reorder list uses the stock meter so the decision is visual. */}
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <div>
                  <CardEyebrow>Reorder now</CardEyebrow>
                  <CardTitle className="mt-0.5">At or below reorder point</CardTitle>
                </div>
                {can('purchase_order:write') && (
                  <Button asChild size="sm" variant="secondary">
                    <Link href="/purchase-orders/new">
                      <ClipboardList aria-hidden />
                      Raise a PO
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="px-0 pb-0 pt-1">
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Warehouse</TableHead>
                        <TableHead className="w-[13rem]">Level</TableHead>
                        <TableHead numeric>Available</TableHead>
                        <TableHead numeric>Suggested</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activity.loading ? (
                        <TableSkeleton rows={5} cols={5} />
                      ) : !activity.data?.reorderAlerts.length ? (
                        <TableRow>
                          <TableCell colSpan={5} className="p-0">
                            <EmptyState
                              icon={TriangleAlert}
                              title="Everything is above its reorder point"
                              message="Products appear here as soon as available stock falls to the level you set."
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        activity.data.reorderAlerts.slice(0, 6).map((row) => (
                          <TableRow key={`${row.productId}-${row.warehouseId}`}>
                            <TableCell>
                              <Link
                                href={`/products/${row.productId}`}
                                className="block max-w-[16rem] truncate font-medium hover:underline"
                              >
                                {row.name}
                              </Link>
                              <span className="ident text-muted-foreground">{row.sku}</span>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">{row.warehouse}</TableCell>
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
                              <span className={row.available <= 0 ? 'font-semibold text-state-out' : ''}>
                                {num(row.available)}
                              </span>
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {num(row.reorderQuantity)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </CardContent>
            </Card>

            <Card index={1}>
              <CardHeader>
                <div>
                  <CardEyebrow>Mix</CardEyebrow>
                  <CardTitle className="mt-0.5">Revenue by category</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-1">
                {categories.loading ? (
                  <Skeleton className="h-[240px]" />
                ) : (
                  <CategoryDonut data={categories.data ?? []} />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Orders</CardEyebrow>
                  <CardTitle className="mt-0.5">Latest activity</CardTitle>
                </div>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/sales-orders">View all</Link>
                </Button>
              </CardHeader>
              <CardContent className="px-0 pb-0 pt-1">
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Order</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead numeric>Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activity.loading ? (
                        <TableSkeleton rows={5} cols={4} />
                      ) : !activity.data?.recentOrders.length ? (
                        <TableRow>
                          <TableCell colSpan={4} className="p-0">
                            <EmptyState
                              icon={ShoppingCart}
                              title="No orders yet"
                              message="Create the first sales order to start reserving stock."
                              action={can('sales_order:write') ? { label: 'New order', href: '/sales-orders/new' } : undefined}
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        activity.data.recentOrders.map((order) => (
                          <TableRow key={order._id}>
                            <TableCell mono>
                              <Link href={`/sales-orders/${order._id}`} className="hover:underline">
                                {order.orderNumber}
                              </Link>
                              <span className="ml-2 text-2xs text-muted-foreground">
                                {relative(order.createdAt)}
                              </span>
                            </TableCell>
                            <TableCell className="max-w-[10rem] truncate text-xs">
                              {order.customer?.name ?? '—'}
                            </TableCell>
                            <TableCell>
                              <StatusBadge kind="salesOrder" status={order.status} />
                            </TableCell>
                            <TableCell numeric>{money(order.totals?.total ?? 0, order.currency)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </CardContent>
            </Card>

            <Card index={1}>
              <CardHeader>
                <div>
                  <CardEyebrow>Warehouse</CardEyebrow>
                  <CardTitle className="mt-0.5">Recent stock movements</CardTitle>
                </div>
                <p className="text-2xs text-muted-foreground">
                  {num(pulse.data?.stockMovements ?? 0)} in 24h
                </p>
              </CardHeader>
              <CardContent className="px-0 pb-0 pt-1">
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Event</TableHead>
                        <TableHead numeric>Change</TableHead>
                        <TableHead>When</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activity.loading ? (
                        <TableSkeleton rows={5} cols={4} />
                      ) : !activity.data?.recentMovements.length ? (
                        <TableRow>
                          <TableCell colSpan={4} className="p-0">
                            <EmptyState
                              icon={PackagePlus}
                              title="No stock movements yet"
                              message="Receive a purchase order to put stock on the shelf and start the ledger."
                              action={
                                can('purchase_order:write')
                                  ? { label: 'Raise a purchase order', href: '/purchase-orders/new' }
                                  : undefined
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        activity.data.recentMovements.map((movement) => (
                          <TableRow key={movement._id}>
                            <TableCell>
                              <span className="ident block">{movement.product?.sku ?? '—'}</span>
                              <span className="block max-w-[12rem] truncate text-2xs text-muted-foreground">
                                {movement.warehouse?.name}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs">
                              {movement.type.replace(/_/g, ' ')}
                              {movement.reference?.number && (
                                <span className="ident ml-1.5 text-muted-foreground">
                                  {movement.reference.number}
                                </span>
                              )}
                            </TableCell>
                            <TableCell numeric>
                              <span
                                className={
                                  movement.quantity > 0
                                    ? 'text-state-ok'
                                    : movement.quantity < 0
                                      ? 'text-state-out'
                                      : 'text-muted-foreground'
                                }
                              >
                                {movement.quantity > 0 ? '+' : ''}
                                {num(movement.quantity)}
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-2xs text-muted-foreground">
                              {relative(movement.createdAt)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
