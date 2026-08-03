'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Plus, Star, Truck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { humanise, money, num, percent } from '@/lib/format';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { RecordDialog, type FieldSpec } from '@/components/shared/record-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { Supplier } from '@/lib/types';

const PAYMENT_TERMS = ['prepaid', 'cod', 'net15', 'net30', 'net45', 'net60'];

const FIELDS: FieldSpec[] = [
  { name: 'name', label: 'Supplier name', required: true, span: 2, placeholder: 'Kestrel Peripherals BV', section: 'Identity' },
  { name: 'code', label: 'Code', mono: true, description: 'Generated if left blank.', section: 'Identity' },
  { name: 'taxId', label: 'Tax registration', mono: true, section: 'Identity' },
  { name: 'contactPerson', label: 'Contact person', section: 'Contact' },
  { name: 'email', label: 'Email', kind: 'email', section: 'Contact' },
  { name: 'phone', label: 'Phone', kind: 'tel', section: 'Contact' },
  { name: 'website', label: 'Website', kind: 'url', placeholder: 'https://', section: 'Contact' },
  { name: 'address.line1', label: 'Address', span: 2, section: 'Address' },
  { name: 'address.city', label: 'City', section: 'Address' },
  { name: 'address.postalCode', label: 'Postcode', section: 'Address' },
  { name: 'address.country', label: 'Country', span: 2, section: 'Address' },
  {
    name: 'paymentTerms',
    label: 'Payment terms',
    kind: 'select',
    options: PAYMENT_TERMS.map((value) => ({ value, label: humanise(value) })),
    section: 'Trading',
  },
  { name: 'currency', label: 'Currency', mono: true, placeholder: 'USD', section: 'Trading' },
  {
    name: 'leadTimeDays',
    label: 'Lead time',
    kind: 'number',
    min: 0,
    max: 365,
    hint: 'days',
    description: 'Used to predict the delivery date on new purchase orders.',
    section: 'Trading',
  },
  { name: 'rating', label: 'Rating', kind: 'number', min: 0, max: 5, step: '0.1', hint: '0–5', section: 'Trading' },
  { name: 'notes', label: 'Notes', kind: 'textarea', span: 2, section: 'Trading' },
  { name: 'isActive', label: 'Active', kind: 'switch', span: 2, description: 'Inactive suppliers cannot be selected on new purchase orders.', section: 'Trading' },
];

export default function SuppliersPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [terms, setTerms] = useState('all');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    paymentTerms: terms === 'all' ? undefined : terms,
    page,
    limit: 20,
    sort: 'name',
  });

  const suppliers = useApi<Supplier[]>(`/suppliers${query}`, [query]);

  const deactivate = async (supplier: Supplier) => {
    if (!confirm(`Deactivate ${supplier.name}?`)) return;
    try {
      await api.del(`/suppliers/${supplier._id}`);
      toast.success(`${supplier.name} deactivated`);
      suppliers.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not deactivate this supplier');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Suppliers"
        description="Who you buy from, on what terms, and how reliably they deliver."
        actions={
          can('supplier:write') && (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus aria-hidden />
              Add supplier
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Name, code, contact or email"
            className="min-w-[13rem] flex-1"
            aria-label="Search suppliers"
          />
          <Select value={terms} onValueChange={setTerms}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue placeholder="Payment terms" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All terms</SelectItem>
              {PAYMENT_TERMS.map((value) => (
                <SelectItem key={value} value={value}>
                  {humanise(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {suppliers.error ? (
          <ErrorState error={suppliers.error} onRetry={suppliers.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Terms</TableHead>
                    <TableHead numeric>Lead time</TableHead>
                    <TableHead numeric>Orders</TableHead>
                    <TableHead numeric>Spend</TableHead>
                    <TableHead numeric>On time</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.loading ? (
                    <TableSkeleton rows={6} cols={9} />
                  ) : !suppliers.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={9} className="p-0">
                        <EmptyState
                          icon={Truck}
                          title={debounced ? 'No suppliers match that search' : 'No suppliers yet'}
                          message={
                            debounced
                              ? 'Try a shorter term or clear the filter.'
                              : 'Add a supplier before raising your first purchase order.'
                          }
                          action={
                            can('supplier:write') && !debounced
                              ? {
                                  label: 'Add supplier',
                                  onClick: () => {
                                    setEditing(null);
                                    setDialogOpen(true);
                                  },
                                }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    suppliers.data.map((supplier) => {
                      const deliveries = supplier.stats.onTimeDeliveries + supplier.stats.lateDeliveries;
                      const onTimeRate = deliveries ? (supplier.stats.onTimeDeliveries / deliveries) * 100 : null;

                      return (
                        <TableRow key={supplier._id}>
                          <TableCell>
                            <span className="block max-w-[16rem] truncate font-medium">{supplier.name}</span>
                            <span className="ident text-muted-foreground">{supplier.code}</span>
                            {!supplier.isActive && (
                              <Badge tone="neutral" className="ml-2">
                                Inactive
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[12rem] truncate text-xs">
                            {supplier.contactPerson ?? '—'}
                            {supplier.email && (
                              <span className="block truncate text-2xs text-muted-foreground">{supplier.email}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">{humanise(supplier.paymentTerms)}</TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {supplier.leadTimeDays}d
                          </TableCell>
                          <TableCell numeric>{num(supplier.stats.totalOrders)}</TableCell>
                          <TableCell numeric>{money(supplier.stats.totalSpend, supplier.currency)}</TableCell>
                          <TableCell numeric>
                            {onTimeRate === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className={onTimeRate >= 90 ? 'text-state-ok' : onTimeRate >= 70 ? 'text-state-low' : 'text-state-out'}>
                                {percent(onTimeRate, 0)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-1 text-xs tabular-nums">
                              <Star className="size-3 fill-accent text-accent" aria-hidden />
                              {supplier.rating.toFixed(1)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-0.5">
                              {can('supplier:write') && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Edit ${supplier.name}`}
                                  onClick={() => {
                                    setEditing(supplier);
                                    setDialogOpen(true);
                                  }}
                                >
                                  <Pencil aria-hidden />
                                </Button>
                              )}
                              {can('supplier:delete') && supplier.isActive && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-2xs"
                                  onClick={() => deactivate(supplier)}
                                >
                                  Deactivate
                                </Button>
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

            <Pagination meta={suppliers.meta} onPageChange={setPage} label="suppliers" />
          </>
        )}
      </Card>

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Add supplier"
        description="Terms and lead time feed straight into purchase-order defaults."
        fields={FIELDS}
        endpoint="/suppliers"
        record={editing}
        onSaved={suppliers.refetch}
      />
    </>
  );
}
