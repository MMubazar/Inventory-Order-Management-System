'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { money, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { DetailRow, PageHeader } from '@/components/shared/page-header';
import { ProductPicker } from '@/components/shared/product-picker';
import type { Customer, InventoryRow, SalesOrder, Warehouse } from '@/lib/types';

interface Line {
  productId: string;
  sku: string;
  name: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  taxPercent: string;
  available: number;
}

interface Shortfall {
  product: string;
  requested: number;
  available: number;
}

export default function NewSalesOrderPage() {
  const router = useRouter();
  const customers = useApi<Customer[]>('/customers?limit=200&isActive=true&sort=name');
  const warehouses = useApi<Warehouse[]>('/warehouses?limit=100&isActive=true');

  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [shippingCost, setShippingCost] = useState('0');
  const [carrier, setCarrier] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortfalls, setShortfalls] = useState<Shortfall[] | null>(null);

  const customer = customers.data?.find((item) => item._id === customerId);

  // Default to the first active warehouse so the picker can show availability.
  useEffect(() => {
    if (!warehouseId && warehouses.data?.length) setWarehouseId(warehouses.data[0]._id);
  }, [warehouses.data, warehouseId]);

  const addLine = async (suggestion: { id: string; sku: string; name: string; sellingPrice: number }) => {
    if (lines.some((line) => line.productId === suggestion.id)) return;

    let available = 0;
    if (warehouseId) {
      const rows = await api.data<InventoryRow[]>(
        `/inventory?product=${suggestion.id}&warehouse=${warehouseId}&limit=1`
      );
      available = rows[0]?.available ?? 0;
    }

    setLines((prev) => [
      ...prev,
      {
        productId: suggestion.id,
        sku: suggestion.sku,
        name: suggestion.name,
        quantity: '1',
        unitPrice: String(suggestion.sellingPrice),
        discountPercent: String(customer?.discountPercent ?? 0),
        taxPercent: '20',
        available,
      },
    ]);
    setShortfalls(null);
  };

  // Re-check availability whenever the warehouse changes — a line that was fine
  // at one site may not be at another.
  useEffect(() => {
    if (!warehouseId || !lines.length) return;
    let cancelled = false;

    void (async () => {
      const updated = await Promise.all(
        lines.map(async (line) => {
          const rows = await api.data<InventoryRow[]>(
            `/inventory?product=${line.productId}&warehouse=${warehouseId}&limit=1`
          );
          return { ...line, available: rows[0]?.available ?? 0 };
        })
      );
      if (!cancelled) setLines(updated);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  const lineNet = (line: Line) => {
    const gross = (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0);
    return gross - gross * ((Number(line.discountPercent) || 0) / 100);
  };
  const lineTotal = (line: Line) => lineNet(line) * (1 + (Number(line.taxPercent) || 0) / 100);

  const subtotal = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0
  );
  const discount = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0) - lineNet(line),
    0
  );
  const tax = lines.reduce((sum, line) => sum + lineNet(line) * ((Number(line.taxPercent) || 0) / 100), 0);
  const total = subtotal - discount + tax + (Number(shippingCost) || 0);

  const overCommitted = lines.filter((line) => Number(line.quantity) > line.available);
  const creditExceeded =
    customer && customer.paymentTerms !== 'prepaid' && customer.creditLimit > 0
      ? customer.outstandingBalance + total > customer.creditLimit
      : false;

  const submit = async (confirmImmediately: boolean) => {
    const ready = lines.filter((line) => Number(line.quantity) > 0);
    if (!customerId || !warehouseId || !ready.length) return;

    setSaving(true);
    setError(null);
    setShortfalls(null);

    try {
      // Dry run first so shortfalls are reported before anything is written.
      if (confirmImmediately) {
        const check = await api.post<{ ok: boolean; shortfalls: Shortfall[] }>(
          '/sales-orders/check-availability',
          {
            warehouse: warehouseId,
            items: ready.map((line) => ({ product: line.productId, quantity: Number(line.quantity) })),
          }
        );
        if (!check.data.ok) {
          setShortfalls(check.data.shortfalls);
          setError('Some lines cannot be fulfilled from this warehouse. Adjust them, or save as a draft.');
          setSaving(false);
          return;
        }
      }

      const created = await api.post<SalesOrder>('/sales-orders', {
        customer: customerId,
        warehouse: warehouseId,
        items: ready.map((line) => ({
          product: line.productId,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          discountPercent: Number(line.discountPercent) || 0,
          taxPercent: Number(line.taxPercent) || 0,
        })),
        shipping: {
          cost: Number(shippingCost) || 0,
          carrier: carrier.trim() || undefined,
          address: customer?.shippingAddress,
        },
        notes: notes.trim() || undefined,
        confirmImmediately,
      });

      toast.success(
        confirmImmediately
          ? `${created.data.orderNumber} confirmed — stock reserved`
          : `${created.data.orderNumber} saved`
      );
      router.push(`/sales-orders/${created.data._id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (Array.isArray(err.details)) {
          setShortfalls(
            err.details.map((detail) => ({
              product: String(detail.sku ?? detail.product ?? ''),
              requested: Number(detail.requested ?? 0),
              available: Number(detail.available ?? 0),
            }))
          );
        }
      } else {
        setError('Could not create this order.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Sales orders', href: '/sales-orders' }, { label: 'New' }]}
        eyebrow="Selling"
        title="New sales order"
        description="Confirming reserves stock immediately. If any line is short, nothing is reserved at all."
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
              className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2.5 text-sm text-state-out"
            >
              <p className="flex items-start gap-2 font-medium">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {error}
              </p>
              {shortfalls && shortfalls.length > 0 && (
                <ul className="mt-2 space-y-0.5 pl-6 text-xs">
                  {shortfalls.map((shortfall) => (
                    <li key={shortfall.product}>
                      <span className="ident">{shortfall.product}</span> — wanted {num(shortfall.requested)},{' '}
                      {num(shortfall.available)} available
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Header</CardEyebrow>
                <CardTitle className="mt-0.5">Who and where from</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Field label="Customer" required>
                <Select
                  value={customerId}
                  onValueChange={(value) => {
                    setCustomerId(value);
                    const next = customers.data?.find((item) => item._id === value);
                    if (next) {
                      setLines((prev) =>
                        prev.map((line) => ({ ...line, discountPercent: String(next.discountPercent ?? 0) }))
                      );
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selling to…" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.data?.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Ship from" required description="Availability is checked against this warehouse.">
                <Select value={warehouseId} onValueChange={setWarehouseId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Warehouse" />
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

              <Field label="Carrier" htmlFor="carrier">
                <Input
                  id="carrier"
                  value={carrier}
                  onChange={(event) => setCarrier(event.target.value)}
                  placeholder="DPD"
                />
              </Field>

              <Field label="Delivery charge" htmlFor="shippingCost">
                <Input
                  id="shippingCost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={shippingCost}
                  onChange={(event) => setShippingCost(event.target.value)}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Lines</CardEyebrow>
                <CardTitle className="mt-0.5">What they are buying</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <ProductPicker
                onSelect={(suggestion) => void addLine(suggestion)}
                excludeIds={lines.map((line) => line.productId)}
                placeholder="Scan or search to add a line"
              />

              {lines.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No lines yet. Availability is shown next to each product as you add it.
                </p>
              ) : (
                <div className="overflow-hidden rounded-md border border-border">
                  <TableWrap>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead numeric>Available</TableHead>
                          <TableHead numeric className="w-20">
                            Qty
                          </TableHead>
                          <TableHead numeric className="w-28">
                            Price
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
                          const short = Number(line.quantity) > line.available;

                          return (
                            <TableRow key={line.productId} className={cn(short && 'bg-state-out-soft/40')}>
                              <TableCell>
                                <span className="block max-w-[13rem] truncate text-sm">{line.name}</span>
                                <span className="ident text-muted-foreground">{line.sku}</span>
                              </TableCell>
                              <TableCell numeric>
                                <span className={short ? 'font-semibold text-state-out' : 'text-muted-foreground'}>
                                  {num(line.available)}
                                </span>
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={1}
                                  value={line.quantity}
                                  onChange={(event) => update({ quantity: event.target.value })}
                                  className="h-8"
                                  aria-label={`Quantity for ${line.sku}`}
                                  aria-invalid={short}
                                />
                              </TableCell>
                              <TableCell>
                                <Input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={line.unitPrice}
                                  onChange={(event) => update({ unitPrice: event.target.value })}
                                  className="h-8"
                                  aria-label={`Price for ${line.sku}`}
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
                              <TableCell numeric>{money(lineTotal(line))}</TableCell>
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

              {overCommitted.length > 0 && (
                <p className="text-xs text-state-out">
                  {overCommitted.length} line{overCommitted.length === 1 ? '' : 's'} exceed available stock at this
                  warehouse. Reduce the quantity, switch warehouse, or save as a draft and confirm later.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardEyebrow>Total</CardEyebrow>
                <CardTitle className="mt-0.5">{money(total)}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <dl>
                <DetailRow label="Subtotal" mono>
                  {money(subtotal)}
                </DetailRow>
                <DetailRow label="Discount" mono>
                  −{money(discount)}
                </DetailRow>
                <DetailRow label="Tax" mono>
                  {money(tax)}
                </DetailRow>
                <DetailRow label="Delivery" mono>
                  {money(Number(shippingCost) || 0)}
                </DetailRow>
                <DetailRow label="Units" mono>
                  {num(lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0))}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>

          {customer && (
            <Card>
              <CardHeader>
                <div>
                  <CardEyebrow>Credit</CardEyebrow>
                  <CardTitle className="mt-0.5">{customer.name}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <dl>
                  <DetailRow label="Terms">{customer.paymentTerms.replace(/^\w/, (c) => c.toUpperCase())}</DetailRow>
                  <DetailRow label="Credit limit" mono>
                    {customer.creditLimit > 0 ? money(customer.creditLimit) : 'Prepay only'}
                  </DetailRow>
                  <DetailRow label="Already owes" mono>
                    {money(customer.outstandingBalance)}
                  </DetailRow>
                  <DetailRow label="After this order" mono>
                    <span className={creditExceeded ? 'font-semibold text-state-out' : ''}>
                      {money(customer.outstandingBalance + total)}
                    </span>
                  </DetailRow>
                </dl>

                {creditExceeded && (
                  <p className="mt-2 rounded-md border border-state-out/30 bg-state-out-soft px-2 py-1.5 text-2xs text-state-out">
                    This order would push the customer past their credit limit. The API will reject it until the
                    limit is raised or the balance is settled.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="space-y-4">
              <Field label="Notes">
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Delivery instructions, PO reference"
                />
              </Field>

              <div className="space-y-2">
                <Button
                  type="submit"
                  className="w-full"
                  loading={saving}
                  disabled={!customerId || !warehouseId || !lines.length}
                >
                  Confirm and reserve stock
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={saving || !customerId || !warehouseId || !lines.length}
                  onClick={() => void submit(false)}
                >
                  Save without reserving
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
