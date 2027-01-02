import { parsePayment } from "@fashionos/core";
import { Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { setPaymentAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

export default async function Payment({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const { cod, upiId, upiName } = parsePayment(store.payment);
  return (
    <>
      <PageHeader title="Payment" description="How shoppers can pay you. Use one or both." />
      <ActionForm action={setPaymentAction.bind(null, store.slug)} submit="Save payment choices" className="max-w-2xl space-y-6">
        <Card title="Cash on delivery">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="cod" defaultChecked={cod} className="mt-0.5 h-4 w-4 flex-none accent-brand-600" />
            <span><span className="block font-medium text-stone-900">Take cash when the order is delivered</span><span className="text-stone-500">Untick it if you want to be paid before you send anything.</span></span>
          </label>
        </Card>
        <Card title="UPI" description="Shoppers pay straight to your UPI ID. Leave it empty if you do not want this.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your UPI ID" name="upiId" defaultValue={upiId} maxLength={260} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="yourshop@okaxis" hint="Check it twice: the money goes here." />
            <Field label="Name on that account" name="upiName" defaultValue={upiName} maxLength={60} autoComplete="off" hint="Shoppers see it, so they know they are paying the right person." />
          </div>
          <p className="mt-4 text-sm text-stone-600">After paying, the shopper sends you the reference number. Check the money in your own account, press Payment received on the order, and then pack it.</p>
        </Card>
      </ActionForm>
    </>
  );
}
