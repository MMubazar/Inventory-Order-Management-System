'use client';

import { useParams } from 'next/navigation';
import { useApi } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { ProductForm } from '@/components/shared/product-form';
import { ErrorState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/misc';
import type { Product } from '@/lib/types';

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const product = useApi<Product>(`/products/${id}`);

  if (product.error) return <ErrorState error={product.error} onRetry={product.refetch} />;

  if (product.loading || !product.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Products', href: '/products' },
          { label: product.data.sku, href: `/products/${id}` },
          { label: 'Edit' },
        ]}
        eyebrow="Catalogue"
        title={`Edit ${product.data.name}`}
        description="Changes take effect immediately. Stock levels are managed separately from the product record."
      />
      <ProductForm product={product.data} />
    </>
  );
}
