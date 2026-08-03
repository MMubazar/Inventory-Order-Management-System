'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, Plus, ShoppingBasket } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useRealtimeRefresh } from '@/hooks/use-realtime';
import { useAuth } from '@/lib/auth-context';
import { num, relative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/shared/states';
import type { Warehouse } from '@/lib/types';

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
  createdAt: string;
}

export default function MobilePickListsPage() {
  const { user, can } = useAuth();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [warehouseId, setWarehouseId] = useState('');
  const [creating, setCreating] = useState(false);

  const query = scope === 'mine' ? '/pick-lists?mine=true&openOnly=true' : '/pick-lists?openOnly=true';
  const lists = useApi<PickListRow[]>(query, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  useRealtimeRefresh(() => lists.refetch(), ['pick_list.updated', 'order.created'], 2000);

  const pullWave = async () => {
    const warehouse = warehouseId || warehouses.data?.[0]?._id;
    if (!warehouse) {
      toast.error('No warehouse available');
      return;
    }

    setCreating(true);
    try {
      const created = await api.post<{ _id: string; pickNumber: string; lines: unknown[] }>('/pick-lists', {
        warehouse,
        strategy: 'wave',
        maxOrders: 10,
        assignTo: user?.id,
      });
      toast.success(`${created.data.pickNumber} — ${created.data.lines.length} lines`);
      lists.refetch();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not build a pick list'
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Fulfilment</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Pick lists</h1>
      </header>

      <div className="flex gap-2">
        <Select value={scope} onValueChange={(value) => setScope(value as 'mine' | 'all')}>
          <SelectTrigger className="h-11 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="mine">Assigned to me</SelectItem>
            <SelectItem value="all">Everyone&apos;s open picks</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {can('sales_order:fulfil') && (
        <Card className="space-y-2.5 p-3">
          <p className="eyebrow">Start a new wave</p>
          <Select value={warehouseId || warehouses.data?.[0]?._id || ''} onValueChange={setWarehouseId}>
            <SelectTrigger className="h-11">
              <SelectValue placeholder="Warehouse" />
            </SelectTrigger>
            <SelectContent>
              {warehouses.data?.map((warehouse) => (
                <SelectItem key={warehouse._id} value={warehouse._id}>
                  {warehouse.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button className="h-12 w-full" loading={creating} onClick={pullWave}>
            <Plus aria-hidden />
            Pull up to 10 orders
          </Button>
          <p className="text-2xs text-muted-foreground">
            Lines are ordered by bin so you walk the aisles once.
          </p>
        </Card>
      )}

      {lists.loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : !lists.data?.length ? (
        <Card>
          <EmptyState
            icon={ShoppingBasket}
            title={scope === 'mine' ? 'Nothing assigned to you' : 'No open pick lists'}
            message="Pull a wave above to start picking confirmed orders."
          />
        </Card>
      ) : (
        <ul className="space-y-2">
          {lists.data.map((list) => (
            <li key={list._id}>
              <Link
                href={`/m/pick/${list._id}`}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-card active:bg-muted"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="ident font-semibold">{list.pickNumber}</p>
                    <Badge tone={list.status === 'picking' ? 'transit' : list.status === 'assigned' ? 'hold' : 'neutral'}>
                      {list.status}
                    </Badge>
                    {list.shortLines > 0 && <Badge tone="out">{list.shortLines} short</Badge>}
                  </div>

                  <p className="mt-1 text-2xs text-muted-foreground">
                    {list.lineCount} lines · {list.orderCount} orders · {list.warehouse?.name} ·{' '}
                    {relative(list.createdAt)}
                  </p>

                  <div className="mt-2 flex items-center gap-2">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          list.progressPercent >= 100 ? 'bg-state-ok' : 'bg-primary'
                        )}
                        style={{ width: `${list.progressPercent}%` }}
                      />
                    </span>
                    <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
                      {num(list.unitsPicked)}/{num(list.unitsRequired)}
                    </span>
                  </div>
                </div>

                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
