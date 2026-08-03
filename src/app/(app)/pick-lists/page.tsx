'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MapPin, Plus, ShoppingBasket, UserPlus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useRealtimeRefresh } from '@/hooks/use-realtime';
import { useAuth } from '@/lib/auth-context';
import { dateTime, num, relative } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { LiveIndicator } from '@/components/shared/live-indicator';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { AuthUser, Warehouse } from '@/lib/types';

interface PickListRow {
  _id: string;
  pickNumber: string;
  status: string;
  strategy: string;
  orderCount: number;
  lineCount: number;
  unitsRequired: number;
  unitsPicked: number;
  progressPercent: number;
  shortLines: number;
  warehouse?: { _id: string; name: string };
  assignedTo?: { _id: string; name: string };
  createdBy?: { name: string };
  createdAt: string;
  completedAt?: string;
}

const STATUS_TONES: Record<string, 'neutral' | 'hold' | 'transit' | 'ok' | 'out'> = {
  draft: 'neutral',
  assigned: 'hold',
  picking: 'transit',
  picked: 'ok',
  cancelled: 'out',
};

export default function PickListsPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState('open');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [assigning, setAssigning] = useState<PickListRow | null>(null);

  const query = qs({
    ...(status === 'open' ? { openOnly: 'true' } : status === 'all' ? {} : { status }),
    warehouse: warehouseFilter === 'all' ? undefined : warehouseFilter,
    page,
    limit: 20,
  });

  const lists = useApi<PickListRow[]>(`/pick-lists${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  const { state: liveState } = useRealtimeRefresh(() => lists.refetch(), ['pick_list.updated'], 1500);

  return (
    <>
      <PageHeader
        eyebrow="Selling"
        title="Pick lists"
        description="Lines are ordered by bin so a picker walks the aisles once. Fully picked orders advance to packed."
        actions={
          <>
            <LiveIndicator state={liveState} />
            {can('sales_order:fulfil') && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden />
                New wave
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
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
              <SelectItem value="open">Open picks</SelectItem>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="assigned">Assigned</SelectItem>
              <SelectItem value="picking">In progress</SelectItem>
              <SelectItem value="picked">Complete</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
            <SelectTrigger className="w-[13rem]">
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

          <p className="ml-auto text-2xs text-muted-foreground">
            Pickers work these on the{' '}
            <Link href="/m/pick" className="font-medium text-primary hover:underline">
              handheld app
            </Link>
            .
          </p>
        </div>

        {lists.error ? (
          <ErrorState error={lists.error} onRetry={lists.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pick</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-[10rem]">Progress</TableHead>
                    <TableHead numeric>Lines</TableHead>
                    <TableHead numeric>Orders</TableHead>
                    <TableHead>Picker</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lists.loading ? (
                    <TableSkeleton rows={6} cols={9} />
                  ) : !lists.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={9} className="p-0">
                        <EmptyState
                          icon={ShoppingBasket}
                          title={status === 'open' ? 'No open pick lists' : 'Nothing matches this filter'}
                          message="Build a wave from confirmed orders to start picking."
                          action={
                            can('sales_order:fulfil')
                              ? { label: 'New wave', onClick: () => setCreateOpen(true) }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    lists.data.map((list) => (
                      <TableRow key={list._id}>
                        <TableCell mono>
                          <Link href={`/m/pick/${list._id}`} className="hover:underline">
                            {list.pickNumber}
                          </Link>
                          {list.shortLines > 0 && (
                            <Badge tone="out" className="ml-2">
                              {list.shortLines} short
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[11rem] truncate text-xs">{list.warehouse?.name}</TableCell>
                        <TableCell>
                          <Badge tone={STATUS_TONES[list.status] ?? 'neutral'} dot>
                            {list.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-2">
                            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                              <span
                                className={cn(
                                  'block h-full rounded-full',
                                  list.progressPercent >= 100 ? 'bg-state-ok' : 'bg-primary'
                                )}
                                style={{ width: `${list.progressPercent}%` }}
                              />
                            </span>
                            <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                              {num(list.unitsPicked)}/{num(list.unitsRequired)}
                            </span>
                          </span>
                        </TableCell>
                        <TableCell numeric>{list.lineCount}</TableCell>
                        <TableCell numeric>{list.orderCount}</TableCell>
                        <TableCell className="max-w-[9rem] truncate text-xs">
                          {list.assignedTo?.name ?? <span className="text-muted-foreground">Unassigned</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-2xs text-muted-foreground">
                          {list.completedAt ? dateTime(list.completedAt) : relative(list.createdAt)}
                        </TableCell>
                        <TableCell>
                          {can('sales_order:fulfil') && ['draft', 'assigned'].includes(list.status) && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Assign ${list.pickNumber}`}
                              onClick={() => setAssigning(list)}
                            >
                              <UserPlus aria-hidden />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={lists.meta} onPageChange={setPage} label="pick lists" />
          </>
        )}
      </Card>

      <CreateWaveDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        warehouses={warehouses.data ?? []}
        onCreated={lists.refetch}
      />

      <AssignDialog
        list={assigning}
        onOpenChange={(open) => !open && setAssigning(null)}
        onAssigned={lists.refetch}
      />
    </>
  );
}

function CreateWaveDialog({
  open,
  onOpenChange,
  warehouses,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  onCreated: () => void;
}) {
  const [warehouse, setWarehouse] = useState('');
  const [strategy, setStrategy] = useState('wave');
  const [maxOrders, setMaxOrders] = useState('10');
  const [assignTo, setAssignTo] = useState('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickers = useApi<AuthUser[]>(open ? '/users?limit=100' : null);

  const submit = async () => {
    const target = warehouse || warehouses[0]?._id;
    if (!target) return;

    setBusy(true);
    setError(null);
    try {
      const created = await api.post<{ pickNumber: string; lines: unknown[]; salesOrders: unknown[] }>(
        '/pick-lists',
        {
          warehouse: target,
          strategy,
          maxOrders: Number(maxOrders),
          ...(assignTo !== 'none' ? { assignTo } : {}),
        }
      );
      toast.success(`${created.data.pickNumber} created`, {
        description: `${created.data.lines.length} lines across ${created.data.salesOrders.length} order(s), in bin order.`,
      });
      onCreated();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not build a pick list');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Build a pick wave</DialogTitle>
          <DialogDescription>
            Pulls confirmed orders that are not already being picked, oldest first.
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

          <Field label="Warehouse" required>
            <Select value={warehouse || warehouses[0]?._id || ''} onValueChange={setWarehouse}>
              <SelectTrigger>
                <SelectValue placeholder="Which site?" />
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((item) => (
                  <SelectItem key={item._id} value={item._id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label="Strategy"
            description="A wave merges several orders into one walk. Single keeps one order per list for high-value work."
          >
            <Select value={strategy} onValueChange={setStrategy}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="wave">Wave — merge many orders</SelectItem>
                <SelectItem value="batch">Batch — merge a small group</SelectItem>
                <SelectItem value="single">Single — one order only</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          {strategy !== 'single' && (
            <Field label="Maximum orders" hint="1–50">
              <Select value={maxOrders} onValueChange={setMaxOrders}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['5', '10', '15', '25', '50'].map((value) => (
                    <SelectItem key={value} value={value}>
                      Up to {value} orders
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          <Field label="Assign to" description="Leave unassigned and a picker can claim it from the handheld app.">
            <Select value={assignTo} onValueChange={setAssignTo}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {pickers.data
                  ?.filter((user) => ['warehouse_staff', 'manager', 'admin'].includes(user.role))
                  .map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>

          <p className="flex items-start gap-1.5 rounded-md border border-border bg-muted px-3 py-2 text-2xs text-muted-foreground">
            <MapPin className="mt-px size-3 shrink-0" aria-hidden />
            Lines are sorted by bin walking sequence. Products with no bin assigned sort last so they are easy to spot.
          </p>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit}>
            Build pick list
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({
  list,
  onOpenChange,
  onAssigned,
}: {
  list: PickListRow | null;
  onOpenChange: (open: boolean) => void;
  onAssigned: () => void;
}) {
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const users = useApi<AuthUser[]>(list ? '/users?limit=100' : null);

  const submit = async () => {
    if (!list || !userId) return;
    setBusy(true);
    try {
      await api.post(`/pick-lists/${list._id}/assign`, { userId });
      toast.success(`${list.pickNumber} assigned`);
      onAssigned();
      onOpenChange(false);
      setUserId('');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not assign this pick list');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={list !== null} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Assign {list?.pickNumber}</DialogTitle>
          <DialogDescription>They will be notified and see it on the handheld app.</DialogDescription>
        </DialogHeader>

        <DialogBody>
          <Field label="Picker" required>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Who is picking this?" />
              </SelectTrigger>
              <SelectContent>
                {users.data
                  ?.filter((user) => ['warehouse_staff', 'manager', 'admin'].includes(user.role))
                  .map((user) => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!userId} onClick={submit}>
            Assign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
