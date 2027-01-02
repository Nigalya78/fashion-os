import { getProduct, listCategories, MAX_PHOTOS, mediaUrl } from "@fashionos/core";
import { BackIcon, buttonClasses, Card, ExternalIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addVariantsAction, deleteProductAction, duplicateProductAction, updateProductAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { PhotoManager } from "@/components/photos";
import { ProductFields } from "@/components/product-fields";
import { VariantBuilder } from "@/components/variant-builder";
import { VariantTable } from "@/components/variant-table";
import { deleteQuestion } from "@/lib/delete-question";
import { requireShopPage, shopUrl } from "@/lib/shop";

type Props = {
  params: Promise<{ storeSlug: string; productId: string }>;
  searchParams: Promise<{ created?: string; copied?: string; photoFailed?: string }>;
};

const notices = {
  created: "Product saved.",
  copied: "This is a hidden copy. Set its stock and photos, then put it on sale.",
  photoFailed: "Product saved, but a photo did not upload. Add it again below.",
};

export default async function EditProduct({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { productId } = await params;
  const [product, categories] = await Promise.all([getProduct(store.id, productId), listCategories(store.id)]);
  if (!product) notFound();
  const query = await searchParams;
  const notice = Object.entries(notices).find(([key]) => query[key as keyof typeof notices])?.[1];
  const values = [...new Set(product.variants.flatMap((v) => [v.colour, v.extra]).filter(Boolean))];
  const types = [
    ...(product.variants.some((v) => v.size) ? ["size" as const] : []),
    ...(product.variants.some((v) => v.colour) ? ["colour" as const] : []),
    ...(product.variants.some((v) => v.extra) ? ["extra" as const] : []),
  ];

  return (
    <>
      <Link href={`/${store.slug}/products`} className="inline-flex items-center gap-1.5 py-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Products
      </Link>
      <PageHeader title={product.title}
        actions={<>
          {product.status === "ACTIVE" && (
            <a href={`${shopUrl(store.slug, store.domain)}/p/${product.slug}`} target="_blank" rel="noreferrer" className={buttonClasses("secondary")}>
              <ExternalIcon className="h-4 w-4" /> View in shop
            </a>
          )}
          <ActionForm action={duplicateProductAction.bind(null, store.slug, product.id)} submit="Copy" variant="secondary" quiet />
          <ActionForm action={deleteProductAction.bind(null, store.slug, product.id, "product")} submit="Delete" variant="danger" confirm={deleteQuestion(product.title)} quiet />
        </>} />
      {product.blockedReason && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"><strong>FashionOS took this product off sale.</strong> {product.blockedReason} Put it right, then <Link href={`/${store.slug}/help`} className="font-semibold underline">tell us on the Help page</Link>.</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{notice} <Link href={`/${store.slug}/products/new`} className="underline">Add another product</Link></p>}
      <Card title="Photos" description={`Up to ${MAX_PHOTOS}, the main one first.`}>
        <PhotoManager storeSlug={store.slug} productId={product.id} values={values} max={MAX_PHOTOS}
          photos={product.images.map((i) => ({ id: i.id, url: mediaUrl(i.key, true), variants: i.variants }))} nextPlace={(product.images.at(-1)?.position ?? -1) + 1} />
      </Card>
      <Card title="Price and stock" description="Untick Sell to hide one from shoppers." flush>
        <VariantTable storeSlug={store.slug} productId={product.id}
          optionName={product.optionName} variants={product.variants} />
      </Card>
      <details className="rounded-xl border border-stone-200 bg-white shadow-sm">
        <summary className="cursor-pointer px-5 py-4 font-semibold">Add more sizes or variants</summary>
        <div className="border-t border-stone-100 p-5">
          <ActionForm action={addVariantsAction.bind(null, store.slug, product.id)} submit="Add these" resetOnSave>
            <VariantBuilder types={types} optionName={product.optionName} />
          </ActionForm>
        </div>
      </details>
      <ActionForm action={updateProductAction.bind(null, store.slug, product.id)} submit="Save details" className="space-y-4">
        <ProductFields categories={categories.map(({ id, name }) => ({ id, name }))} product={product} />
      </ActionForm>
    </>
  );
}
