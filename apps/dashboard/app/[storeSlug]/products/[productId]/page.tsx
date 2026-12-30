import { getProduct, listCategories, MAX_PHOTOS, mediaUrl } from "@fashionos/core";
import { BackIcon, Card, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addVariantsAction, deleteVariantAction, saveVariantAction, updateProductAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { PhotoManager } from "@/components/photos";
import { ProductFields, VariantFields } from "@/components/product-fields";
import { VariantBuilder } from "@/components/variant-builder";
import { requireShopPage } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string; productId: string }>; searchParams: Promise<{ created?: string }> };

export default async function EditProduct({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { productId } = await params;
  const [product, categories] = await Promise.all([getProduct(store.id, productId), listCategories(store.id)]);
  if (!product) notFound();
  const { created } = await searchParams;
  const colours = [...new Set(product.variants.map((v) => v.colour).filter(Boolean))];

  return (
    <>
      <Link href={`/${store.slug}/products`} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Products
      </Link>
      <PageHeader title={product.title} description="Product pages update at once; shop listings within half a minute." />
      {created && product.images.length === 0 && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">Product saved. Now add its photos.</p>
      )}
      <Card title="Photos" description={`Up to ${MAX_PHOTOS}. The first one is shown in your shop's listings.`}>
        <PhotoManager storeSlug={store.slug} productId={product.id} colours={colours} max={MAX_PHOTOS}
          photos={product.images.map((i) => ({ id: i.id, url: mediaUrl(i.key, true), colour: i.colour }))} />
      </Card>
      <ActionForm action={updateProductAction.bind(null, store.slug, product.id)} submit="Save product" className="space-y-4">
        <ProductFields categories={categories} product={product} />
      </ActionForm>
      <Card title="Sizes and colours" description="Each has its own price, stock and item code." flush>
        <ul className="divide-y divide-stone-200">
          {product.variants.map((v) => (
            <li key={`${v.id}:${v.stock}`} className="p-5">
              <h3 className="mb-3 text-sm font-semibold">{[v.colour, v.size].filter(Boolean).join(", ") || "Standard"}</h3>
              <ActionForm action={saveVariantAction.bind(null, store.slug, product.id, v.id)} submit="Save" variant="secondary">
                <VariantFields variant={v} />
              </ActionForm>
              {product.variants.length > 1 && (
                <ActionForm action={deleteVariantAction.bind(null, store.slug, product.id, v.id)} submit="Remove"
                  variant="danger" confirm="Remove this size and colour?" className="mt-2" />
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Add more sizes or colours">
        <ActionForm action={addVariantsAction.bind(null, store.slug, product.id)} submit="Add" resetOnSave>
          <VariantBuilder />
        </ActionForm>
      </Card>
    </>
  );
}
