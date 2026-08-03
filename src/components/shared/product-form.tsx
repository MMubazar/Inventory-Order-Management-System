'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { money } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardEyebrow, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/misc';
import { Label } from '@/components/ui/label';
import type { CategoryNode, Product, Supplier } from '@/lib/types';

interface FormState {
  name: string;
  sku: string;
  barcode: string;
  description: string;
  brand: string;
  category: string;
  defaultSupplier: string;
  unit: string;
  costPrice: string;
  sellingPrice: string;
  taxRatePercent: string;
  reorderPoint: string;
  reorderQuantity: string;
  trackBatches: boolean;
  trackExpiry: boolean;
  status: 'draft' | 'active' | 'discontinued' | 'archived';
  tags: string;
  attributes: Array<{ name: string; value: string }>;
}

const emptyForm: FormState = {
  name: '',
  sku: '',
  barcode: '',
  description: '',
  brand: '',
  category: '',
  defaultSupplier: '',
  unit: 'pcs',
  costPrice: '',
  sellingPrice: '',
  taxRatePercent: '20',
  reorderPoint: '10',
  reorderQuantity: '50',
  trackBatches: false,
  trackExpiry: false,
  status: 'active',
  tags: '',
  attributes: [],
};

function fromProduct(product: Product): FormState {
  return {
    name: product.name,
    sku: product.sku,
    barcode: product.barcode,
    description: product.description ?? '',
    brand: product.brand ?? '',
    category: typeof product.category === 'object' ? product.category._id : product.category,
    defaultSupplier:
      typeof product.defaultSupplier === 'object' ? (product.defaultSupplier?._id ?? '') : (product.defaultSupplier ?? ''),
    unit: product.unit,
    costPrice: String(product.costPrice),
    sellingPrice: String(product.sellingPrice),
    taxRatePercent: String(product.taxRatePercent),
    reorderPoint: String(product.reorderPoint),
    reorderQuantity: String(product.reorderQuantity),
    trackBatches: product.trackBatches,
    trackExpiry: product.trackExpiry,
    status: product.status,
    tags: product.tags.join(', '),
    attributes: product.attributes ?? [],
  };
}

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const editing = Boolean(product);

  const categories = useApi<CategoryNode[]>('/categories/tree');
  const suppliers = useApi<Supplier[]>('/suppliers?limit=200&isActive=true');

  const [form, setForm] = useState<FormState>(product ? fromProduct(product) : emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allowLoss, setAllowLoss] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const flatten = (nodes: CategoryNode[] = [], depth = 0): Array<{ id: string; label: string }> =>
    nodes.flatMap((node) => [
      { id: node.id, label: `${'— '.repeat(depth)}${node.name}` },
      ...flatten(node.children, depth + 1),
    ]);

  const cost = Number(form.costPrice) || 0;
  const price = Number(form.sellingPrice) || 0;
  const margin = price - cost;
  const marginPercent = price > 0 ? (margin / price) * 100 : 0;
  const sellingBelowCost = price > 0 && cost > 0 && price < cost;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      brand: form.brand.trim() || undefined,
      category: form.category,
      defaultSupplier: form.defaultSupplier || undefined,
      unit: form.unit,
      costPrice: cost,
      sellingPrice: price,
      taxRatePercent: Number(form.taxRatePercent) || 0,
      reorderPoint: Number(form.reorderPoint) || 0,
      reorderQuantity: Number(form.reorderQuantity) || 0,
      trackBatches: form.trackBatches,
      trackExpiry: form.trackExpiry,
      status: form.status,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
      attributes: form.attributes.filter((attribute) => attribute.name && attribute.value),
      ...(sellingBelowCost ? { allowLoss } : {}),
      ...(form.sku.trim() ? { sku: form.sku.trim().toUpperCase() } : {}),
      ...(form.barcode.trim() ? { barcode: form.barcode.trim() } : {}),
    };

    try {
      if (editing) {
        await api.patch(`/products/${product!._id}`, payload);
        toast.success('Product updated');
        router.push(`/products/${product!._id}`);
      } else {
        const created = await api.post<Product>('/products', payload);
        toast.success(`${created.data.sku} created`);
        router.push(`/products/${created.data._id}`);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not save this product.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-sm text-state-out"
          >
            {error}
            {sellingBelowCost && !allowLoss && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-2 h-6 text-state-out underline"
                onClick={() => setAllowLoss(true)}
              >
                Sell below cost anyway
              </Button>
            )}
          </div>
        )}

        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Identity</CardEyebrow>
              <CardTitle className="mt-0.5">What is it?</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
            <Field label="Product name" htmlFor="name" required error={fieldErrors.name} className="sm:col-span-2">
              <Input
                id="name"
                value={form.name}
                onChange={(event) => set('name', event.target.value)}
                placeholder="Wireless mechanical keyboard K80"
                required
                minLength={2}
              />
            </Field>

            <Field
              label="SKU"
              htmlFor="sku"
              error={fieldErrors.sku}
              description={editing ? undefined : 'Generated from the category if left blank.'}
            >
              <Input
                id="sku"
                value={form.sku}
                onChange={(event) => set('sku', event.target.value)}
                placeholder="PERIPH-KEYB-0001"
                mono
              />
            </Field>

            <Field
              label="Barcode"
              htmlFor="barcode"
              error={fieldErrors.barcode}
              description={editing ? undefined : 'An EAN-13 is generated if left blank.'}
            >
              <Input
                id="barcode"
                value={form.barcode}
                onChange={(event) => set('barcode', event.target.value)}
                placeholder="2000000000017"
                mono
              />
            </Field>

            <Field label="Category" required error={fieldErrors.category}>
              <Select value={form.category} onValueChange={(value) => set('category', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {flatten(categories.data).map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Brand" htmlFor="brand" error={fieldErrors.brand}>
              <Input id="brand" value={form.brand} onChange={(event) => set('brand', event.target.value)} />
            </Field>

            <Field label="Description" htmlFor="description" className="sm:col-span-2">
              <Textarea
                id="description"
                value={form.description}
                onChange={(event) => set('description', event.target.value)}
                placeholder="What a buyer needs to know: specification, warranty, what's in the box."
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Money</CardEyebrow>
              <CardTitle className="mt-0.5">Cost and price</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 pt-1 sm:grid-cols-3">
            <Field label="Cost price" htmlFor="costPrice" required error={fieldErrors.costPrice}>
              <Input
                id="costPrice"
                type="number"
                min={0}
                step="0.01"
                value={form.costPrice}
                onChange={(event) => set('costPrice', event.target.value)}
                required
              />
            </Field>

            <Field label="Selling price" htmlFor="sellingPrice" required error={fieldErrors.sellingPrice}>
              <Input
                id="sellingPrice"
                type="number"
                min={0}
                step="0.01"
                value={form.sellingPrice}
                onChange={(event) => set('sellingPrice', event.target.value)}
                required
                aria-invalid={sellingBelowCost}
              />
            </Field>

            <Field label="Tax rate" htmlFor="taxRatePercent" hint="%">
              <Input
                id="taxRatePercent"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={form.taxRatePercent}
                onChange={(event) => set('taxRatePercent', event.target.value)}
              />
            </Field>

            <div className="sm:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
                <span className="text-muted-foreground">Margin per unit</span>
                <span className="font-mono tabular-nums">
                  <span className={margin >= 0 ? 'text-state-ok' : 'text-state-out'}>
                    {money(margin)} ({marginPercent.toFixed(1)}%)
                  </span>
                  <span className="ml-3 text-muted-foreground">
                    inc. tax {money(price * (1 + (Number(form.taxRatePercent) || 0) / 100))}
                  </span>
                </span>
              </div>
              {sellingBelowCost && (
                <label className="mt-2 flex items-center gap-2 text-xs text-state-low">
                  <Switch checked={allowLoss} onCheckedChange={setAllowLoss} />
                  This product sells below cost on purpose
                </label>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Attributes</CardEyebrow>
              <CardTitle className="mt-0.5">Specification rows</CardTitle>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => set('attributes', [...form.attributes, { name: '', value: '' }])}
            >
              <Plus aria-hidden />
              Add row
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 pt-1">
            {form.attributes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Optional. Use these for anything a buyer filters on — colour, capacity, warranty.
              </p>
            ) : (
              form.attributes.map((attribute, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    aria-label={`Attribute ${index + 1} name`}
                    value={attribute.name}
                    onChange={(event) => {
                      const next = [...form.attributes];
                      next[index] = { ...next[index], name: event.target.value };
                      set('attributes', next);
                    }}
                    placeholder="Warranty"
                    className="flex-1"
                  />
                  <Input
                    aria-label={`Attribute ${index + 1} value`}
                    value={attribute.value}
                    onChange={(event) => {
                      const next = [...form.attributes];
                      next[index] = { ...next[index], value: event.target.value };
                      set('attributes', next);
                    }}
                    placeholder="24 months"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove attribute ${index + 1}`}
                    onClick={() => set('attributes', form.attributes.filter((_, i) => i !== index))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="space-y-4">
        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Stock control</CardEyebrow>
              <CardTitle className="mt-0.5">Reordering</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <Field
              label="Reorder point"
              htmlFor="reorderPoint"
              description="The stock meter turns amber at or below this level."
            >
              <Input
                id="reorderPoint"
                type="number"
                min={0}
                value={form.reorderPoint}
                onChange={(event) => set('reorderPoint', event.target.value)}
              />
            </Field>

            <Field label="Reorder quantity" htmlFor="reorderQuantity" description="Suggested on the reorder list.">
              <Input
                id="reorderQuantity"
                type="number"
                min={0}
                value={form.reorderQuantity}
                onChange={(event) => set('reorderQuantity', event.target.value)}
              />
            </Field>

            <Field label="Unit" htmlFor="unit">
              <Select value={form.unit} onValueChange={(value) => set('unit', value)}>
                <SelectTrigger id="unit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['pcs', 'box', 'case', 'kg', 'litre', 'metre', 'pack'].map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="trackBatches">Track batches</Label>
                  <p className="mt-0.5 text-2xs text-muted-foreground">Capture a batch number on receipt.</p>
                </div>
                <Switch
                  id="trackBatches"
                  checked={form.trackBatches}
                  onCheckedChange={(checked) => {
                    set('trackBatches', checked);
                    if (!checked) set('trackExpiry', false);
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="trackExpiry">Track expiry</Label>
                  <p className="mt-0.5 text-2xs text-muted-foreground">
                    Picks the earliest-expiring batch first.
                  </p>
                </div>
                <Switch
                  id="trackExpiry"
                  checked={form.trackExpiry}
                  onCheckedChange={(checked) => {
                    set('trackExpiry', checked);
                    if (checked) set('trackBatches', true);
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardEyebrow>Publishing</CardEyebrow>
              <CardTitle className="mt-0.5">Availability</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <Field label="Status" description="Only active products can be sold.">
              <Select value={form.status} onValueChange={(value) => set('status', value as FormState['status'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="discontinued">Discontinued</SelectItem>
                  {editing && <SelectItem value="archived">Archived</SelectItem>}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Default supplier" description="Pre-selected when raising a purchase order.">
              <Select
                value={form.defaultSupplier || 'none'}
                onValueChange={(value) => set('defaultSupplier', value === 'none' ? '' : value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {suppliers.data?.map((supplier) => (
                    <SelectItem key={supplier._id} value={supplier._id}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Tags" htmlFor="tags" description="Comma separated. Used by search facets.">
              <Input
                id="tags"
                value={form.tags}
                onChange={(event) => set('tags', event.target.value)}
                placeholder="keyboard, wireless"
              />
            </Field>
          </CardContent>
        </Card>

        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            {editing ? 'Save changes' : 'Create product'}
          </Button>
        </div>
      </aside>
    </form>
  );
}
