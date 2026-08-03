'use client';

import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  ClipboardCheck,
  PackageCheck,
  ScanLine,
  ShoppingBasket,
  TriangleAlert,
} from 'lucide-react';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/misc';
import type { LowStockRow } from '@/lib/types';

interface PickListRow {
  _id: string;
  pickNumber: string;
  status: string;
  orderCount: number;
  lineCount: number;
  unitsRequired: number;
  unitsPicked: number;
  progressPercent: number;
  warehouse?: { name: string };
}

interface CycleTask {
  sku: string;
  binCode?: string;
  daysOverdue: number;
}

/** Task-first home: what needs doing right now, in one thumb-length screen. */
export default function MobileHome() {
  const { can, user } = useAuth();

  const myPicks = useApi<PickListRow[]>(can('sales_order:fulfil') ? '/pick-lists?mine=true&openOnly=true' : null);
  const lowStock = useApi<LowStockRow[]>(can('inventory:read') ? '/inventory/low-stock' : null);
  const counts = useApi<CycleTask[]>(can('inventory:count') ? '/bins/cycle-counts?limit=50' : null);

  const actions = [
    { href: '/m/scan', label: 'Scan a product', hint: 'Check stock in seconds', icon: ScanLine, permission: 'inventory:read' },
    {
      href: '/m/pick',
      label: 'Pick orders',
      hint: myPicks.data?.length ? `${myPicks.data.length} assigned to you` : 'Nothing assigned',
      icon: ShoppingBasket,
      permission: 'sales_order:fulfil',
    },
    { href: '/m/receive', label: 'Receive goods', hint: 'Book in a purchase order', icon: PackageCheck, permission: 'purchase_order:receive' },
    {
      href: '/m/count',
      label: 'Count stock',
      hint: counts.data?.length ? `${counts.data.length} due` : 'Nothing due',
      icon: ClipboardCheck,
      permission: 'inventory:count',
    },
    { href: '/m/transfer', label: 'Move stock', hint: 'Between warehouses', icon: ArrowLeftRight, permission: 'inventory:transfer' },
  ].filter((action) => can(action.permission));

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow">
          {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
          Morning, {user?.name.split(' ')[0]}
        </h1>
      </header>

      {/* Work in progress reads before anything else. */}
      {can('sales_order:fulfil') && (
        <section aria-labelledby="my-picks">
          <h2 id="my-picks" className="eyebrow mb-2">
            Your picks
          </h2>

          {myPicks.loading ? (
            <Skeleton className="h-20" />
          ) : !myPicks.data?.length ? (
            <Card className="px-4 py-5 text-center">
              <p className="text-sm text-muted-foreground">
                Nothing assigned to you. Pull a wave from the Pick tab when you are ready.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2">
              {myPicks.data.map((pick) => (
                <li key={pick._id}>
                  <Link
                    href={`/m/pick/${pick._id}`}
                    className="block rounded-lg border border-border bg-card p-3 shadow-card active:bg-muted"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="ident font-semibold">{pick.pickNumber}</p>
                        <p className="mt-0.5 text-2xs text-muted-foreground">
                          {pick.lineCount} lines · {pick.orderCount} orders · {pick.warehouse?.name}
                        </p>
                      </div>
                      <Badge tone={pick.status === 'picking' ? 'transit' : 'hold'}>{pick.status}</Badge>
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            'block h-full rounded-full',
                            pick.progressPercent >= 100 ? 'bg-state-ok' : 'bg-primary'
                          )}
                          style={{ width: `${pick.progressPercent}%` }}
                        />
                      </span>
                      <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
                        {num(pick.unitsPicked)}/{num(pick.unitsRequired)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="tasks">
        <h2 id="tasks" className="eyebrow mb-2">
          Tasks
        </h2>
        <ul className="grid gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <li key={action.href}>
                <Link
                  href={action.href}
                  className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-card px-4 shadow-card active:bg-muted"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
                    <Icon className="size-5 text-primary" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium">{action.label}</span>
                    <span className="block truncate text-2xs text-muted-foreground">{action.hint}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {can('inventory:read') && (lowStock.data?.length ?? 0) > 0 && (
        <section aria-labelledby="low-stock">
          <h2 id="low-stock" className="eyebrow mb-2 flex items-center gap-1.5">
            <TriangleAlert className="size-3 text-state-low" aria-hidden />
            Needs reordering
          </h2>
          <Card className="divide-y divide-border">
            {lowStock.data!.slice(0, 6).map((row) => (
              <div key={`${row.productId}-${row.warehouseId}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm">{row.name}</p>
                  <p className="ident text-muted-foreground">{row.sku}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 font-mono text-sm tabular-nums',
                    row.available <= 0 ? 'font-semibold text-state-out' : 'text-state-low'
                  )}
                >
                  {num(row.available)}
                </span>
              </div>
            ))}
            {lowStock.data!.length > 6 && (
              <p className="px-4 py-2 text-2xs text-muted-foreground">
                +{lowStock.data!.length - 6} more on the desktop dashboard
              </p>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
