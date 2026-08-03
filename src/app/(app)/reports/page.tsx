'use client';

import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { dateShort, money, moneyCompact, num, percent } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import { UnitsChart } from '@/components/charts/revenue-chart';
import type { Warehouse } from '@/lib/types';

interface DailyRow {
  date: string;
  orders: number;
  units: number;
  revenue: number;
  tax: number;
  discount: number;
  averageOrderValue: number;
}

interface ValuationPayload {
  byWarehouse: Array<{
    warehouseId: string;
    warehouse: string;
    skuCount: number;
    units: number;
    costValue: number;
    retailValue: number;
    potentialMargin: number;
  }>;
  totals: { skuCount: number; units: number; costValue: number; retailValue: number; potentialMargin: number };
}

interface DeadStockRow {
  productId: string;
  sku: string;
  name: string;
  warehouse: string;
  onHand: number;
  costValue: number;
  daysSinceMovement: number | null;
}

interface TopProductRow {
  productId: string;
  sku: string;
  name: string;
  unitsSold: number;
  revenue: number;
  orders: number;
  grossMargin: number;
}

interface WarehouseRow {
  warehouseId: string;
  warehouse: string;
  code: string;
  ordersShipped: number;
  unitsShipped: number;
  revenue: number;
  receipts: number;
  unitsReceived: number;
  adjustments: number;
  averageFulfilmentHours: number | null;
  stockUnits: number;
  stockValue: number;
}

const today = new Date().toISOString().slice(0, 10);
const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

export default function ReportsPage() {
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [warehouse, setWarehouse] = useState('all');
  const [deadStockDays, setDeadStockDays] = useState('90');

  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');
  const range = qs({ from, to, warehouse: warehouse === 'all' ? undefined : warehouse });

  const daily = useApi<DailyRow[]>(`/reports/daily-sales${range}`, [range]);
  const valuation = useApi<ValuationPayload>(
    `/reports/inventory-valuation${qs({ warehouse: warehouse === 'all' ? undefined : warehouse })}`,
    [warehouse]
  );
  const deadStock = useApi<DeadStockRow[]>(
    `/reports/dead-stock${qs({ days: deadStockDays, warehouse: warehouse === 'all' ? undefined : warehouse })}`,
    [deadStockDays, warehouse]
  );
  const topProducts = useApi<TopProductRow[]>(`/reports/top-products${range}&limit=20`, [range]);
  const performance = useApi<WarehouseRow[]>(`/reports/warehouse-performance${range}`, [range]);

  const download = (name: string, extra: Record<string, string> = {}) =>
    void api.download(
      `/reports/${name}/export${qs({ from, to, warehouse: warehouse === 'all' ? undefined : warehouse, ...extra })}`,
      `${name}-${today}.csv`
    );

  const dailyTotals = (daily.data ?? []).reduce(
    (acc, row) => ({
      orders: acc.orders + row.orders,
      units: acc.units + row.units,
      revenue: acc.revenue + row.revenue,
      tax: acc.tax + row.tax,
    }),
    { orders: 0, units: 0, revenue: 0, tax: 0 }
  );

  return (
    <>
      <PageHeader
        eyebrow="Insight"
        title="Reports"
        description="Sales, valuation, dead stock and warehouse throughput. Every table exports to CSV."
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3">
          <Field label="From" htmlFor="from" className="w-40">
            <Input id="from" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="To" htmlFor="to" className="w-40">
            <Input id="to" type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field label="Warehouse" className="w-56">
            <Select value={warehouse} onValueChange={setWarehouse}>
              <SelectTrigger>
                <SelectValue />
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
          </Field>
          <div className="ml-auto flex gap-2">
            {[
              { label: 'Last 7 days', days: 7 },
              { label: '30 days', days: 30 },
              { label: '90 days', days: 90 },
            ].map((preset) => (
              <Button
                key={preset.days}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFrom(new Date(Date.now() - preset.days * 86_400_000).toISOString().slice(0, 10));
                  setTo(today);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="sales">
        <TabsList className="w-full overflow-x-auto">
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="valuation">Inventory valuation</TabsTrigger>
          <TabsTrigger value="dead-stock">Dead stock</TabsTrigger>
          <TabsTrigger value="top-products">Top sellers</TabsTrigger>
          <TabsTrigger value="warehouses">Warehouse performance</TabsTrigger>
        </TabsList>

        {/* ------------------------------- Sales -------------------------------- */}
        <TabsContent value="sales" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: 'Revenue', value: money(dailyTotals.revenue) },
              { label: 'Orders shipped', value: num(dailyTotals.orders) },
              { label: 'Units shipped', value: num(dailyTotals.units) },
              {
                label: 'Average order',
                value: money(dailyTotals.orders ? dailyTotals.revenue / dailyTotals.orders : 0),
              },
            ].map((stat) => (
              <Card key={stat.label} className="p-4">
                <CardEyebrow>{stat.label}</CardEyebrow>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</p>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Daily sales</CardEyebrow>
                <CardTitle className="mt-0.5">
                  {dateShort(from)} – {dateShort(to)}
                </CardTitle>
              </div>
              <Button variant="secondary" size="sm" onClick={() => download('daily-sales')}>
                <Download aria-hidden />
                CSV
              </Button>
            </CardHeader>
            <CardContent className="pt-1">
              {daily.loading ? (
                <Skeleton className="h-[200px]" />
              ) : (
                <UnitsChart
                  data={(daily.data ?? []).map((row) => ({
                    date: row.date,
                    revenue: row.revenue,
                    orders: row.orders,
                    units: row.units,
                    returns: 0,
                  }))}
                />
              )}
            </CardContent>
            <div>
              {daily.error ? (
                <ErrorState error={daily.error} onRetry={daily.refetch} />
              ) : (
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead numeric>Orders</TableHead>
                        <TableHead numeric>Units</TableHead>
                        <TableHead numeric>Revenue</TableHead>
                        <TableHead numeric>Tax</TableHead>
                        <TableHead numeric>Discount</TableHead>
                        <TableHead numeric>Average order</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {daily.loading ? (
                        <TableSkeleton rows={5} cols={7} />
                      ) : !daily.data?.length ? (
                        <TableRow>
                          <TableCell colSpan={7} className="p-0">
                            <EmptyState
                              icon={FileText}
                              title="No shipped orders in this window"
                              message="Revenue is counted when an order ships, not when it is placed."
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        daily.data.map((row) => (
                          <TableRow key={row.date}>
                            <TableCell mono>{row.date}</TableCell>
                            <TableCell numeric>{num(row.orders)}</TableCell>
                            <TableCell numeric>{num(row.units)}</TableCell>
                            <TableCell numeric>{money(row.revenue)}</TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {money(row.tax)}
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {money(row.discount)}
                            </TableCell>
                            <TableCell numeric>{money(row.averageOrderValue)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                    {(daily.data?.length ?? 0) > 0 && (
                      <TableFooter>
                        <TableRow>
                          <TableCell className="text-xs uppercase tracking-eyebrow">Total</TableCell>
                          <TableCell numeric>{num(dailyTotals.orders)}</TableCell>
                          <TableCell numeric>{num(dailyTotals.units)}</TableCell>
                          <TableCell numeric className="font-semibold">
                            {money(dailyTotals.revenue)}
                          </TableCell>
                          <TableCell numeric>{money(dailyTotals.tax)}</TableCell>
                          <TableCell colSpan={2} />
                        </TableRow>
                      </TableFooter>
                    )}
                  </Table>
                </TableWrap>
              )}
            </div>
          </Card>
        </TabsContent>

        {/* ---------------------------- Valuation ------------------------------ */}
        <TabsContent value="valuation" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: 'Cost value', value: moneyCompact(valuation.data?.totals.costValue ?? 0) },
              { label: 'Retail value', value: moneyCompact(valuation.data?.totals.retailValue ?? 0) },
              { label: 'Potential margin', value: moneyCompact(valuation.data?.totals.potentialMargin ?? 0) },
              { label: 'Units held', value: num(valuation.data?.totals.units ?? 0) },
            ].map((stat) => (
              <Card key={stat.label} className="p-4">
                <CardEyebrow>{stat.label}</CardEyebrow>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</p>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Valuation</CardEyebrow>
                <CardTitle className="mt-0.5">At weighted-average cost</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Warehouse</TableHead>
                      <TableHead numeric>SKUs</TableHead>
                      <TableHead numeric>Units</TableHead>
                      <TableHead numeric>Cost value</TableHead>
                      <TableHead numeric>Retail value</TableHead>
                      <TableHead numeric>Potential margin</TableHead>
                      <TableHead numeric>Margin %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {valuation.loading ? (
                      <TableSkeleton rows={3} cols={7} />
                    ) : !valuation.data?.byWarehouse.length ? (
                      <TableRow>
                        <TableCell colSpan={7} className="p-0">
                          <EmptyState title="No stock on hand" message="Receive goods to build a valuation." />
                        </TableCell>
                      </TableRow>
                    ) : (
                      valuation.data.byWarehouse.map((row) => (
                        <TableRow key={row.warehouseId}>
                          <TableCell className="font-medium">{row.warehouse}</TableCell>
                          <TableCell numeric>{num(row.skuCount)}</TableCell>
                          <TableCell numeric>{num(row.units)}</TableCell>
                          <TableCell numeric>{money(row.costValue)}</TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {money(row.retailValue)}
                          </TableCell>
                          <TableCell numeric className="text-state-ok">
                            {money(row.potentialMargin)}
                          </TableCell>
                          <TableCell numeric>
                            {row.retailValue > 0 ? percent((row.potentialMargin / row.retailValue) * 100, 1) : '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------------------- Dead stock ----------------------------- */}
        <TabsContent value="dead-stock">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Dead stock</CardEyebrow>
                <CardTitle className="mt-0.5">No outbound movement</CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <Select value={deadStockDays} onValueChange={setDeadStockDays}>
                  <SelectTrigger className="h-8 w-[9rem] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['30', '60', '90', '180', '365'].map((days) => (
                      <SelectItem key={days} value={days}>
                        Over {days} days
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="secondary" size="sm" onClick={() => download('dead-stock', { days: deadStockDays })}>
                  <Download aria-hidden />
                  CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Warehouse</TableHead>
                      <TableHead numeric>On hand</TableHead>
                      <TableHead numeric>Capital tied up</TableHead>
                      <TableHead numeric>Days idle</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deadStock.loading ? (
                      <TableSkeleton rows={6} cols={5} />
                    ) : !deadStock.data?.length ? (
                      <TableRow>
                        <TableCell colSpan={5} className="p-0">
                          <EmptyState
                            title="Nothing is sitting idle"
                            message={`Every stocked product has moved out in the last ${deadStockDays} days.`}
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      deadStock.data.map((row) => (
                        <TableRow key={`${row.productId}-${row.warehouse}`}>
                          <TableCell>
                            <span className="block max-w-[18rem] truncate text-sm">{row.name}</span>
                            <span className="ident text-muted-foreground">{row.sku}</span>
                          </TableCell>
                          <TableCell className="text-xs">{row.warehouse}</TableCell>
                          <TableCell numeric>{num(row.onHand)}</TableCell>
                          <TableCell numeric className="font-semibold">
                            {money(row.costValue)}
                          </TableCell>
                          <TableCell numeric>
                            {row.daysSinceMovement === null ? (
                              <Badge tone="out">Never moved</Badge>
                            ) : (
                              <span className={row.daysSinceMovement > 180 ? 'text-state-out' : 'text-state-low'}>
                                {num(row.daysSinceMovement)}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                  {(deadStock.data?.length ?? 0) > 0 && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={3} className="text-xs uppercase tracking-eyebrow">
                          Total capital tied up
                        </TableCell>
                        <TableCell numeric className="font-semibold">
                          {money((deadStock.data ?? []).reduce((sum, row) => sum + row.costValue, 0))}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </TableWrap>
            </CardContent>
          </Card>
        </TabsContent>

        {/* --------------------------- Top sellers ----------------------------- */}
        <TabsContent value="top-products">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Best sellers</CardEyebrow>
                <CardTitle className="mt-0.5">By units shipped</CardTitle>
              </div>
              <Button variant="secondary" size="sm" onClick={() => download('top-products')}>
                <Download aria-hidden />
                CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">#</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead numeric>Units</TableHead>
                      <TableHead numeric>Orders</TableHead>
                      <TableHead numeric>Revenue</TableHead>
                      <TableHead numeric>Gross margin</TableHead>
                      <TableHead numeric>Margin %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topProducts.loading ? (
                      <TableSkeleton rows={6} cols={7} />
                    ) : !topProducts.data?.length ? (
                      <TableRow>
                        <TableCell colSpan={7} className="p-0">
                          <EmptyState
                            title="No sales in this window"
                            message="Ship an order and it will appear here."
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      topProducts.data.map((row, index) => (
                        <TableRow key={row.productId}>
                          <TableCell mono className="text-muted-foreground">
                            {String(index + 1).padStart(2, '0')}
                          </TableCell>
                          <TableCell>
                            <span className="block max-w-[18rem] truncate text-sm">{row.name}</span>
                            <span className="ident text-muted-foreground">{row.sku}</span>
                          </TableCell>
                          <TableCell numeric className="font-semibold">
                            {num(row.unitsSold)}
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {num(row.orders)}
                          </TableCell>
                          <TableCell numeric>{money(row.revenue)}</TableCell>
                          <TableCell numeric className={row.grossMargin >= 0 ? 'text-state-ok' : 'text-state-out'}>
                            {money(row.grossMargin)}
                          </TableCell>
                          <TableCell numeric>
                            {row.revenue > 0 ? percent((row.grossMargin / row.revenue) * 100, 1) : '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------ Warehouse performance ---------------------- */}
        <TabsContent value="warehouses">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Throughput</CardEyebrow>
                <CardTitle className="mt-0.5">Warehouse performance</CardTitle>
              </div>
              <Button variant="secondary" size="sm" onClick={() => download('warehouse-performance')}>
                <Download aria-hidden />
                CSV
              </Button>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Warehouse</TableHead>
                      <TableHead numeric>Orders shipped</TableHead>
                      <TableHead numeric>Units out</TableHead>
                      <TableHead numeric>Revenue</TableHead>
                      <TableHead numeric>Receipts</TableHead>
                      <TableHead numeric>Units in</TableHead>
                      <TableHead numeric>Adjustments</TableHead>
                      <TableHead numeric>Confirm → ship</TableHead>
                      <TableHead numeric>Stock value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {performance.loading ? (
                      <TableSkeleton rows={3} cols={9} />
                    ) : !performance.data?.length ? (
                      <TableRow>
                        <TableCell colSpan={9} className="p-0">
                          <EmptyState title="No warehouses" message="Create a warehouse to see throughput here." />
                        </TableCell>
                      </TableRow>
                    ) : (
                      performance.data.map((row) => (
                        <TableRow key={row.warehouseId}>
                          <TableCell>
                            <span className="block font-medium">{row.warehouse}</span>
                            <span className="ident text-muted-foreground">{row.code}</span>
                          </TableCell>
                          <TableCell numeric>{num(row.ordersShipped)}</TableCell>
                          <TableCell numeric>{num(row.unitsShipped)}</TableCell>
                          <TableCell numeric className="font-semibold">
                            {money(row.revenue)}
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {num(row.receipts)}
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {num(row.unitsReceived)}
                          </TableCell>
                          <TableCell numeric className={row.adjustments > 0 ? 'text-state-low' : 'text-muted-foreground'}>
                            {num(row.adjustments)}
                          </TableCell>
                          <TableCell numeric>
                            {row.averageFulfilmentHours === null ? '—' : `${row.averageFulfilmentHours.toFixed(1)}h`}
                          </TableCell>
                          <TableCell numeric>{money(row.stockValue)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableWrap>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
