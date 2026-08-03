'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Archive, Barcode, Pencil, QrCode, Sliders } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, dateTime, money, num, relative } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { DetailRow, PageHeader } from '@/components/shared/page-header';
import { StockMeter, stockLevel } from '@/components/shared/stock-meter';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState, ErrorState } from '@/components/shared/states';
import { AdjustStockDialog } from '@/components/shared/adjust-stock-dialog';
import { LabelDialog } from '@/components/shared/label-dialog';
import type { Product, StockMovement } from '@/lib/types';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useAuth();

  const product = useApi<Product>(`/products/${id}`);
  const movements = useApi<StockMovement[]>(`/inventory/movements?product=${id}&limit=25`);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [labelKind, setLabelKind] = useState<'barcode' | 'qrcode' | null>(null);
  const [archiving, setArchiving] = useState(false);

  const data = product.data;

  const archive = async () => {
    if (!confirm(`Archive ${data?.name}? It stays in reports but can no longer be ordered.`)) return;
    setArchiving(true);
    try {
      await api.del(`/products/${id}`);
      toast.success('Product archived');
      router.push('/products');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not archive this product');
    } finally {
      setArchiving(false);
    }
  };

  if (product.error) return <ErrorState error={product.error} onRetry={product.refetch} />;

  if (product.loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 rounded-lg" />
      </div>
    );
  }

  const totalLevel = stockLevel(data.stockSummary.available, data.reorderPoint);
  const categoryName = typeof data.category === 'object' ? data.category.name : '—';
  const supplierName = typeof data.defaultSupplier === 'object' ? data.defaultSupplier?.name : undefined;
  const margin = data.sellingPrice - data.costPrice;
  const marginPercent = data.sellingPrice > 0 ? (margin / data.sellingPrice) * 100 : 0;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Products', href: '/products' }, { label: data.sku }]}
        eyebrow={categoryName}
        title={data.name}
        description={data.description}
        actions={
          <>
            <Button variant="secondary" onClick={() => setLabelKind('barcode')}>
              <Barcode aria-hidden />
              Barcode
            </Button>
            <Button variant="secondary" onClick={() => setLabelKind('qrcode')}>
              <QrCode aria-hidden />
              QR label
            </Button>
            {can('inventory:adjust') && (
              <Button variant="secondary" onClick={() => setAdjustOpen(true)}>
                <Sliders aria-hidden />
                Adjust stock
              </Button>
            )}
            {can('product:write') && (
              <Button asChild>
                <Link href={`/products/${id}/edit`}>
                  <Pencil aria-hidden />
                  Edit
                </Link>
              </Button>
            )}
            {can('product:delete') && data.status !== 'archived' && (
              <Button variant="ghost" onClick={archive} loading={archiving} aria-label="Archive product">
                <Archive aria-hidden />
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {/* Total position across every warehouse, using the signature meter. */}
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Position</CardEyebrow>
                <CardTitle className="mt-0.5">Across all warehouses</CardTitle>
              </div>
              <StatusBadge kind="stock" status={totalLevel} />
            </CardHeader>
            <CardContent className="space-y-4 pt-1">
              <StockMeter
                available={data.stockSummary.available}
                reserved={data.stockSummary.reserved}
                incoming={data.stockSummary.incoming}
                reorderPoint={data.reorderPoint}
                size="lg"
                showLegend
              />

              <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 sm:grid-cols-4">
                {[
                  { label: 'Available', value: num(data.stockSummary.available), tone: 'text-foreground' },
                  { label: 'Reserved', value: num(data.stockSummary.reserved), tone: 'text-state-hold' },
                  { label: 'On hand', value: num(data.stockSummary.onHand), tone: 'text-foreground' },
                  { label: 'Inbound', value: num(data.stockSummary.incoming), tone: 'text-state-transit' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="eyebrow">{stat.label}</dt>
                    <dd className={`mt-0.5 font-mono text-xl tabular-nums ${stat.tone}`}>{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Tabs defaultValue="warehouses">
            <TabsList>
              <TabsTrigger value="warehouses">By warehouse</TabsTrigger>
              {data.trackBatches && <TabsTrigger value="batches">Batches</TabsTrigger>}
              <TabsTrigger value="movements">Movement ledger</TabsTrigger>
              <TabsTrigger value="details">Specification</TabsTrigger>
            </TabsList>

            <TabsContent value="warehouses">
              <Card>
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Warehouse</TableHead>
                        <TableHead>Bin</TableHead>
                        <TableHead className="w-[11rem]">Level</TableHead>
                        <TableHead numeric>Available</TableHead>
                        <TableHead numeric>Reserved</TableHead>
                        <TableHead numeric>On hand</TableHead>
                        <TableHead numeric>Avg cost</TableHead>
                        <TableHead>Last move</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {!data.stock?.length ? (
                        <TableRow>
                          <TableCell colSpan={8} className="p-0">
                            <EmptyState
                              title="Not stocked anywhere yet"
                              message="Receive a purchase order, or transfer stock in from another site."
                              action={
                                can('purchase_order:write')
                                  ? { label: 'Raise a purchase order', href: '/purchase-orders/new' }
                                  : undefined
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        data.stock.map((row) => (
                          <TableRow key={row.warehouse._id}>
                            <TableCell className="font-medium">{row.warehouse.name}</TableCell>
                            <TableCell mono className="text-muted-foreground">
                              {row.binLocation ?? '—'}
                            </TableCell>
                            <TableCell>
                              <StockMeter
                                available={row.available}
                                reserved={row.reserved}
                                incoming={row.incoming}
                                reorderPoint={row.reorderPoint}
                                size="sm"
                              />
                            </TableCell>
                            <TableCell numeric>{num(row.available)}</TableCell>
                            <TableCell numeric className="text-state-hold">
                              {num(row.reserved)}
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {num(row.onHand)}
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {money(row.averageCost, data.currency)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-2xs text-muted-foreground">
                              {row.lastMovementAt ? relative(row.lastMovementAt) : '—'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </Card>
            </TabsContent>

            {data.trackBatches && (
              <TabsContent value="batches">
                <Card>
                  <TableWrap>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Batch</TableHead>
                          <TableHead>Warehouse</TableHead>
                          <TableHead numeric>Quantity</TableHead>
                          <TableHead numeric>Unit cost</TableHead>
                          <TableHead>Received</TableHead>
                          <TableHead>Expires</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {!data.stock?.some((row) => row.batches.length) ? (
                          <TableRow>
                            <TableCell colSpan={6} className="p-0">
                              <EmptyState
                                title="No batches on hand"
                                message="Batches are captured when goods are received against a purchase order."
                              />
                            </TableCell>
                          </TableRow>
                        ) : (
                          data.stock?.flatMap((row) =>
                            row.batches.map((batch) => {
                              const expiring =
                                batch.expiryDate &&
                                new Date(batch.expiryDate).getTime() < Date.now() + 30 * 86_400_000;
                              const expired = batch.expiryDate && new Date(batch.expiryDate) < new Date();

                              return (
                                <TableRow key={`${row.warehouse._id}-${batch.batchNumber}-${batch.receivedAt}`}>
                                  <TableCell mono>{batch.batchNumber}</TableCell>
                                  <TableCell className="text-xs">{row.warehouse.name}</TableCell>
                                  <TableCell numeric>{num(batch.quantity)}</TableCell>
                                  <TableCell numeric className="text-muted-foreground">
                                    {money(batch.costPrice, data.currency)}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                    {dateShort(batch.receivedAt)}
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap text-xs">
                                    {batch.expiryDate ? (
                                      <span className="flex items-center gap-2">
                                        {dateShort(batch.expiryDate)}
                                        {expired ? (
                                          <Badge tone="out">Expired</Badge>
                                        ) : expiring ? (
                                          <Badge tone="low">Expiring</Badge>
                                        ) : null}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          )
                        )}
                      </TableBody>
                    </Table>
                  </TableWrap>
                </Card>
              </TabsContent>
            )}

            <TabsContent value="movements">
              <Card>
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>Event</TableHead>
                        <TableHead>Warehouse</TableHead>
                        <TableHead>Reference</TableHead>
                        <TableHead numeric>On hand Δ</TableHead>
                        <TableHead numeric>Reserved Δ</TableHead>
                        <TableHead numeric>Balance</TableHead>
                        <TableHead>By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {!movements.data?.length ? (
                        <TableRow>
                          <TableCell colSpan={8} className="p-0">
                            <EmptyState
                              title="No movements recorded"
                              message="Every quantity change is logged here — receipts, reservations, shipments and adjustments."
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        movements.data.map((movement) => (
                          <TableRow key={movement._id}>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {dateTime(movement.createdAt)}
                            </TableCell>
                            <TableCell className="text-xs">{movement.type.replace(/_/g, ' ')}</TableCell>
                            <TableCell className="max-w-[10rem] truncate text-xs">
                              {movement.warehouse?.name}
                            </TableCell>
                            <TableCell mono className="text-muted-foreground">
                              {movement.reference?.number ?? movement.reason ?? '—'}
                            </TableCell>
                            <TableCell numeric>
                              <span
                                className={
                                  movement.quantity > 0
                                    ? 'text-state-ok'
                                    : movement.quantity < 0
                                      ? 'text-state-out'
                                      : 'text-muted-foreground'
                                }
                              >
                                {movement.quantity > 0 ? '+' : ''}
                                {num(movement.quantity)}
                              </span>
                            </TableCell>
                            <TableCell numeric className="text-state-hold">
                              {movement.reservedDelta > 0 ? '+' : ''}
                              {num(movement.reservedDelta)}
                            </TableCell>
                            <TableCell numeric className="text-muted-foreground">
                              {num(movement.onHandAfter)}
                            </TableCell>
                            <TableCell className="max-w-[8rem] truncate text-2xs text-muted-foreground">
                              {movement.performedBy?.name ?? 'System'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableWrap>
              </Card>
            </TabsContent>

            <TabsContent value="details">
              <Card>
                <CardContent>
                  <dl className="grid gap-x-8 sm:grid-cols-2">
                    <DetailRow label="SKU" mono>
                      {data.sku}
                    </DetailRow>
                    <DetailRow label="Barcode" mono>
                      {data.barcode}
                    </DetailRow>
                    <DetailRow label="Brand">{data.brand ?? '—'}</DetailRow>
                    <DetailRow label="Category">{categoryName}</DetailRow>
                    <DetailRow label="Default supplier">{supplierName ?? '—'}</DetailRow>
                    <DetailRow label="Unit">{data.unit}</DetailRow>
                    <DetailRow label="Tax rate" mono>
                      {data.taxRatePercent}%
                    </DetailRow>
                    <DetailRow label="Reorder point" mono>
                      {num(data.reorderPoint)}
                    </DetailRow>
                    <DetailRow label="Reorder quantity" mono>
                      {num(data.reorderQuantity)}
                    </DetailRow>
                    <DetailRow label="Batch tracked">{data.trackBatches ? 'Yes' : 'No'}</DetailRow>
                    <DetailRow label="Expiry tracked">{data.trackExpiry ? 'Yes' : 'No'}</DetailRow>
                    <DetailRow label="Created">{dateShort(data.createdAt)}</DetailRow>
                  </dl>

                  {data.attributes.length > 0 && (
                    <div className="mt-4 border-t border-border pt-4">
                      <p className="eyebrow mb-2">Attributes</p>
                      <dl className="grid gap-x-8 sm:grid-cols-2">
                        {data.attributes.map((attribute) => (
                          <DetailRow key={attribute.name} label={attribute.name}>
                            {attribute.value}
                          </DetailRow>
                        ))}
                      </dl>
                    </div>
                  )}

                  {data.tags.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
                      <span className="eyebrow mr-1">Tags</span>
                      {data.tags.map((tag) => (
                        <Badge key={tag}>{tag}</Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Pricing</CardEyebrow>
                <CardTitle className="mt-0.5">{money(data.sellingPrice, data.currency)}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Cost" mono>
                  {money(data.costPrice, data.currency)}
                </DetailRow>
                <DetailRow label="Margin" mono>
                  <span className={margin >= 0 ? 'text-state-ok' : 'text-state-out'}>
                    {money(margin, data.currency)} ({marginPercent.toFixed(1)}%)
                  </span>
                </DetailRow>
                <DetailRow label="Tax" mono>
                  {data.taxRatePercent}%
                </DetailRow>
                <DetailRow label="Inc. tax" mono>
                  {money(data.sellingPrice * (1 + data.taxRatePercent / 100), data.currency)}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Stock value</CardEyebrow>
                <CardTitle className="mt-0.5">
                  {money(data.stockSummary.onHand * data.costPrice, data.currency)}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Units on hand" mono>
                  {num(data.stockSummary.onHand)}
                </DetailRow>
                <DetailRow label="Retail value" mono>
                  {money(data.stockSummary.onHand * data.sellingPrice, data.currency)}
                </DetailRow>
                <DetailRow label="Committed" mono>
                  {money(data.stockSummary.reserved * data.sellingPrice, data.currency)}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>

      <AdjustStockDialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        product={data}
        onDone={() => {
          product.refetch();
          movements.refetch();
        }}
      />

      <LabelDialog
        open={labelKind !== null}
        kind={labelKind ?? 'barcode'}
        productId={id}
        sku={data.sku}
        barcode={data.barcode}
        onOpenChange={(open) => !open && setLabelKind(null)}
      />
    </>
  );
}
