import { listCategories, MAX_PHOTOS } from "@fashionos/core";
import { BackIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { NewProductForm } from "@/components/new-product-form";
import { requireShopPage } from "@/lib/shop";

export default async function NewProduct({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const categories = await listCategories(store.id);
  return (
    <>
      <Link href={`/${store.slug}/products`} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Products
      </Link>
      <PageHeader title="Add product" description="Name, photos, sizes and price, all on this page." />
      <NewProductForm storeSlug={store.slug} categories={categories.map(({ id, name }) => ({ id, name }))} maxPhotos={MAX_PHOTOS} />
    </>
  );
}
