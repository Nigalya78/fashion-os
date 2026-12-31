import { parseShipping, PRICE_PATTERN } from "@fashionos/core";
import { Card, Field, PageHeader, TextArea } from "@fashionos/ui";
import { setShippingAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { requireShopPage } from "@/lib/shop";

export default async function Delivery({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const shipping = parseShipping(store.shipping);
  return (
    <>
      <PageHeader title="Delivery" description="What it costs, how long it takes and where you deliver." />
      <Card className="max-w-xl">
        <ActionForm action={setShippingAction.bind(null, store.slug)} submit="Save" className="space-y-4">
          <Field label="Delivery charge per order (₹)" name="flat" inputMode="decimal" pattern={PRICE_PATTERN} title="An amount such as 80 or 80.50" defaultValue={shipping.flatPaise / 100}
            hint="Enter 0 to deliver free." />
          <Field label="Free delivery from (₹)" name="freeAbove" inputMode="decimal" pattern={PRICE_PATTERN} title="An amount such as 2000" hint="Leave blank to always charge."
            defaultValue={shipping.freeAbovePaise === null ? "" : shipping.freeAbovePaise / 100} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Arrives in, at least (working days)" name="minDays" inputMode="numeric" maxLength={2} hint="Leave blank to say nothing." defaultValue={shipping.minDays ?? ""} />
            <Field label="At most (working days)" name="maxDays" inputMode="numeric" maxLength={2} defaultValue={shipping.maxDays ?? ""} />
          </div>
          <TextArea label="Pincodes you deliver to" name="areas" rows={3} maxLength={1500} placeholder="625, 626001"
            hint="Leave blank to deliver everywhere. The first digits are enough: 625 covers 625001 to 625999." defaultValue={shipping.areas.join(", ")} />
        </ActionForm>
      </Card>
    </>
  );
}
