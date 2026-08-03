'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { ProductPicker } from './product-picker';
import type { Warehouse } from '@/lib/types';

interface CountLine {
  productId: string;
  sku: string;
  name: string;
  systemQuantity: number;
  counted: string;
}

interface CountOutcome {
  counted: number;
  adjusted: number;
  matched: number;
  totalVariance: number;
  outcomes: Array<{ product: string; systemQuantity: number; countedQuantity: number; variance: number; applied: boolean; error?: string }>;
}

/**
 * Physical stock count. Variance is shown live per line so the counter can spot
 * a mistyped figure before submitting; the API posts each variance as its own
 * adjustment so the ledger explains every change.
 */
export function StockCountDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const warehouses = useApi<Warehouse[]>(open ? '/warehouses?limit=100&isActive=true' : null);
  const [warehouseId, setWarehouseId] = useState('');
  const [lines, setLines] = useState<CountLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CountOutcome | null>(null);

  const addLine = async (suggestion: { id: string; sku: string; name: string }) => {
    if (!warehouseId) {
      setError('Choose a warehouse before adding products.');
      return;
    }
    if (lines.some((line) => line.productId === suggestion.id)) return;

    // Pull the system figure for this warehouse so the variance is meaningful.
    const rows = await api.data<Array<{ warehouse: { _id: string }; onHand: number }>>(
      `/inventory?product=${suggestion.id}&warehouse=${warehouseId}&limit=1`
    );
    const systemQuantity = (rows as unknown as Array<{ onHand: number }>)[0]?.onHand ?? 0;

    setLines((prev) => [
      ...prev,
      { productId: suggestion.id, sku: suggestion.sku, name: suggestion.name, systemQuantity, counted: '' },
    ]);
    setError(null);
  };

  const submit = async () => {
    const ready = lines.filter((line) => line.counted !== '');
    if (!warehouseId || !ready.length) return;

    setSaving(true);
    setError(null);
    try {
      const response = await api.post<CountOutcome>('/inventory/count', {
        warehouse: warehouseId,
        counts: ready.map((line) => ({ product: line.productId, countedQuantity: Number(line.counted) })),
      });
      setResult(response.data);
      toast.success(
        `${response.data.adjusted} adjustment${response.data.adjusted === 1 ? '' : 's'} posted, ${response.data.matched} matched`
      );
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit the count');
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    onOpenChange(false);
    setLines([]);
    setResult(null);
    setError(null);
  };

  const totalVariance = lines.reduce(
    (sum, line) => sum + (line.counted === '' ? 0 : Number(line.counted) - line.systemQuantity),
    0
  );

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>Physical stock count</DialogTitle>
          <DialogDescription>
            Enter what you actually counted. Each difference is posted as its own adjustment.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {error && (
            <p
              role="alert"
              className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
            >
              {error}
            </p>
          )}

          {result ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Lines counted', value: num(result.counted) },
                  { label: 'Adjustments posted', value: num(result.adjusted) },
                  { label: 'Net variance', value: `${result.totalVariance > 0 ? '+' : ''}${num(result.totalVariance)}` },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-border bg-muted/50 px-3 py-2">
                    <p className="eyebrow">{stat.label}</p>
                    <p className="mt-0.5 font-mono text-lg tabular-nums">{stat.value}</p>
                  </div>
                ))}
              </div>

              {result.outcomes.some((outcome) => outcome.error) && (
                <ul className="space-y-1 text-xs text-state-out">
                  {result.outcomes
                    .filter((outcome) => outcome.error)
                    .map((outcome) => (
                      <li key={outcome.product}>{outcome.error}</li>
                    ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <Field label="Warehouse" required>
                <Select value={warehouseId} onValueChange={setWarehouseId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Where are you counting?" />
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.data?.map((warehouse) => (
                      <SelectItem key={warehouse._id} value={warehouse._id}>
                        {warehouse.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Add products">
                <ProductPicker
                  onSelect={(suggestion) => void addLine(suggestion)}
                  excludeIds={lines.map((line) => line.productId)}
                  placeholder="Scan or search to add a line"
                />
              </Field>

              {lines.length > 0 && (
                <div className="overflow-hidden rounded-md border border-border">
                  <TableWrap>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead numeric>System</TableHead>
                          <TableHead numeric className="w-28">
                            Counted
                          </TableHead>
                          <TableHead numeric>Variance</TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line, index) => {
                          const variance = line.counted === '' ? null : Number(line.counted) - line.systemQuantity;
                          return (
                            <TableRow key={line.productId}>
                              <TableCell>
                                <span className="block max-w-[18rem] truncate text-sm">{line.name}</span>
                                <span className="ident text-muted-foreground">{line.sku}</span>
                              </TableCell>
                              <TableCell numeric className="text-muted-foreground">
                                {num(line.systemQuantity)}
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={0}
                                  value={line.counted}
                                  onChange={(event) => {
                                    const next = [...lines];
                                    next[index] = { ...next[index], counted: event.target.value };
                                    setLines(next);
                                  }}
                                  className="h-8"
                                  aria-label={`Counted quantity for ${line.sku}`}
                                />
                              </TableCell>
                              <TableCell numeric>
                                {variance === null ? (
                                  <span className="text-muted-foreground">—</span>
                                ) : (
                                  <span
                                    className={
                                      variance === 0
                                        ? 'text-muted-foreground'
                                        : variance > 0
                                          ? 'text-state-ok'
                                          : 'text-state-out'
                                    }
                                  >
                                    {variance > 0 ? '+' : ''}
                                    {num(variance)}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Remove ${line.sku}`}
                                  onClick={() => setLines(lines.filter((_, i) => i !== index))}
                                >
                                  <Trash2 aria-hidden />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableWrap>
                </div>
              )}

              {lines.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Net variance{' '}
                  <span
                    className={`font-mono tabular-nums ${
                      totalVariance === 0 ? '' : totalVariance > 0 ? 'text-state-ok' : 'text-state-out'
                    }`}
                  >
                    {totalVariance > 0 ? '+' : ''}
                    {num(totalVariance)}
                  </span>{' '}
                  units across {lines.filter((line) => line.counted !== '').length} completed line(s).
                </p>
              )}
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            {result ? 'Close' : 'Cancel'}
          </Button>
          {!result && (
            <Button
              onClick={submit}
              loading={saving}
              disabled={!warehouseId || !lines.some((line) => line.counted !== '')}
            >
              Post count
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
