'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, ClipboardCheck, MapPin, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { ScanField } from '@/components/shared/scan-field';
import { EmptyState } from '@/components/shared/states';
import type { InventoryRow, Warehouse } from '@/lib/types';

interface CycleTask {
  productId: string;
  sku: string;
  name: string;
  warehouse: string;
  binCode?: string;
  abcClass: string;
  onHand: number;
  daysOverdue: number;
}

interface CountLine {
  productId: string;
  sku: string;
  name: string;
  binCode?: string;
  systemQuantity: number;
  counted: string;
}

/**
 * Cycle counting on the floor. The system figure is deliberately hidden until a
 * number is entered — seeing "should be 40" first is how counters end up typing
 * 40 rather than counting.
 */
export default function MobileCountPage() {
  const [warehouseId, setWarehouseId] = useState('');
  const [lines, setLines] = useState<CountLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(false);

  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');
  const warehouse = warehouseId || warehouses.data?.[0]?._id || '';
  const due = useApi<CycleTask[]>(warehouse ? `/bins/cycle-counts${qs({ warehouse, limit: 30 })}` : null, [warehouse]);

  const addByCode = async (code: string) => {
    if (!warehouse) {
      toast.error('Choose a warehouse first');
      return;
    }

    try {
      const scan = await api.post<{ product: { _id: string; sku: string; name: string } }>('/inventory/scan', {
        code,
        warehouse,
      });
      await addProduct(scan.data.product._id, scan.data.product.sku, scan.data.product.name);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not find that product');
    }
  };

  const addProduct = async (productId: string, sku: string, name: string, binCode?: string) => {
    if (lines.some((line) => line.productId === productId)) {
      toast.info(`${sku} is already on this count`);
      return;
    }

    const rows = await api.data<InventoryRow[]>(`/inventory${qs({ product: productId, warehouse, limit: 1 })}`);
    const row = rows[0];

    setLines((previous) => [
      ...previous,
      {
        productId,
        sku,
        name,
        binCode: binCode ?? row?.binLocation,
        systemQuantity: row?.onHand ?? 0,
        counted: '',
      },
    ]);
  };

  const submit = async () => {
    const ready = lines.filter((line) => line.counted !== '');
    if (!ready.length) return;

    setBusy(true);
    try {
      const response = await api.post<{ adjusted: number; matched: number; totalVariance: number }>(
        '/inventory/count',
        {
          warehouse,
          counts: ready.map((line) => ({ product: line.productId, countedQuantity: Number(line.counted) })),
        }
      );

      // A 202 means the service worker queued it while offline.
      const queued = (response.data as unknown as { queued?: boolean }).queued;
      if (queued) {
        toast.info('Count saved on this device', { description: 'It will sync when you are back online.' });
      } else {
        toast.success(
          `${response.data.adjusted} adjustment(s) posted, ${response.data.matched} matched`,
          { description: `Net variance ${response.data.totalVariance > 0 ? '+' : ''}${response.data.totalVariance}` }
        );
      }

      setLines([]);
      setReveal(false);
      due.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not post the count');
    } finally {
      setBusy(false);
    }
  };

  const totalVariance = lines.reduce(
    (sum, line) => sum + (line.counted === '' ? 0 : Number(line.counted) - line.systemQuantity),
    0
  );
  const completed = lines.filter((line) => line.counted !== '').length;

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Stock accuracy</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Count stock</h1>
      </header>

      <Select value={warehouse} onValueChange={setWarehouseId}>
        <SelectTrigger className="h-11">
          <SelectValue placeholder="Warehouse" />
        </SelectTrigger>
        <SelectContent>
          {warehouses.data?.map((item) => (
            <SelectItem key={item._id} value={item._id}>
              {item.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ScanField onScan={addByCode} label="Add by scan" placeholder="Scan a product to count" />

      {lines.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
            <p className="eyebrow">
              {completed}/{lines.length} counted
            </p>
            <button
              type="button"
              onClick={() => setReveal((value) => !value)}
              className="text-2xs font-medium text-primary underline"
            >
              {reveal ? 'Hide system figures' : 'Show system figures'}
            </button>
          </div>

          <ul className="divide-y divide-border">
            {lines.map((line, index) => {
              const variance = line.counted === '' ? null : Number(line.counted) - line.systemQuantity;

              return (
                <li key={line.productId} className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{line.name}</p>
                      <p className="ident mt-0.5 flex items-center gap-1 text-muted-foreground">
                        {line.sku}
                        {line.binCode && (
                          <>
                            <MapPin className="ml-1 size-3" aria-hidden />
                            {line.binCode}
                          </>
                        )}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${line.sku}`}
                      onClick={() => setLines(lines.filter((_, i) => i !== index))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={line.counted}
                      onChange={(event) => {
                        const next = [...lines];
                        next[index] = { ...next[index], counted: event.target.value };
                        setLines(next);
                      }}
                      placeholder="Counted"
                      className="h-12 flex-1 text-center text-lg"
                      aria-label={`Counted quantity for ${line.sku}`}
                    />

                    {(reveal || variance !== null) && (
                      <div className="shrink-0 text-right">
                        {reveal && (
                          <p className="text-2xs text-muted-foreground">
                            system <span className="font-mono">{num(line.systemQuantity)}</span>
                          </p>
                        )}
                        {variance !== null && (
                          <p
                            className={cn(
                              'font-mono text-sm font-semibold tabular-nums',
                              variance === 0 ? 'text-muted-foreground' : variance > 0 ? 'text-state-ok' : 'text-state-out'
                            )}
                          >
                            {variance > 0 ? '+' : ''}
                            {num(variance)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t border-border p-3">
            <p className="text-xs text-muted-foreground">
              Net variance{' '}
              <span
                className={cn(
                  'font-mono tabular-nums',
                  totalVariance === 0 ? '' : totalVariance > 0 ? 'text-state-ok' : 'text-state-out'
                )}
              >
                {totalVariance > 0 ? '+' : ''}
                {num(totalVariance)}
              </span>
            </p>
            <Button className="h-14 w-full text-base" loading={busy} disabled={completed === 0} onClick={submit}>
              <Check aria-hidden />
              Post {completed} count{completed === 1 ? '' : 's'}
            </Button>
          </div>
        </Card>
      )}

      <section aria-labelledby="due">
        <h2 id="due" className="eyebrow mb-2">
          Due a count
        </h2>

        {due.loading ? (
          <Skeleton className="h-32" />
        ) : !due.data?.length ? (
          <Card>
            <EmptyState
              icon={ClipboardCheck}
              title="Nothing due"
              message="Counts are scheduled by ABC class — fast movers monthly, slow movers yearly."
            />
          </Card>
        ) : (
          <Card className="divide-y divide-border">
            {due.data.map((task) => (
              <button
                key={`${task.productId}-${task.sku}`}
                type="button"
                onClick={() => void addProduct(task.productId, task.sku, task.name, task.binCode)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{task.name}</span>
                  <span className="ident block text-muted-foreground">
                    {task.sku}
                    {task.binCode ? ` · ${task.binCode}` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <Badge tone={task.abcClass === 'A' ? 'primary' : task.abcClass === 'B' ? 'transit' : 'neutral'}>
                    {task.abcClass}
                  </Badge>
                  {task.daysOverdue > 0 && <Badge tone="low">{task.daysOverdue}d</Badge>}
                </span>
              </button>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
