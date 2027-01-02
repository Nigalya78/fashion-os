import { parseShipping } from "@fashionos/core";
import { PageHeader } from "@fashionos/ui";
import { DeliveryEditor } from "@/components/delivery-editor";
import { requireShopPage } from "@/lib/shop";

export default async function Delivery({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  return (
    <>
      <PageHeader title="Delivery" description="Where you deliver, what it costs there and how long it takes." />
      <DeliveryEditor storeSlug={store.slug} shipping={parseShipping(store.shipping)} />
    </>
  );
}
