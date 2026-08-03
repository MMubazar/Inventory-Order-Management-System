'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MapPin, Pencil, Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { humanise, money, num, percent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader, DetailRow } from '@/components/shared/page-header';
import { RecordDialog, type FieldSpec } from '@/components/shared/record-dialog';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/shared/states';
import type { Warehouse } from '@/lib/types';

const TYPES = ['primary', 'secondary', 'transit', 'returns'];

const FIELDS: FieldSpec[] = [
  { name: 'name', label: 'Warehouse name', required: true, span: 2, placeholder: 'North Regional Hub', section: 'Identity' },
  { name: 'code', label: 'Code', mono: true, description: 'Generated if left blank.', section: 'Identity' },
  {
    name: 'type',
    label: 'Type',
    kind: 'select',
    options: TYPES.map((value) => ({ value, label: humanise(value) })),
    section: 'Identity',
  },
  {
    name: 'capacityUnits',
    label: 'Capacity',
    kind: 'number',
    min: 0,
    hint: 'units',
    description: 'Drives the utilisation figure. Leave blank if unmetered.',
    span: 2,
    section: 'Identity',
  },
  { name: 'address.line1', label: 'Address', span: 2, section: 'Location' },
  { name: 'address.city', label: 'City', section: 'Location' },
  { name: 'address.postalCode', label: 'Postcode', section: 'Location' },
  { name: 'address.country', label: 'Country', span: 2, section: 'Location' },
  { name: 'contact.name', label: 'Site contact', section: 'Contact' },
  { name: 'contact.phone', label: 'Phone', kind: 'tel', section: 'Contact' },
  { name: 'contact.email', label: 'Email', kind: 'email', span: 2, section: 'Contact' },
  { name: 'isActive', label: 'Active', kind: 'switch', span: 2, description: 'Inactive sites cannot receive or ship stock.', section: 'Contact' },
];

const TYPE_TONES: Record<string, 'primary' | 'neutral' | 'transit' | 'hold'> = {
  primary: 'primary',
  secondary: 'neutral',
  transit: 'transit',
  returns: 'hold',
};

export default function WarehousesPage() {
  const { can } = useAuth();
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&sort=name');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);

  const deactivate = async (warehouse: Warehouse) => {
    if (!confirm(`Deactivate ${warehouse.name}?`)) return;
    try {
      await api.del(`/warehouses/${warehouse._id}`);
      toast.success(`${warehouse.name} deactivated`);
      warehouses.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not deactivate this warehouse');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Stock"
        title="Warehouses"
        description="Every stock figure in the system belongs to one of these sites."
        actions={
          can('warehouse:write') && (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus aria-hidden />
              Add warehouse
            </Button>
          )
        }
      />

      {warehouses.error ? (
        <ErrorState error={warehouses.error} onRetry={warehouses.refetch} />
      ) : warehouses.loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <CardSkeleton key={index} className="h-56" />
          ))}
        </div>
      ) : !warehouses.data?.length ? (
        <Card>
          <EmptyState
            icon={WarehouseIcon}
            title="No warehouses yet"
            message="Stock has to live somewhere. Create your first site to start receiving goods."
            action={
              can('warehouse:write')
                ? {
                    label: 'Add warehouse',
                    onClick: () => {
                      setEditing(null);
                      setDialogOpen(true);
                    },
                  }
                : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {warehouses.data.map((warehouse) => (
            <WarehouseCard
              key={warehouse._id}
              warehouse={warehouse}
              canWrite={can('warehouse:write')}
              canDelete={can('warehouse:delete')}
              onEdit={() => {
                setEditing(warehouse);
                setDialogOpen(true);
              }}
              onDeactivate={() => deactivate(warehouse)}
            />
          ))}
        </div>
      )}

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Add warehouse"
        fields={FIELDS}
        endpoint="/warehouses"
        record={editing}
        onSaved={warehouses.refetch}
      />
    </>
  );
}

/** Each card fetches its own stats so the grid renders as soon as names arrive. */
function WarehouseCard({
  warehouse,
  canWrite,
  canDelete,
  onEdit,
  onDeactivate,
}: {
  warehouse: Warehouse;
  canWrite: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDeactivate: () => void;
}) {
  const detail = useApi<Warehouse>(`/warehouses/${warehouse._id}`);
  const stats = detail.data?.stats;
  const city = warehouse.address?.city;
  const country = warehouse.address?.country;

  return (
    <Card className={cn(!warehouse.isActive && 'opacity-70')}>
      <CardHeader>
        <div className="min-w-0">
          <CardEyebrow>{warehouse.code}</CardEyebrow>
          <CardTitle className="mt-0.5 truncate">{warehouse.name}</CardTitle>
          {(city || country) && (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3" aria-hidden />
              {[city, country].filter(Boolean).join(', ')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge tone={TYPE_TONES[warehouse.type] ?? 'neutral'}>{humanise(warehouse.type)}</Badge>
          {!warehouse.isActive && <Badge tone="out">Inactive</Badge>}
        </div>
      </CardHeader>

      <CardContent className="pt-1">
        {stats?.utilisationPercent !== null && stats?.utilisationPercent !== undefined && (
          <div className="mb-3">
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="text-muted-foreground">Capacity used</span>
              <span className="font-mono tabular-nums">{percent(stats.utilisationPercent, 0)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  'h-full rounded-full',
                  stats.utilisationPercent > 90
                    ? 'bg-state-out'
                    : stats.utilisationPercent > 75
                      ? 'bg-accent'
                      : 'bg-state-ok'
                )}
                style={{ width: `${Math.min(100, stats.utilisationPercent)}%` }}
              />
            </div>
          </div>
        )}

        <dl className="text-sm">
          <DetailRow label="SKUs stocked" mono>
            {num(stats?.skuCount ?? 0)}
          </DetailRow>
          <DetailRow label="Units on hand" mono>
            {num(stats?.units ?? 0)}
          </DetailRow>
          <DetailRow label="Stock value" mono>
            {money(stats?.costValue ?? 0)}
          </DetailRow>
          <DetailRow label="At reorder point" mono>
            <span className={stats?.lowStockCount ? 'text-state-low' : ''}>{num(stats?.lowStockCount ?? 0)}</span>
          </DetailRow>
          <DetailRow label="Awaiting despatch" mono>
            {num(stats?.ordersAwaitingShipment ?? 0)}
          </DetailRow>
          <DetailRow label="Inbound POs" mono>
            {num(stats?.openPurchaseOrders ?? 0)}
          </DetailRow>
        </dl>

        <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
          <Button asChild variant="secondary" size="sm" className="flex-1">
            <Link href={`/inventory?warehouse=${warehouse._id}`}>View stock</Link>
          </Button>
          {canWrite && (
            <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Edit ${warehouse.name}`}>
              <Pencil aria-hidden />
            </Button>
          )}
          {canDelete && warehouse.isActive && (
            <Button variant="ghost" size="sm" className="text-2xs" onClick={onDeactivate}>
              Deactivate
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
