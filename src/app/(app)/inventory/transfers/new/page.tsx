'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { ProductPicker } from '@/components/shared/product-picker';
import type { InventoryRow, Warehouse } from '@/lib/types';

interface Line {
  productId: string;
  sku: string;
  name: string;
  quantity: string;
  availableAtSource: number;
}

export default function NewTransferPage() {
  const router = useRouter();
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addLine = async (suggestion: { id: string; sku: string; name: string }) => {
    if (!from) {
      setError('Choose the source warehouse first — availability depends on it.');
      return;
    }
    if (lines.some((line) => line.productId === suggestion.id)) return;

    const rows = await api.data<InventoryRow[]>(`/inventory?product=${suggestion.id}&warehouse=${from}&limit=1`);
    const availableAtSource = rows[0]?.available ?? 0;

    setLines((prev) => [
      ...prev,
      { productId: suggestion.id, sku: suggestion.sku, name: suggestion.name, quantity: '', availableAtSource },
    ]);
    setError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!from || !to || !ready.length) return;

    setSaving(true);
    setError(null);
    try {
      await api.post('/inventory/transfers', {
        fromWarehouse: from,
        toWarehouse: to,
        lines: ready.map((line) => ({ product: line.productId, quantity: Number(line.quantity) })),
        notes: notes.trim() || undefined,
      });
      toast.success('Stock transferred');
      router.push('/inventory/transfers');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not complete the transfer');
    } finally {
      setSaving(false);
    }
  };

  const overCommitted = lines.some((line) => Number(line.quantity) > line.availableAtSource);
  const sameWarehouse = Boolean(from && to && from === to);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Inventory', href: '/inventory' },
          { label: 'Transfers', href: '/inventory/transfers' },
          { label: 'New' },
        ]}
        eyebrow="Stock"
        title="Transfer stock"
        description="Both sides of the move happen together. If the source is short, nothing changes."
      />

      <form onSubmit={submit} className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-sm text-state-out"
            >
              {error}
            </div>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Route</CardEyebrow>
                <CardTitle className="mt-0.5">From and to</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label="Source warehouse" required className="flex-1">
                  <Select
                    value={from}
                    onValueChange={(value) => {
                      setFrom(value);
                      setLines([]);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Ship stock out of…" />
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

                <ArrowRight className="mb-2 hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden />

                <Field
                  label="Destination warehouse"
                  required
                  className="flex-1"
                  error={sameWarehouse ? 'Pick a different destination.' : undefined}
                >
                  <Select value={to} onValueChange={setTo}>
                    <SelectTrigger>
                      <SelectValue placeholder="Receive stock into…" />
                    </SelectTrigger>
                    <SelectContent>
                      {warehouses.data
                        ?.filter((warehouse) => warehouse._id !== from)
                        .map((warehouse) => (
                          <SelectItem key={warehouse._id} value={warehouse._id}>
                            {warehouse.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Lines</CardEyebrow>
                <CardTitle className="mt-0.5">What is moving</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <ProductPicker
                onSelect={(suggestion) => void addLine(suggestion)}
                excludeIds={lines.map((line) => line.productId)}
                placeholder={from ? 'Scan or search to add a line' : 'Choose a source warehouse first'}
              />

              {lines.length > 0 && (
                <div className="overflow-hidden rounded-md border border-border">
                  <TableWrap>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead numeric>Available at source</TableHead>
                          <TableHead numeric className="w-28">
                            Move
                          </TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line, index) => {
                          const over = Number(line.quantity) > line.availableAtSource;
                          return (
                            <TableRow key={line.productId}>
                              <TableCell>
                                <span className="block max-w-[18rem] truncate text-sm">{line.name}</span>
                                <span className="ident text-muted-foreground">{line.sku}</span>
                              </TableCell>
                              <TableCell numeric className={over ? 'text-state-out' : 'text-muted-foreground'}>
                                {num(line.availableAtSource)}
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={1}
                                  max={line.availableAtSource}
                                  value={line.quantity}
                                  onChange={(event) => {
                                    const next = [...lines];
                                    next[index] = { ...next[index], quantity: event.target.value };
                                    setLines(next);
                                  }}
                                  className="h-8"
                                  aria-label={`Quantity to move for ${line.sku}`}
                                  aria-invalid={over}
                                />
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

              {overCommitted && (
                <p className="text-xs text-state-out">
                  One or more lines exceed what is available at the source warehouse.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Summary</CardEyebrow>
                <CardTitle className="mt-0.5">
                  {num(lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0))} units
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-1">
              <Field label="Notes" description="Why this move is happening — visible on the transfer record.">
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Rebalancing northern stock before the quarter-end push"
                />
              </Field>

              <div className="flex gap-2">
                <Button type="button" variant="secondary" className="flex-1" onClick={() => router.back()}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  loading={saving}
                  disabled={
                    !from || !to || sameWarehouse || overCommitted || !lines.some((line) => Number(line.quantity) > 0)
                  }
                >
                  Transfer
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>
    </>
  );
}
