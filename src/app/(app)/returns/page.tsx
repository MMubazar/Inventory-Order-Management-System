'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, PackageCheck, ThumbsUp, Undo2, XCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, humanise, money, num } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { ReturnDoc } from '@/lib/types';

const STATUSES = ['requested', 'approved', 'received', 'completed', 'rejected'];
const RESOLUTIONS = ['refund', 'replacement', 'store_credit'];

export default function ReturnsPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [resolution, setResolution] = useState('all');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ReturnDoc | null>(null);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    status: status === 'all' ? undefined : status,
    resolution: resolution === 'all' ? undefined : resolution,
    page,
    limit: 20,
  });

  const returns = useApi<ReturnDoc[]>(`/returns${query}`, [query]);

  const act = async (doc: ReturnDoc, action: 'approve' | 'receive' | 'complete', message: string) => {
    setBusy(`${doc._id}:${action}`);
    try {
      await api.post(`/returns/${doc._id}/${action}`, {});
      toast.success(message);
      returns.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'That action did not go through');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Selling"
        title="Returns"
        description="Approve, receive, then resolve. Sellable stock goes back on the shelf; damaged stock is written off."
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="RMA or order number"
            className="min-w-[12rem] flex-1"
            aria-label="Search returns"
          />

          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[10.5rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {humanise(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={resolution} onValueChange={setResolution}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any resolution</SelectItem>
              {RESOLUTIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {humanise(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {returns.error ? (
          <ErrorState error={returns.error} onRetry={returns.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>RMA</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Resolution</TableHead>
                    <TableHead numeric>Units</TableHead>
                    <TableHead numeric>Refund</TableHead>
                    <TableHead>Raised</TableHead>
                    <TableHead className="w-40">Next step</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returns.loading ? (
                    <TableSkeleton rows={7} cols={9} />
                  ) : !returns.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={9} className="p-0">
                        <EmptyState
                          icon={Undo2}
                          title={status === 'all' ? 'No returns raised' : 'Nothing matches this filter'}
                          message={
                            status === 'all'
                              ? 'Returns are raised from a shipped or delivered sales order.'
                              : 'Try a different status.'
                          }
                          action={{ label: 'Find an order', href: '/sales-orders?status=delivered' }}
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    returns.data.map((doc) => {
                      const restockable = doc.lines.filter((line) => line.condition === 'sellable').length;

                      return (
                        <TableRow key={doc._id}>
                          <TableCell mono>{doc.returnNumber}</TableCell>
                          <TableCell className="max-w-[12rem] truncate text-xs">{doc.customer?.name}</TableCell>
                          <TableCell mono className="text-muted-foreground">
                            <Link href={`/sales-orders/${typeof doc.salesOrder === 'object' ? doc.salesOrder._id : doc.salesOrder}`} className="hover:underline">
                              {doc.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <StatusBadge kind="return" status={doc.status} />
                          </TableCell>
                          <TableCell>
                            <Badge tone={doc.resolution === 'replacement' ? 'transit' : 'neutral'}>
                              {humanise(doc.resolution)}
                            </Badge>
                          </TableCell>
                          <TableCell numeric>
                            {num(doc.unitCount ?? doc.lines.reduce((sum, line) => sum + line.quantity, 0))}
                            {restockable > 0 && doc.status === 'received' && (
                              <span className="ml-1 text-2xs text-state-ok">↺{doc.restockedTotal}</span>
                            )}
                          </TableCell>
                          <TableCell numeric>{money(doc.refundTotal, doc.currency)}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {dateShort(doc.createdAt)}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-1">
                              {doc.status === 'requested' && can('return:approve') && (
                                <>
                                  <Button
                                    size="sm"
                                    className="h-7 text-2xs"
                                    loading={busy === `${doc._id}:approve`}
                                    onClick={() => act(doc, 'approve', `${doc.returnNumber} approved`)}
                                  >
                                    <ThumbsUp aria-hidden />
                                    Approve
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Reject ${doc.returnNumber}`}
                                    onClick={() => setRejecting(doc)}
                                  >
                                    <XCircle aria-hidden />
                                  </Button>
                                </>
                              )}
                              {doc.status === 'approved' && can('return:write') && (
                                <Button
                                  size="sm"
                                  className="h-7 text-2xs"
                                  loading={busy === `${doc._id}:receive`}
                                  onClick={() =>
                                    act(doc, 'receive', `Goods booked in for ${doc.returnNumber}`)
                                  }
                                >
                                  <PackageCheck aria-hidden />
                                  Book in
                                </Button>
                              )}
                              {doc.status === 'received' && can('return:approve') && (
                                <Button
                                  size="sm"
                                  className="h-7 text-2xs"
                                  loading={busy === `${doc._id}:complete`}
                                  onClick={() =>
                                    act(doc, 'complete', `${doc.returnNumber} completed (${humanise(doc.resolution)})`)
                                  }
                                >
                                  <CheckCircle2 aria-hidden />
                                  Resolve
                                </Button>
                              )}
                              {['completed', 'rejected'].includes(doc.status) && (
                                <span className="text-2xs text-muted-foreground">
                                  {doc.replacementOrder ? (
                                    <Link
                                      href={`/sales-orders/${doc.replacementOrder._id ?? doc.replacementOrder}`}
                                      className="hover:underline"
                                    >
                                      Replacement raised
                                    </Link>
                                  ) : (
                                    'Closed'
                                  )}
                                </span>
                              )}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={returns.meta} onPageChange={setPage} label="returns" />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={`Reject ${rejecting?.returnNumber ?? ''}?`}
        description="The customer keeps the goods and no refund is issued. The reason is recorded on the return."
        confirmLabel="Reject return"
        destructive
        requireReason
        reasonLabel="Why is this being rejected?"
        onConfirm={async (reason) => {
          if (!rejecting) return;
          await api.post(`/returns/${rejecting._id}/reject`, { reason });
          toast.success(`${rejecting.returnNumber} rejected`);
          setRejecting(null);
          returns.refetch();
        }}
      />
    </>
  );
}
