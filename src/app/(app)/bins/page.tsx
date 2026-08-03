'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ClipboardCheck, Layers, MapPinned, Plus, Trash2, Wand2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, humanise, num, percent } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatTile } from '@/components/shared/stat-tile';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { Warehouse } from '@/lib/types';

interface Bin {
  _id: string;
  code: string;
  zone: string;
  aisle: string;
  rack?: string;
  level?: string;
  type: string;
  sequence: number;
  capacityUnits?: number;
  isPickFace: boolean;
  isActive: boolean;
  warehouse?: { name: string; code: string };
  skuCount: number;
  units: number;
  isEmpty: boolean;
  utilisationPercent: number | null;
}

interface CycleTask {
  productId: string;
  sku: string;
  name: string;
  warehouse: string;
  binCode?: string;
  abcClass: string;
  onHand: number;
  lastCountedAt: string | null;
  dueAt: string | null;
  daysOverdue: number;
}

const TYPE_TONES: Record<string, 'primary' | 'neutral' | 'transit' | 'hold' | 'out'> = {
  pick: 'primary',
  bulk: 'neutral',
  staging: 'transit',
  quarantine: 'out',
  returns: 'hold',
};

export default function BinsPage() {
  const { can } = useAuth();
  const [warehouseId, setWarehouseId] = useState('');
  const [zone, setZone] = useState('all');
  const [occupied, setOccupied] = useState('all');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [classifying, setClassifying] = useState(false);

  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');
  const warehouse = warehouseId || warehouses.data?.[0]?._id || '';

  const binQuery = qs({
    warehouse: warehouse || undefined,
    zone: zone === 'all' ? undefined : zone,
    occupied: occupied === 'all' ? undefined : occupied,
    page,
    limit: 50,
  });

  const bins = useApi<Bin[]>(warehouse ? `/bins${binQuery}` : null, [binQuery]);
  const counts = useApi<CycleTask[]>(warehouse ? `/bins/cycle-counts${qs({ warehouse, limit: 200 })}` : null, [
    warehouse,
  ]);

  const zones = [...new Set((bins.data ?? []).map((bin) => bin.zone))].sort();
  const emptyPickFaces = (bins.data ?? []).filter((bin) => bin.isPickFace && bin.isEmpty).length;
  const overdueCounts = (counts.data ?? []).filter((task) => task.daysOverdue > 0).length;

  const classify = async () => {
    setClassifying(true);
    try {
      const result = await api.post<{ classified: number; counts: Record<string, number> }>('/bins/classify-abc', {
        windowDays: 90,
        warehouse: warehouse || undefined,
      });
      toast.success(`${result.data.classified} stock record(s) classified`, {
        description: `A: ${result.data.counts.A} · B: ${result.data.counts.B} · C: ${result.data.counts.C}`,
      });
      counts.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not classify');
    } finally {
      setClassifying(false);
    }
  };

  const remove = async (bin: Bin) => {
    if (!confirm(`Delete bin ${bin.code}?`)) return;
    try {
      await api.del(`/bins/${bin._id}`);
      toast.success(`${bin.code} deleted`);
      bins.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not delete this bin');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Stock"
        title="Bins & cycle counts"
        description="Bin walking sequence drives pick routes and putaway. ABC class drives how often stock gets counted."
        actions={
          <>
            {can('inventory:count') && (
              <Button variant="secondary" loading={classifying} onClick={classify}>
                <Layers aria-hidden />
                Reclassify ABC
              </Button>
            )}
            {can('warehouse:write') && (
              <>
                <Button variant="secondary" onClick={() => setBulkOpen(true)}>
                  <Wand2 aria-hidden />
                  Generate a rack
                </Button>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden />
                  Add bin
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Warehouse</span>
          <Select value={warehouse} onValueChange={setWarehouseId}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Choose a site" />
            </SelectTrigger>
            <SelectContent>
              {warehouses.data?.map((item) => (
                <SelectItem key={item._id} value={item._id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile index={0} eyebrow="Bins" value={num(bins.meta?.total ?? 0)} />
        <StatTile index={1} eyebrow="Empty pick faces" value={num(emptyPickFaces)} sublabel="available for putaway" />
        <StatTile index={2} eyebrow="Counts due" value={num(counts.data?.length ?? 0)} />
        <StatTile index={3} eyebrow="Overdue counts" value={num(overdueCounts)} invertTrend />
      </section>

      <Tabs defaultValue="bins">
        <TabsList>
          <TabsTrigger value="bins">Bin locations</TabsTrigger>
          <TabsTrigger value="counts">Cycle counts</TabsTrigger>
        </TabsList>

        <TabsContent value="bins">
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
              <Select value={zone} onValueChange={setZone}>
                <SelectTrigger className="w-[9rem]">
                  <SelectValue placeholder="Zone" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All zones</SelectItem>
                  {zones.map((value) => (
                    <SelectItem key={value} value={value}>
                      Zone {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={occupied} onValueChange={setOccupied}>
                <SelectTrigger className="w-[11rem]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Occupied and empty</SelectItem>
                  <SelectItem value="true">Occupied only</SelectItem>
                  <SelectItem value="false">Empty only</SelectItem>
                </SelectContent>
              </Select>

              <p className="ml-auto text-2xs text-muted-foreground">
                Sequence is derived from zone/aisle/rack/level, so pick routes stay sensible.
              </p>
            </div>

            {bins.error ? (
              <ErrorState error={bins.error} onRetry={bins.refetch} />
            ) : (
              <>
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Bin</TableHead>
                        <TableHead>Zone / aisle</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead numeric>Sequence</TableHead>
                        <TableHead numeric>SKUs</TableHead>
                        <TableHead numeric>Units</TableHead>
                        <TableHead>Fill</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bins.loading ? (
                        <TableSkeleton rows={8} cols={8} />
                      ) : !bins.data?.length ? (
                        <TableRow>
                          <TableCell colSpan={8} className="p-0">
                            <EmptyState
                              icon={MapPinned}
                              title="No bins at this site"
                              message="Bins turn a warehouse into a route. Generate a rack to create a whole block at once."
                              action={
                                can('warehouse:write')
                                  ? { label: 'Generate a rack', onClick: () => setBulkOpen(true) }
                                  : undefined
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        bins.data.map((bin) => (
                          <TableRow key={bin._id} className={cn(!bin.isActive && 'opacity-60')}>
                            <TableCell mono className="font-semibold">
                              {bin.code}
                              {!bin.isActive && (
                                <Badge tone="neutral" className="ml-2">
                                  Inactive
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {bin.zone} / {bin.aisle}
                              {bin.rack ? ` / ${bin.rack}` : ''}
                              {bin.level ? ` / ${bin.level}` : ''}
                            </TableCell>
                            <TableCell>
                              <Badge tone={TYPE_TONES[bin.type] ?? 'neutral'}>{humanise(bin.type)}</Badge>
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {num(bin.sequence)}
                            </TableCell>
                            <TableCell numeric>{num(bin.skuCount)}</TableCell>
                            <TableCell numeric>{num(bin.units)}</TableCell>
                            <TableCell>
                              {bin.utilisationPercent === null ? (
                                <span className="text-2xs text-muted-foreground">
                                  {bin.isEmpty ? 'Empty' : 'Unmetered'}
                                </span>
                              ) : (
                                <span className="flex items-center gap-2">
                                  <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                                    <span
                                      className={cn(
                                        'block h-full rounded-full',
                                        bin.utilisationPercent > 90
                                          ? 'bg-state-out'
                                          : bin.utilisationPercent > 75
                                            ? 'bg-accent'
                                            : 'bg-state-ok'
                                      )}
                                      style={{ width: `${Math.min(100, bin.utilisationPercent)}%` }}
                                    />
                                  </span>
                                  <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                                    {percent(bin.utilisationPercent, 0)}
                                  </span>
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {can('warehouse:delete') && bin.isEmpty && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Delete ${bin.code}`}
                                  onClick={() => remove(bin)}
                                >
                                  <Trash2 aria-hidden />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>

                <Pagination meta={bins.meta} onPageChange={setPage} label="bins" />
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="counts">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Cycle counting</CardEyebrow>
                <CardTitle className="mt-0.5">Due now — class A first, then in walking order</CardTitle>
              </div>
              <p className="text-2xs text-muted-foreground">A monthly · B quarterly · C yearly</p>
            </CardHeader>
            <CardContent className="px-0 pb-0 pt-1">
              <TableWrap>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Bin</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead numeric>On hand</TableHead>
                      <TableHead>Last counted</TableHead>
                      <TableHead>Due</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {counts.loading ? (
                      <TableSkeleton rows={6} cols={6} />
                    ) : !counts.data?.length ? (
                      <TableRow>
                        <TableCell colSpan={6} className="p-0">
                          <EmptyState
                            icon={ClipboardCheck}
                            title="Nothing due a count"
                            message="Run Reclassify ABC to schedule counts by movement value."
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      counts.data.map((task) => (
                        <TableRow key={`${task.productId}-${task.sku}`}>
                          <TableCell>
                            <span className="block max-w-[18rem] truncate text-sm">{task.name}</span>
                            <span className="ident text-muted-foreground">{task.sku}</span>
                          </TableCell>
                          <TableCell mono className="text-muted-foreground">
                            {task.binCode ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              tone={
                                task.abcClass === 'A' ? 'primary' : task.abcClass === 'B' ? 'transit' : 'neutral'
                              }
                            >
                              {task.abcClass}
                            </Badge>
                          </TableCell>
                          <TableCell numeric>{num(task.onHand)}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {task.lastCountedAt ? dateShort(task.lastCountedAt) : 'Never'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {task.daysOverdue > 0 ? (
                              <Badge tone="low">{task.daysOverdue}d overdue</Badge>
                            ) : (
                              <span className="text-muted-foreground">{dateShort(task.dueAt)}</span>
                            )}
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
      </Tabs>

      <CreateBinDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        warehouse={warehouse}
        onCreated={bins.refetch}
      />
      <BulkBinDialog open={bulkOpen} onOpenChange={setBulkOpen} warehouse={warehouse} onCreated={bins.refetch} />
    </>
  );
}

function CreateBinDialog({
  open,
  onOpenChange,
  warehouse,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse: string;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({ zone: '', aisle: '', rack: '', level: '', type: 'pick', capacityUnits: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const code = [form.zone, form.aisle, form.rack, form.level].filter(Boolean).join('-').toUpperCase();

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post('/bins', {
        warehouse,
        code,
        zone: form.zone,
        aisle: form.aisle,
        rack: form.rack || undefined,
        level: form.level || undefined,
        type: form.type,
        capacityUnits: form.capacityUnits ? Number(form.capacityUnits) : undefined,
        isPickFace: form.type === 'pick',
      });
      toast.success(`${code} created`);
      onCreated();
      onOpenChange(false);
      setForm({ zone: '', aisle: '', rack: '', level: '', type: 'pick', capacityUnits: '' });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create this bin');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a bin location</DialogTitle>
          <DialogDescription>
            The code is built from the physical address, and the walking sequence follows from it.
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

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['zone', 'Zone', 'A'],
                ['aisle', 'Aisle', '14'],
                ['rack', 'Rack', '3'],
                ['level', 'Level', '2'],
              ] as const
            ).map(([key, label, placeholder]) => (
              <Field key={key} label={label} required={key === 'zone' || key === 'aisle'}>
                <Input
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  placeholder={placeholder}
                  mono
                />
              </Field>
            ))}
          </div>

          {code && (
            <p className="rounded-md border border-border bg-muted px-3 py-2 text-xs">
              Code will be <span className="font-mono font-semibold">{code}</span>
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <Select value={form.type} onValueChange={(value) => setForm({ ...form, type: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['pick', 'bulk', 'staging', 'quarantine', 'returns'].map((type) => (
                    <SelectItem key={type} value={type}>
                      {humanise(type)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Capacity" hint="units" description="Leave blank if unmetered.">
              <Input
                type="number"
                min={0}
                value={form.capacityUnits}
                onChange={(event) => setForm({ ...form, capacityUnits: event.target.value })}
              />
            </Field>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!form.zone || !form.aisle} onClick={submit}>
            Create bin
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BulkBinDialog({
  open,
  onOpenChange,
  warehouse,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse: string;
  onCreated: () => void;
}) {
  const [zone, setZone] = useState('A');
  const [aisleFrom, setAisleFrom] = useState('1');
  const [aisleTo, setAisleTo] = useState('10');
  const [racks, setRacks] = useState('4');
  const [levels, setLevels] = useState('3');
  const [type, setType] = useState('pick');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aisles = (() => {
    const from = Number(aisleFrom);
    const to = Number(aisleTo);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return [];
    return Array.from({ length: Math.min(40, to - from + 1) }, (_, index) => String(from + index).padStart(2, '0'));
  })();

  const total = aisles.length * (Number(racks) || 0) * (Number(levels) || 0);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ requested: number; created: number; skippedExisting: number }>('/bins/bulk', {
        warehouse,
        zone,
        aisles,
        racks: Number(racks),
        levels: Number(levels),
        type,
      });
      toast.success(`${result.data.created} bin(s) created`, {
        description: result.data.skippedExisting
          ? `${result.data.skippedExisting} already existed and were left alone.`
          : undefined,
      });
      onCreated();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate the rack');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate a rack</DialogTitle>
          <DialogDescription>
            Racking is regular, so describe the block once rather than typing every bin.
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

          <div className="grid grid-cols-3 gap-3">
            <Field label="Zone" required>
              <Input value={zone} onChange={(event) => setZone(event.target.value)} mono />
            </Field>
            <Field label="Aisle from" required>
              <Input type="number" min={1} value={aisleFrom} onChange={(event) => setAisleFrom(event.target.value)} />
            </Field>
            <Field label="Aisle to" required>
              <Input type="number" min={1} value={aisleTo} onChange={(event) => setAisleTo(event.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Racks per aisle" required>
              <Input type="number" min={1} max={40} value={racks} onChange={(event) => setRacks(event.target.value)} />
            </Field>
            <Field label="Levels per rack" required>
              <Input type="number" min={1} max={20} value={levels} onChange={(event) => setLevels(event.target.value)} />
            </Field>
            <Field label="Type">
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['pick', 'bulk', 'staging'].map((value) => (
                    <SelectItem key={value} value={value}>
                      {humanise(value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <p
            className={cn(
              'rounded-md border px-3 py-2 text-xs',
              total > 2000
                ? 'border-state-out/30 bg-state-out-soft text-state-out'
                : 'border-border bg-muted text-muted-foreground'
            )}
          >
            {total > 2000 ? (
              <>That range would create {num(total)} bins. Keep a single request under 2000.</>
            ) : (
              <>
                Will create <span className="font-mono font-semibold text-foreground">{num(total)}</span> bins, from{' '}
                <span className="font-mono">
                  {zone}-{aisles[0]}-1-1
                </span>{' '}
                to{' '}
                <span className="font-mono">
                  {zone}-{aisles[aisles.length - 1]}-{racks}-{levels}
                </span>
                .
              </>
            )}
          </p>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} disabled={total === 0 || total > 2000} onClick={submit}>
            Generate {num(total)} bins
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
