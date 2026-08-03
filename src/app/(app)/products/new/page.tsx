'use client';

import { PageHeader } from '@/components/shared/page-header';
import { ProductForm } from '@/components/shared/product-form';

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Products', href: '/products' }, { label: 'New' }]}
        eyebrow="Catalogue"
        title="Add a product"
        description="SKU, barcode and QR payload are generated for you unless you supply your own."
      />
      <ProductForm />
    </>
  );
}
