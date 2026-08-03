'use client';

import { useState } from 'react';
import { Activity } from 'lucide-react';
import { useApi, usePolling } from '@/hooks/use-api';
import { humanise, money, moneyCompact, num, relative } from '@/lib/format';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { StatTile } from '@/components/shared/stat-tile';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/shared/states';
import { CategoryDonut, MovementChart, RevenueChart, UnitsChart } from '@/components/charts/revenue-chart';
import { ChartLegend, SERIES } from '@/components/charts/chart-kit';
import type { DashboardSummary, TimeSeriesPoint } from '@/lib/types';

interface StatusBreakdown {
  byStatus: Array<{ status: string; count: number; value: number }>;
  byPaymentStatus: Array<{ status: string; count: number; value: number }>;
}

interface TopCustomer {
  customerId: string;
  name: string;
  code?: string;
  type?: string;
  revenue: number;
  orders: number;
}

export default function AnalyticsPage() {
  const [days, setDays] = useState('30');

  const summary = useApi<DashboardSummary>(`/analytics/dashboard?days=${days}`, [days]);
  const series = useApi<TimeSeriesPoint[]>(`/analytics/revenue-series?days=${days}`, [days]);
  const categories = useApi<Array<{ category: string; revenue: number; units: number }>>(
    `/analytics/revenue-by-category?days=${days}`,
    [days]
  );
  const customers = useApi<TopCustomer[]>(`/analytics/top-customers?days=${days}&limit=10`, [days]);
  const statuses = useApi<StatusBreakdown>(`/analytics/order-status?days=${days}`, [days]);
  const movements = useApi<Array<Record<string, string | number>>>('/analytics/movement-trend?days=14');
  const pulse = usePolling<{
    windowHours: number;
    ordersCreated: number;
    revenue: number;
    stockMovements: number;
    activeAlerts: number;
    cacheEnabled: boolean;
    searchEngine: string;
    at: string;
  }>('/analytics/realtime', 30_000);

  const data = summary.data;

  return (
    <>
      <PageHeader
        eyebrow="Insight"
        title="Analytics"
        description="Trends across revenue, mix, customers and warehouse activity."
        actions={
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-[10rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
                { value: '180', label: 'Last 6 months' },
                { value: '365', label: 'Last 12 months' },
              ].map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {summary.error ? (
        <ErrorState error={summary.error} onRetry={summary.refetch} />
      ) : (
        <div className="space-y-4">
          {/* Live pulse strip — the only self-refreshing element on the page. */}
          <Card>
            <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 py-3">
              <span className="flex items-center gap-2">
                <Activity className="size-4 text-state-ok" aria-hidden />
                <span className="eyebrow">Last 24 hours</span>
              </span>
              {[
                { label: 'Orders taken', value: num(pulse.data?.ordersCreated ?? 0) },
                { label: 'Revenue shipped', value: money(pulse.data?.revenue ?? 0) },
                { label: 'Stock movements', value: num(pulse.data?.stockMovements ?? 0) },
                { label: 'Open alerts', value: num(pulse.data?.activeAlerts ?? 0) },
              ].map((stat) => (
                <span key={stat.label} className="flex items-baseline gap-2">
                  <span className="text-xs text-muted-foreground">{stat.label}</span>
                  <span className="font-mono text-sm font-semibold tabular-nums">{stat.value}</span>
                </span>
              ))}
              <span className="ml-auto text-2xs text-muted-foreground">
                Search via {pulse.data?.searchEngine ?? '—'} · cache{' '}
                {pulse.data?.cacheEnabled ? 'on' : 'bypassed'} · updated {relative(pulse.data?.at)}
              </span>
            </CardContent>
          </Card>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {summary.loading || !data ? (
              Array.from({ length: 4 }).map((_, index) => <CardSkeleton key={index} />)
            ) : (
              <>
                <StatTile index={0} eyebrow="Revenue" value={moneyCompact(data.revenue.value)} kpi={data.revenue} sublabel={`vs previous ${days} days`} />
                <StatTile index={1} eyebrow="Units sold" value={num(data.unitsSold.value)} kpi={data.unitsSold} sublabel={`vs previous ${days} days`} />
                <StatTile index={2} eyebrow="New customers" value={num(data.newCustomers.value)} kpi={data.newCustomers} sublabel={`vs previous ${days} days`} />
                <StatTile
                  index={3}
                  eyebrow="Refund value"
                  value={moneyCompact(data.returnsValue.value)}
                  kpi={data.returnsValue}
                  sublabel={`vs previous ${days} days`}
                  invertTrend
                />
              </>
            )}
          </section>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Trend</CardEyebrow>
                <CardTitle className="mt-0.5">Revenue and refunds</CardTitle>
              </div>
              <ChartLegend
                items={[
                  { label: 'Revenue', color: SERIES[0] },
                  { label: 'Refunds', color: 'hsl(var(--state-out))' },
                ]}
              />
            </CardHeader>
            <CardContent className="pt-1">
              {series.loading ? (
                <Skeleton className="h-[260px]" />
              ) : (
                <RevenueChart data={series.data ?? []} />
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Volume</CardEyebrow>
                  <CardTitle className="mt-0.5">Units and orders per day</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-1">
                {series.loading ? (
                  <Skeleton className="h-[200px]" />
                ) : (
                  <UnitsChart data={series.data ?? []} />
                )}
              </CardContent>
            </Card>

            <Card>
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

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Warehouse</CardEyebrow>
                <CardTitle className="mt-0.5">Stock movement volume, last 14 days</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-1">
              {movements.loading ? (
                <Skeleton className="h-[220px]" />
              ) : (
                <MovementChart data={movements.data ?? []} />
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Customers</CardEyebrow>
                  <CardTitle className="mt-0.5">Highest revenue</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="px-0 pb-0 pt-1">
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">#</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead numeric>Orders</TableHead>
                        <TableHead numeric>Revenue</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {!customers.data?.length ? (
                        <TableRow>
                          <TableCell colSpan={4} className="p-0">
                            <EmptyState title="No customer revenue yet" message="Ship an order to populate this ranking." />
                          </TableCell>
                        </TableRow>
                      ) : (
                        customers.data.map((customer, index) => (
                          <TableRow key={customer.customerId}>
                            <TableCell mono className="text-muted-foreground">
                              {String(index + 1).padStart(2, '0')}
                            </TableCell>
                            <TableCell>
                              <span className="block max-w-[14rem] truncate text-sm">{customer.name}</span>
                              <span className="ident text-muted-foreground">
                                {customer.code}
                                {customer.type ? ` · ${humanise(customer.type)}` : ''}
                              </span>
                            </TableCell>
                            <TableCell numeric>{num(customer.orders)}</TableCell>
                            <TableCell numeric className="font-semibold">
                              {money(customer.revenue)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Pipeline</CardEyebrow>
                  <CardTitle className="mt-0.5">Orders by state</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-1">
                <div>
                  <p className="eyebrow mb-2">Fulfilment</p>
                  <ul className="space-y-1.5">
                    {(statuses.data?.byStatus ?? []).map((row, index) => {
                      const max = Math.max(...(statuses.data?.byStatus ?? []).map((item) => item.count), 1);
                      return (
                        <li key={row.status} className="flex items-center gap-3">
                          <span className="w-24 shrink-0 text-xs">{humanise(row.status)}</span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${(row.count / max) * 100}%`,
                                background: SERIES[index % SERIES.length],
                              }}
                            />
                          </span>
                          <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums">{num(row.count)}</span>
                          <span className="w-20 shrink-0 text-right font-mono text-2xs tabular-nums text-muted-foreground">
                            {moneyCompact(row.value)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="border-t border-border pt-3">
                  <p className="eyebrow mb-2">Payment</p>
                  <ul className="space-y-1.5">
                    {(statuses.data?.byPaymentStatus ?? []).map((row) => (
                      <li key={row.status} className="flex items-baseline justify-between gap-3 text-xs">
                        <span>{humanise(row.status)}</span>
                        <span className="flex items-baseline gap-3">
                          <span className="font-mono tabular-nums">{num(row.count)} orders</span>
                          <span className="font-mono tabular-nums text-muted-foreground">{moneyCompact(row.value)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
