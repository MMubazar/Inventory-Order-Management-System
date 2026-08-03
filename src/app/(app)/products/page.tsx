'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, PackagePlus, PackageSearch, SlidersHorizontal } from 'lucide-react';
import { useApi, useDebounced } from '@/hooks/use-api';
import { useAuth } from '@/lib/auth-context';
import { money, num } from '@/lib/format';
import { api } from '@/lib/api';
import { qs } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableWrap } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { StockMeter, stockLevel } from '@/components/shared/stock-meter';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/states';
import type { CategoryNode, Product } from '@/lib/types';

const STATUSES = ['active', 'draft', 'discontinued', 'archived'] as const;

function ProductsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useAuth();

  const [search, setSearch] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? 'active');
  const [category, setCategory] = useState(params.get('category') ?? 'all');
  const [lowStock, setLowStock] = useState(params.get('lowStock') === 'true');
  const [sort, setSort] = useState('-createdAt');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const debouncedSearch = useDebounced(search, 300);

  const query = qs({
    q: debouncedSearch || undefined,
    status: status === 'all' ? undefined : status,
    category: category === 'all' ? undefined : category,
    lowStock: lowStock ? 'true' : undefined,
    sort,
    page,
    limit,
  });

  const products = useApi<Product[]>(`/products${query}`, [query]);
  const categories = useApi<CategoryNode[]>('/categories/tree');

  const flatCategories = (nodes: CategoryNode[] = [], depth = 0): Array<{ id: string; label: string }> =>
    nodes.flatMap((node) => [
      { id: node.id, label: `${'— '.repeat(depth)}${node.name}` },
      ...flatCategories(node.children, depth + 1),
    ]);

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Every SKU you buy, hold and sell. Stock figures roll up across all warehouses."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                void api.download(
                  `/reports/low-stock/export`,
                  `reorder-list-${new Date().toISOString().slice(0, 10)}.csv`
                )
              }
            >
              <Download aria-hidden />
              Export reorder list
            </Button>
            {can('product:write') && (
              <Button asChild>
                <Link href="/products/new">
                  <PackagePlus aria-hidden />
                  Add product
                </Link>
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-[13rem] flex-1">
            <PackageSearch
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => resetPage(setSearch)(event.target.value)}
              placeholder="Name, SKU or barcode"
              className="pl-8"
              aria-label="Search products"
            />
          </div>

          <Select value={status} onValueChange={resetPage(setStatus)}>
            <SelectTrigger className="w-[8.5rem]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={category} onValueChange={resetPage(setCategory)}>
            <SelectTrigger className="w-[11rem]">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {flatCategories(categories.data).map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={resetPage(setSort)}>
            <SelectTrigger className="w-[10rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-createdAt">Newest first</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="sku">SKU</SelectItem>
              <SelectItem value="stockSummary.available">Least stock</SelectItem>
              <SelectItem value="-sellingPrice">Highest price</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant={lowStock ? 'accent' : 'secondary'}
            size="default"
            onClick={() => resetPage(setLowStock)(!lowStock)}
            aria-pressed={lowStock}
          >
            <SlidersHorizontal aria-hidden />
            Needs reorder
          </Button>
        </div>

        {products.error ? (
          <ErrorState error={products.error} onRetry={products.refetch} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="w-[12rem]">Stock level</TableHead>
                    <TableHead numeric>Available</TableHead>
                    <TableHead numeric>On hand</TableHead>
                    <TableHead numeric>Cost</TableHead>
                    <TableHead numeric>Price</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.loading ? (
                    <TableSkeleton rows={8} cols={8} />
                  ) : !products.data?.length ? (
                    <TableRow>
                      <TableCell colSpan={8} className="p-0">
                        <EmptyState
                          icon={PackageSearch}
                          title={debouncedSearch ? 'No products match that search' : 'No products yet'}
                          message={
                            debouncedSearch
                              ? 'Try a shorter term, or clear the filters to see the full catalogue.'
                              : 'Add your first product to start tracking stock, costs and prices.'
                          }
                          action={
                            can('product:write') && !debouncedSearch
                              ? { label: 'Add product', href: '/products/new' }
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    products.data.map((product) => {
                      const level = stockLevel(product.stockSummary.available, product.reorderPoint);
                      const categoryName =
                        typeof product.category === 'object' ? product.category.name : '—';

                      return (
                        <TableRow
                          key={product._id}
                          className="cursor-pointer"
                          onClick={() => router.push(`/products/${product._id}`)}
                        >
                          <TableCell>
                            <Link
                              href={`/products/${product._id}`}
                              className="block max-w-[18rem] truncate font-medium hover:underline"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {product.name}
                            </Link>
                            <span className="ident text-muted-foreground">
                              {product.sku}
                              {product.brand ? ` · ${product.brand}` : ''}
                            </span>
                          </TableCell>
                          <TableCell className="max-w-[9rem] truncate text-xs text-muted-foreground">
                            {categoryName}
                          </TableCell>
                          <TableCell>
                            <StockMeter
                              available={product.stockSummary.available}
                              reserved={product.stockSummary.reserved}
                              incoming={product.stockSummary.incoming}
                              reorderPoint={product.reorderPoint}
                              size="sm"
                            />
                          </TableCell>
                          <TableCell numeric>
                            <span
                              className={
                                level === 'out'
                                  ? 'font-semibold text-state-out'
                                  : level === 'low'
                                    ? 'font-semibold text-state-low'
                                    : ''
                              }
                            >
                              {num(product.stockSummary.available)}
                            </span>
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {num(product.stockSummary.onHand)}
                          </TableCell>
                          <TableCell numeric className="text-muted-foreground">
                            {money(product.costPrice, product.currency)}
                          </TableCell>
                          <TableCell numeric>{money(product.sellingPrice, product.currency)}</TableCell>
                          <TableCell>
                            {product.status === 'active' ? (
                              <StatusBadge kind="stock" status={level} />
                            ) : (
                              <StatusBadge kind="salesOrder" status={product.status === 'archived' ? 'cancelled' : 'draft'} />
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableWrap>

            <Pagination meta={products.meta} onPageChange={setPage} onLimitChange={setLimit} label="products" />
          </>
        )}
      </Card>
    </>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={null}>
      <ProductsView />
    </Suspense>
  );
}
