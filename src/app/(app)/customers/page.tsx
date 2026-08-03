'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Pencil, Plus, Users } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { dateShort, humanise, money, num, percent } from '@/lib/format';
import { cn, qs } from '@/lib/utils';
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
import type { Customer } from '@/lib/types';

const TYPES = ['retail', 'wholesale', 'distributor'];
const TERMS = ['prepaid', 'cod', 'net15', 'net30', 'net45'];

const FIELDS: FieldSpec[] = [
  { name: 'name', label: 'Customer name', required: true, span: 2, section: 'Identity' },
  { name: 'code', label: 'Code', mono: true, description: 'Generated if left blank.', section: 'Identity' },
  {
    name: 'type',
    label: 'Type',
    kind: 'select',
    options: TYPES.map((value) => ({ value, label: humanise(value) })),
    section: 'Identity',
  },
  { name: 'company', label: 'Company', section: 'Identity' },
  { name: 'taxId', label: 'Tax registration', mono: true, section: 'Identity' },
  { name: 'email', label: 'Email', kind: 'email', section: 'Contact' },
  { name: 'phone', label: 'Phone', kind: 'tel', section: 'Contact' },
  { name: 'billingAddress.line1', label: 'Billing address', span: 2, section: 'Addresses' },
  { name: 'billingAddress.city', label: 'City', section: 'Addresses' },
  { name: 'billingAddress.postalCode', label: 'Postcode', section: 'Addresses' },
  { name: 'shippingAddress.line1', label: 'Delivery address', span: 2, section: 'Addresses' },
  { name: 'shippingAddress.city', label: 'City', section: 'Addresses' },
  { name: 'shippingAddress.postalCode', label: 'Postcode', section: 'Addresses' },
  {
    name: 'paymentTerms',
    label: 'Payment terms',
    kind: 'select',
    options: TERMS.map((value) => ({ value, label: humanise(value) })),
    section: 'Trading',
  },
  {
    name: 'creditLimit',
    label: 'Credit limit',
    kind: 'number',
    min: 0,
    step: '0.01',
    description: 'Orders that would push exposure past this are blocked. Zero means prepay only.',
    section: 'Trading',
  },
  {
    name: 'discountPercent',
    label: 'Standard discount',
    kind: 'number',
    min: 0,
    max: 100,
    step: '0.1',
    hint: '%',
    description: 'Applied to new order lines by default.',
    section: 'Trading',
  },
  { name: 'notes', label: 'Notes', kind: 'textarea', span: 2, section: 'Trading' },
  { name: 'isActive', label: 'Active', kind: 'switch', span: 2, section: 'Trading' },
];

const TYPE_TONES: Record<string, 'primary' | 'transit' | 'neutral'> = {
  distributor: 'primary',
  wholesale: 'transit',
  retail: 'neutral',
};

export default function CustomersPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [hasBalance, setHasBalance] = useState(false);
  const [sort, setSort] = useState('-stats.totalSpend');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const debounced = useDebounced(search, 300);
  const query = qs({
    q: debounced || undefined,
    type: type === 'all' ? undefined : type,
    hasBalance: hasBalance ? 'true' : undefined,
    sort,
    page,
    limit: 20,
  });

  const customers = useApi<Customer[]>(`/customers${query}`, [query]);

  return (
    <>
      <PageHeader
        eyebrow="Selling"
        title="Customers"
        description="Trading terms, credit exposure and order history."
        actions={
          can('customer:write') && (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus aria-hidden />
              Add customer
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
            placeholder="Name, code, company or email"
            className="min-w-[13rem] flex-1"
            aria-label="Search customers"
          />

          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-[10rem]">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {humanise(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-stats.totalSpend">Highest spend</SelectItem>
              <SelectItem value="-outstandingBalance">Most owed</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="-createdAt">Newest</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant={hasBalance ? 'accent' : 'secondary'}
            onClick={() => {
              setHasBalance((value) => !value);
              setPage(1);
            }}
            aria-pressed={hasBalance}
          >
            Owes money
          </Button>
        </div>

        {customers.error ? (
          <ErrorState error={customers.error} onRetry={customers.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Terms</TableHead>
                    <TableHead numeric>Orders</TableHead>
                    <TableHead numeric>Lifetime spend</TableHead>
                    <TableHead numeric>Owes</TableHead>
                    <TableHead>Credit used</TableHead>
                    <TableHead>Last order</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.loading ? (
                    <TableSkeleton rows={7} cols={9} />
                  ) : !customers.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={9} className="p-0">
                        <EmptyState
                          icon={Users}
                          title={debounced ? 'No customers match that search' : 'No customers yet'}
                          message={
                            debounced
                              ? 'Try a shorter term or clear the filters.'
                              : 'Add a customer to start taking orders.'
                          }
                          action={
                            can('customer:write') && !debounced
                              ? {
                                  label: 'Add customer',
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
                    customers.data.map((customer) => {
                      const utilisation =
                        customer.creditLimit > 0
                          ? Math.min(100, (customer.outstandingBalance / customer.creditLimit) * 100)
                          : null;

                      return (
                        <TableRow key={customer._id}>
                          <TableCell>
                            <span className="block max-w-[16rem] truncate font-medium">{customer.name}</span>
                            <span className="ident text-muted-foreground">{customer.code}</span>
                            {!customer.isActive && (
                              <Badge tone="neutral" className="ml-2">
                                Inactive
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge tone={TYPE_TONES[customer.type] ?? 'neutral'}>{humanise(customer.type)}</Badge>
                          </TableCell>
                          <TableCell className="text-xs">{humanise(customer.paymentTerms)}</TableCell>
                          <TableCell numeric>{num(customer.stats.totalOrders)}</TableCell>
                          <TableCell numeric>{money(customer.stats.totalSpend)}</TableCell>
                          <TableCell numeric>
                            <span className={customer.outstandingBalance > 0 ? 'font-semibold text-state-low' : 'text-muted-foreground'}>
                              {money(customer.outstandingBalance)}
                            </span>
                          </TableCell>
                          <TableCell>
                            {utilisation === null ? (
                              <span className="text-2xs text-muted-foreground">Prepay</span>
                            ) : (
                              <span className="block w-24">
                                <span className="mb-1 block text-2xs tabular-nums text-muted-foreground">
                                  {percent(utilisation, 0)} of {money(customer.creditLimit)}
                                </span>
                                <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                                  <span
                                    className={cn(
                                      'block h-full rounded-full',
                                      utilisation > 90 ? 'bg-state-out' : utilisation > 70 ? 'bg-accent' : 'bg-state-ok'
                                    )}
                                    style={{ width: `${utilisation}%` }}
                                  />
                                </span>
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {customer.stats.lastOrderAt ? dateShort(customer.stats.lastOrderAt) : '—'}
                          </TableCell>
                          <TableCell>
                            {can('customer:write') && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${customer.name}`}
                                onClick={() => {
                                  setEditing(customer);
                                  setDialogOpen(true);
                                }}
                              >
                                <Pencil aria-hidden />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={customers.meta} onPageChange={setPage} label="customers" />
          </>
        )}
      </Card>

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Add customer"
        description="Credit limit and terms are enforced when an order is confirmed."
        fields={FIELDS}
        endpoint="/customers"
        record={editing}
        onSaved={customers.refetch}
      />
    </>
  );
}
