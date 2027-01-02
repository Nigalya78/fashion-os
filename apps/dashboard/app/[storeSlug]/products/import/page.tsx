import { BackIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { ImportProducts } from "@/components/import-products";
import { requireShopPage } from "@/lib/shop";

export default async function Import({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  return (
    <>
      <Link href={`/${store.slug}/products`} className="inline-flex items-center gap-1.5 py-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Products
      </Link>
      <PageHeader title="Add many products" description="From Excel or Google Sheets. Nothing is added until you have seen it." />
      <ImportProducts storeSlug={store.slug} />
    </>
  );
}
