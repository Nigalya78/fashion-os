import { parseShipping, PRICE_PATTERN } from "@fashionos/core";
import { Card, Field, PageHeader } from "@fashionos/ui";
import { setShippingAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { requireShopPage } from "@/lib/shop";

export default async function Delivery({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const shipping = parseShipping(store.shipping);
  return (
    <>
      <PageHeader title="Delivery charges" description="One flat rate, with free delivery for larger orders if you like." />
      <Card className="max-w-xl">
        <ActionForm action={setShippingAction.bind(null, store.slug)} submit="Save" className="space-y-4">
          <Field label="Delivery charge per order (₹)" name="flat" inputMode="decimal" pattern={PRICE_PATTERN} title="An amount such as 80 or 80.50" defaultValue={shipping.flatPaise / 100}
            hint="Enter 0 to deliver free." />
          <Field label="Free delivery from (₹)" name="freeAbove" inputMode="decimal" pattern={PRICE_PATTERN} title="An amount such as 2000" hint="Leave blank to always charge."
            defaultValue={shipping.freeAbovePaise === null ? "" : shipping.freeAbovePaise / 100} />
        </ActionForm>
      </Card>
    </>
  );
}
