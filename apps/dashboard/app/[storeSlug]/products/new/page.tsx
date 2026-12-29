import { getLimits, listCategories } from "@fashionos/core";
import { BackIcon, Card, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { createProductAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { ProductFields } from "@/components/product-fields";
import { VariantBuilder } from "@/components/variant-builder";
import { requireShopPage } from "@/lib/shop";

export default async function NewProduct({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const categories = await listCategories(store.id);
  return (
    <>
      <Link href={`/${store.slug}/products`} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Products
      </Link>
      <PageHeader title="Add product" description="Price and stock belong to each size and colour." />
      <ActionForm action={createProductAction.bind(null, store.slug)} submit="Add product" className="space-y-4">
        <ProductFields categories={categories}>
          <Card title="Sizes, colours and price" description={`Up to ${getLimits(store).variantsPerProduct} per product on your plan. Skip sizes and colours if the item has none.`}>
            <VariantBuilder />
          </Card>
        </ProductFields>
      </ActionForm>
    </>
  );
}
