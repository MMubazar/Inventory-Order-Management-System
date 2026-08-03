'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { money, num } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader, DetailRow } from '@/components/shared/page-header';
import { ProductPicker } from '@/components/shared/product-picker';
import type { Product, PurchaseOrder, Supplier, Warehouse } from '@/lib/types';

interface Line {
  productId: string;
  sku: string;
  name: string;
  quantity: string;
  unitCost: string;
  taxPercent: string;
  discountPercent: string;
}

export default function NewPurchaseOrderPage() {
  const router = useRouter();
  const suppliers = useApi<Supplier[]>('/suppliers?limit=200&isActive=true');
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [shipping, setShipping] = useState('0');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supplier = suppliers.data?.find((item) => item._id === supplierId);

  const addLine = async (suggestion: { id: string; sku: string; name: string }) => {
    if (lines.some((line) => line.productId === suggestion.id)) return;
    // Cost and tax come from the product record so the buyer starts from a known figure.
    const product = await api.data<Product>(`/products/${suggestion.id}`);
    setLines((prev) => [
      ...prev,
      {
        productId: suggestion.id,
        sku: suggestion.sku,
        name: suggestion.name,
        quantity: String(product.reorderQuantity || 10),
        unitCost: String(product.costPrice),
        taxPercent: String(product.taxRatePercent),
        discountPercent: '0',
      },
    ]);
  };

  const lineTotal = (line: Line) => {
    const gross = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0);
    const net = gross - gross * ((Number(line.discountPercent) || 0) / 100);
    return net + net * ((Number(line.taxPercent) || 0) / 100);
  };

  const subtotal = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0), 0);
  const discount = lines.reduce((sum, line) => {
    const gross = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0);
    return sum + gross * ((Number(line.discountPercent) || 0) / 100);
  }, 0);
  const tax = lines.reduce((sum, line) => {
    const gross = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0);
    const net = gross - gross * ((Number(line.discountPercent) || 0) / 100);
    return sum + net * ((Number(line.taxPercent) || 0) / 100);
  }, 0);
  const total = subtotal - discount + tax + (Number(shipping) || 0);

  const submit = async (submitForApproval: boolean) => {
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!supplierId || !warehouseId || !ready.length) return;

    setSaving(true);
    setError(null);
    try {
      const created = await api.post<PurchaseOrder>('/purchase-orders', {
        supplier: supplierId,
        warehouse: warehouseId,
        items: ready.map((line) => ({
          product: line.productId,
          quantityOrdered: Number(line.quantity),
          unitCost: Number(line.unitCost),
          taxPercent: Number(line.taxPercent) || 0,
          discountPercent: Number(line.discountPercent) || 0,
        })),
        expectedDate: expectedDate || undefined,
        shipping: Number(shipping) || 0,
        notes: notes.trim() || undefined,
      });

      if (submitForApproval) {
        await api.post(`/purchase-orders/${created.data._id}/submit`);
        toast.success(`${created.data.poNumber} submitted for approval`);
      } else {
        toast.success(`${created.data.poNumber} saved as a draft`);
      }

      router.push(`/purchase-orders/${created.data._id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create this purchase order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Purchase orders', href: '/purchase-orders' }, { label: 'New' }]}
        eyebrow="Buying"
        title="New purchase order"
        description="Nothing reaches stock until goods are received against this order."
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(true);
        }}
        className="grid gap-4 xl:grid-cols-[1fr_20rem]"
      >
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
                <CardEyebrow>Header</CardEyebrow>
                <CardTitle className="mt-0.5">Who and where</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Field label="Supplier" required>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Buying from…" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.data?.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Deliver to" required>
                <Select value={warehouseId} onValueChange={setWarehouseId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Receiving warehouse" />
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.data?.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field
                label="Expected delivery"
                htmlFor="expectedDate"
                description={
                  supplier ? `${supplier.name} usually takes ${supplier.leadTimeDays} days.` : 'Defaults from supplier lead time.'
                }
              >
                <Input
                  id="expectedDate"
                  type="date"
                  value={expectedDate}
                  onChange={(event) => setExpectedDate(event.target.value)}
                />
              </Field>

              <Field label="Freight" htmlFor="shipping" hint={supplier?.currency ?? 'USD'}>
                <Input
                  id="shipping"
                  type="number"
                  min={0}
                  step="0.01"
                  value={shipping}
                  onChange={(event) => setShipping(event.target.value)}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Lines</CardEyebrow>
                <CardTitle className="mt-0.5">What you are buying</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <ProductPicker
                onSelect={(suggestion) => void addLine(suggestion)}
                excludeIds={lines.map((line) => line.productId)}
                placeholder="Search a product to add a line"
              />

              {lines.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No lines yet. Add at least one product to raise this order.
                </p>
              ) : (
                <div className="overflow-hidden rounded-md border border-border">
                  <TableWrap>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead numeric className="w-24">
                            Qty
                          </TableHead>
                          <TableHead numeric className="w-28">
                            Unit cost
                          </TableHead>
                          <TableHead numeric className="w-20">
                            Disc %
                          </TableHead>
                          <TableHead numeric className="w-20">
                            Tax %
                          </TableHead>
                          <TableHead numeric>Line total</TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line, index) => {
                          const update = (patch: Partial<Line>) => {
                            const next = [...lines];
                            next[index] = { ...next[index], ...patch };
                            setLines(next);
                          };

                          return (
                            <TableRow key={line.productId}>
                              <TableCell>
                                <span className="block max-w-[14rem] truncate text-sm">{line.name}</span>
                                <span className="ident text-muted-foreground">{line.sku}</span>
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={1}
                                  value={line.quantity}
                                  onChange={(event) => update({ quantity: event.target.value })}
                                  className="h-8"
                                  aria-label={`Quantity for ${line.sku}`}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={line.unitCost}
                                  onChange={(event) => update({ unitCost: event.target.value })}
                                  className="h-8"
                                  aria-label={`Unit cost for ${line.sku}`}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={line.discountPercent}
                                  onChange={(event) => update({ discountPercent: event.target.value })}
                                  className="h-8"
                                  aria-label={`Discount for ${line.sku}`}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={line.taxPercent}
                                  onChange={(event) => update({ taxPercent: event.target.value })}
                                  className="h-8"
                                  aria-label={`Tax for ${line.sku}`}
                                />
                              </TableCell>
                              <TableCell numeric>{money(lineTotal(line), supplier?.currency)}</TableCell>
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
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Total</CardEyebrow>
                <CardTitle className="mt-0.5">{money(total, supplier?.currency)}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Subtotal" mono>
                  {money(subtotal, supplier?.currency)}
                </DetailRow>
                <DetailRow label="Discount" mono>
                  −{money(discount, supplier?.currency)}
                </DetailRow>
                <DetailRow label="Tax" mono>
                  {money(tax, supplier?.currency)}
                </DetailRow>
                <DetailRow label="Freight" mono>
                  {money(Number(shipping) || 0, supplier?.currency)}
                </DetailRow>
                <DetailRow label="Units" mono>
                  {num(lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0))}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4">
              <Field label="Notes" description="Visible to whoever approves and receives this order.">
                <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
              </Field>

              <div className="space-y-2">
                <Button
                  type="submit"
                  className="w-full"
                  loading={saving}
                  disabled={!supplierId || !warehouseId || !lines.length}
                >
                  Submit for approval
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={saving || !supplierId || !warehouseId || !lines.length}
                  onClick={() => void submit(false)}
                >
                  Save as draft
                </Button>
                <Button type="button" variant="ghost" className="w-full" onClick={() => router.back()}>
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>
    </>
  );
}
