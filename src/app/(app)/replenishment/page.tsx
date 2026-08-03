'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, RefreshCw, Sparkles, TrendingDown } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { humanise, money, moneyCompact, num, percent } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox, Skeleton, Tooltip } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { StatTile } from '@/components/shared/stat-tile';
import type { Warehouse } from '@/lib/types';

interface PlanLine {
  productId: string;
  warehouseId: string;
  sku: string;
  name: string;
  warehouse: string;
  warehouseCode: string;
  supplierId: string | null;
  supplierName: string | null;
  available: number;
  incoming: number;
  averageDailyDemand: number;
  demandStdDev: number;
  variability: number;
  leadTimeDays: number;
  safetyStock: number;
  dynamicReorderPoint: number;
  manualReorderPoint: number;
  effectiveReorderPoint: number;
  daysOfCover: number | null;
  stockoutRisk: 'critical' | 'high' | 'moderate' | 'low';
  suggestedOrderQuantity: number;
  unitCost: number;
  lineValue: number;
  confidence: 'high' | 'medium' | 'low' | 'none';
  trigger: string;
}

interface SupplierGroup {
  supplierId: string | null;
  supplierName: string;
  leadTimeDays: number | null;
  lines: PlanLine[];
  totalUnits: number;
  totalValue: number;
}

interface Plan {
  generatedAt: string;
  windowDays: number;
  serviceLevel: number;
  groups: SupplierGroup[];
  totals: { lines: number; units: number; value: number; criticalLines: number };
  unassigned: PlanLine[];
}

const RISK_TONES: Record<string, 'out' | 'low' | 'hold' | 'neutral'> = {
  critical: 'out',
  high: 'low',
  moderate: 'hold',
  low: 'neutral',
};

export default function ReplenishmentPage() {
  const { can } = useAuth();
  const [warehouse, setWarehouse] = useState('all');
  const [windowDays, setWindowDays] = useState('90');
  const [serviceLevel, setServiceLevel] = useState('0.95');
  const [minRisk, setMinRisk] = useState('moderate');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const query = qs({
    warehouse: warehouse === 'all' ? undefined : warehouse,
    windowDays,
    serviceLevel,
    minRisk,
  });

  const plan = useApi<Plan>(`/replenishment/plan${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  const groupKey = (group: SupplierGroup) => `${group.supplierId}:${group.lines[0]?.warehouseId}`;

  const toggleGroup = (group: SupplierGroup) => {
    const key = groupKey(group);
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const chosen = plan.data?.groups.filter((group) => selected.has(groupKey(group))) ?? [];
  const chosenValue = chosen.reduce((sum, group) => sum + group.totalValue, 0);

  const generate = async () => {
    setGenerating(true);
    try {
      const result = await api.post<{
        created: Array<{ poNumber: string; supplier: string; lines: number; value: number }>;
        skipped: Array<{ supplier: string; reason: string }>;
      }>('/replenishment/generate', {
        warehouse: warehouse === 'all' ? undefined : warehouse,
        windowDays: Number(windowDays),
        serviceLevel: Number(serviceLevel),
        minRisk,
        selections: chosen.length
          ? chosen.map((group) => ({
              supplierId: group.supplierId!,
              warehouseId: group.lines[0].warehouseId,
            }))
          : undefined,
      });

      if (result.data.created.length) {
        toast.success(`${result.data.created.length} draft purchase order(s) raised`, {
          description: 'Review each one, then submit it for approval.',
        });
      }
      for (const skip of result.data.skipped) {
        toast.warning(`${skip.supplier} skipped`, { description: skip.reason });
      }

      setSelected(new Set());
      plan.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not raise the draft orders');
    } finally {
      setGenerating(false);
    }
  };

  const refreshPoints = async () => {
    setRefreshing(true);
    try {
      const result = await api.post<{ updated: number; skipped: number }>('/replenishment/refresh-points', {
        warehouse: warehouse === 'all' ? undefined : warehouse,
        windowDays: Number(windowDays),
        serviceLevel: Number(serviceLevel),
      });
      toast.success(`${result.data.updated} reorder point(s) recalculated`, {
        description: `${result.data.skipped} skipped — no demand history to work from.`,
      });
      plan.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not refresh the reorder points');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Buying"
        title="Replenishment"
        description="What to order, how much, and from whom — worked out from demand history and supplier lead times."
        actions={
          <>
            {can('inventory:adjust') && (
              <Button variant="secondary" loading={refreshing} onClick={refreshPoints}>
                <RefreshCw aria-hidden />
                Recalculate points
              </Button>
            )}
            {can('purchase_order:write') && (
              <Button
                loading={generating}
                disabled={!plan.data?.groups.length}
                onClick={generate}
              >
                <Sparkles aria-hidden />
                {chosen.length
                  ? `Raise ${chosen.length} draft PO${chosen.length === 1 ? '' : 's'}`
                  : 'Raise all drafts'}
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Warehouse</span>
            <Select value={warehouse} onValueChange={setWarehouse}>
              <SelectTrigger className="w-52">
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
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Demand history</span>
            <Select value={windowDays} onValueChange={setWindowDays}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['30', '60', '90', '180', '365'].map((days) => (
                  <SelectItem key={days} value={days}>
                    Last {days} days
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Service level</span>
            <Select value={serviceLevel} onValueChange={setServiceLevel}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.9">90% — leaner buffer</SelectItem>
                <SelectItem value="0.95">95% — balanced</SelectItem>
                <SelectItem value="0.98">98% — cautious</SelectItem>
                <SelectItem value="0.99">99% — never run out</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Include</span>
            <Select value={minRisk} onValueChange={setMinRisk}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="critical">Out of stock only</SelectItem>
                <SelectItem value="high">High risk and worse</SelectItem>
                <SelectItem value="moderate">Moderate and worse</SelectItem>
                <SelectItem value="low">Everything below target</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <p className="ml-auto max-w-xs text-2xs text-muted-foreground">
            Safety stock is <span className="font-mono">z × σ × √leadTime</span>. Reorder point is lead-time demand
            plus that buffer.
          </p>
        </CardContent>
      </Card>

      {plan.error ? (
        <ErrorState error={plan.error} onRetry={plan.refetch} />
      ) : plan.loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-4">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile index={0} eyebrow="Lines to order" value={num(plan.data?.totals.lines ?? 0)} />
            <StatTile
              index={1}
              eyebrow="Out of stock now"
              value={num(plan.data?.totals.criticalLines ?? 0)}
              sublabel="with live demand"
            />
            <StatTile index={2} eyebrow="Units suggested" value={num(plan.data?.totals.units ?? 0)} />
            <StatTile
              index={3}
              eyebrow="Spend to recover"
              value={moneyCompact(plan.data?.totals.value ?? 0)}
              sublabel={chosen.length ? `${money(chosenValue)} selected` : 'at cost'}
            />
          </section>

          {!plan.data?.groups.length && !plan.data?.unassigned.length ? (
            <Card>
              <EmptyState
                icon={Sparkles}
                title="Nothing needs reordering"
                message="Every active product is above the reorder point that its demand history justifies."
              />
            </Card>
          ) : (
            <>
              {plan.data.groups.map((group) => {
                const key = groupKey(group);
                const isSelected = selected.has(key);

                return (
                  <Card key={key} className={cn(isSelected && 'border-primary/50')}>
                    <CardHeader>
                      <div className="flex items-start gap-3">
                        {can('purchase_order:write') && (
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleGroup(group)}
                            className="mt-1"
                            aria-label={`Select ${group.supplierName}`}
                          />
                        )}
                        <div>
                          <CardEyebrow>
                            {group.lines[0]?.warehouse} · {group.leadTimeDays ?? '?'} day lead time
                          </CardEyebrow>
                          <CardTitle className="mt-0.5">{group.supplierName}</CardTitle>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-lg font-semibold tabular-nums">{money(group.totalValue)}</p>
                        <p className="text-2xs text-muted-foreground">
                          {num(group.totalUnits)} units · {group.lines.length} lines
                        </p>
                      </div>
                    </CardHeader>

                    <CardContent className="px-0 pb-0 pt-1">
                      <TableWrap>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Product</TableHead>
                              <TableHead>Risk</TableHead>
                              <TableHead numeric>Available</TableHead>
                              <TableHead numeric>Inbound</TableHead>
                              <TableHead numeric>Demand/day</TableHead>
                              <TableHead numeric>Cover</TableHead>
                              <TableHead numeric>Reorder at</TableHead>
                              <TableHead numeric>Order</TableHead>
                              <TableHead numeric>Value</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {group.lines.map((line) => (
                              <TableRow key={`${line.productId}-${line.warehouseId}`}>
                                <TableCell>
                                  <Link
                                    href={`/products/${line.productId}`}
                                    className="block max-w-[16rem] truncate font-medium hover:underline"
                                  >
                                    {line.name}
                                  </Link>
                                  <span className="ident text-muted-foreground">{line.sku}</span>
                                </TableCell>
                                <TableCell>
                                  <span className="flex items-center gap-1.5">
                                    <Badge tone={RISK_TONES[line.stockoutRisk]} dot>
                                      {line.stockoutRisk}
                                    </Badge>
                                    {line.confidence === 'low' && (
                                      <Tooltip label="Thin demand history — treat the buffer as indicative">
                                        <AlertTriangle className="size-3 text-state-low" aria-hidden />
                                      </Tooltip>
                                    )}
                                  </span>
                                </TableCell>
                                <TableCell numeric>
                                  <span className={line.available <= 0 ? 'font-semibold text-state-out' : ''}>
                                    {num(line.available)}
                                  </span>
                                </TableCell>
                                <TableCell numeric className="text-state-transit">
                                  {num(line.incoming)}
                                </TableCell>
                                <TableCell numeric className="text-muted-foreground">
                                  <Tooltip
                                    label={`σ ${line.demandStdDev.toFixed(2)}/day · variability ${percent(line.variability * 100, 0)} · safety stock ${num(line.safetyStock)}`}
                                  >
                                    <span>{line.averageDailyDemand.toFixed(2)}</span>
                                  </Tooltip>
                                </TableCell>
                                <TableCell numeric>
                                  {line.daysOfCover === null ? (
                                    <span className="text-muted-foreground">—</span>
                                  ) : (
                                    <span
                                      className={cn(
                                        line.daysOfCover < line.leadTimeDays && 'font-semibold text-state-out'
                                      )}
                                    >
                                      {line.daysOfCover.toFixed(0)}d
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell numeric className="text-muted-foreground">
                                  <Tooltip
                                    label={`Demand-based ${num(line.dynamicReorderPoint)} · manual ${num(line.manualReorderPoint)}`}
                                  >
                                    <span>{num(line.effectiveReorderPoint)}</span>
                                  </Tooltip>
                                </TableCell>
                                <TableCell numeric className="font-semibold">
                                  {num(line.suggestedOrderQuantity)}
                                </TableCell>
                                <TableCell numeric>{money(line.lineValue)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                          <TableFooter>
                            <TableRow>
                              <TableCell colSpan={7} className="text-right text-xs uppercase tracking-eyebrow">
                                {group.supplierName} total
                              </TableCell>
                              <TableCell numeric>{num(group.totalUnits)}</TableCell>
                              <TableCell numeric className="font-semibold">
                                {money(group.totalValue)}
                              </TableCell>
                            </TableRow>
                          </TableFooter>
                        </Table>
                      </TableWrap>
                    </CardContent>
                  </Card>
                );
              })}

              {plan.data.unassigned.length > 0 && (
                <Card>
                  <CardHeader>
                    <div>
                      <CardEyebrow>Blocked</CardEyebrow>
                      <CardTitle className="mt-0.5">No supplier on file</CardTitle>
                    </div>
                    <Badge tone="low">{plan.data.unassigned.length}</Badge>
                  </CardHeader>
                  <CardContent className="pt-1">
                    <p className="mb-3 text-sm text-muted-foreground">
                      These need reordering but no default supplier is set, so no purchase order can be raised.
                      Assign one on each product.
                    </p>
                    <ul className="divide-y divide-border">
                      {plan.data.unassigned.map((line) => (
                        <li
                          key={`${line.productId}-${line.warehouseId}`}
                          className="flex items-center justify-between gap-3 py-2"
                        >
                          <div className="min-w-0">
                            <Link
                              href={`/products/${line.productId}/edit`}
                              className="block truncate text-sm hover:underline"
                            >
                              {line.name}
                            </Link>
                            <span className="ident text-muted-foreground">
                              {line.sku} · {line.warehouseCode}
                            </span>
                          </div>
                          <span className="flex shrink-0 items-center gap-2">
                            <Badge tone={RISK_TONES[line.stockoutRisk]}>{line.stockoutRisk}</Badge>
                            <span className="font-mono text-xs tabular-nums">
                              order {num(line.suggestedOrderQuantity)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
            <TrendingDown className="size-3" aria-hidden />
            Plan generated {new Date(plan.data?.generatedAt ?? Date.now()).toLocaleTimeString()} from{' '}
            {plan.data?.windowDays} days of demand at a {percent((plan.data?.serviceLevel ?? 0.95) * 100, 0)} service
            level. Drafts are never auto-approved.
          </p>
        </div>
      )}
    </>
  );
}
