'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeftRight, ArrowRight } from 'lucide-react';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateTime, num } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { StockTransfer, Warehouse } from '@/lib/types';

export default function TransfersPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState('all');
  const [warehouse, setWarehouse] = useState('all');
  const [page, setPage] = useState(1);

  const query = qs({
    status: status === 'all' ? undefined : status,
    warehouse: warehouse === 'all' ? undefined : warehouse,
    page,
    limit: 20,
  });

  const transfers = useApi<StockTransfer[]>(`/inventory/transfers${query}`, [query]);
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100');

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inventory', href: '/inventory' }, { label: 'Transfers' }]}
        eyebrow="Stock"
        title="Stock transfers"
        description="Moving stock between sites decrements the source and increments the destination in one transaction."
        actions={
          can('inventory:transfer') && (
            <Button asChild>
              <Link href="/inventory/transfers/new">
                <ArrowLeftRight aria-hidden />
                New transfer
              </Link>
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-[10rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="in_transit">In transit</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Select value={warehouse} onValueChange={setWarehouse}>
            <SelectTrigger className="w-[13rem]">
              <SelectValue placeholder="Any warehouse" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any warehouse</SelectItem>
              {warehouses.data?.map((item) => (
                <SelectItem key={item._id} value={item._id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {transfers.error ? (
          <ErrorState error={transfers.error} onRetry={transfers.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transfer</TableHead>
                    <TableHead>Route</TableHead>
                    <TableHead numeric>Lines</TableHead>
                    <TableHead numeric>Units</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dispatched</TableHead>
                    <TableHead>By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transfers.loading ? (
                    <TableSkeleton rows={6} cols={7} />
                  ) : !transfers.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={7} className="p-0">
                        <EmptyState
                          icon={ArrowLeftRight}
                          title="No transfers recorded"
                          message="Transfers rebalance stock between warehouses. Create one when a site runs short."
                          action={
                            can('inventory:transfer')
                              ? { label: 'New transfer', href: '/inventory/transfers/new' }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    transfers.data.map((transfer) => (
                      <TableRow key={transfer._id}>
                        <TableCell mono>{transfer.transferNumber}</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1.5 text-xs">
                            <span className="max-w-[9rem] truncate">{transfer.fromWarehouse?.name}</span>
                            <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="max-w-[9rem] truncate">{transfer.toWarehouse?.name}</span>
                          </span>
                        </TableCell>
                        <TableCell numeric>{transfer.lines.length}</TableCell>
                        <TableCell numeric>
                          {num(transfer.lines.reduce((sum, line) => sum + line.quantity, 0))}
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="transfer" status={transfer.status} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {dateTime(transfer.dispatchedAt ?? transfer.createdAt)}
                        </TableCell>
                        <TableCell className="max-w-[9rem] truncate text-xs text-muted-foreground">
                          {transfer.createdBy?.name ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={transfers.meta} onPageChange={setPage} label="transfers" />
          </>
        )}
      </Card>
    </>
  );
}
