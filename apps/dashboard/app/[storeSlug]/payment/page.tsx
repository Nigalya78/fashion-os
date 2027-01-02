import { getWebhookSecret, parsePayment, PAY_MINUTES } from "@fashionos/core";
import { Badge, Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { connectRazorpayAction, disconnectRazorpayAction, setPaymentAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { Optional } from "@/components/optional";
import { getMembership, shopUrl } from "@/lib/shop";

export default async function Payment({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const { cod, upiId, upiName, razorpay } = parsePayment(store.payment);
  const webhookSecret = razorpay ? await getWebhookSecret(user.id, store.slug).catch(() => null) : null;
  return (
    <>
      <PageHeader title="Payment" description="How shoppers can pay you. Use any of these together." />
      <ActionForm action={setPaymentAction.bind(null, store.slug)} submit="Save payment choices" className="max-w-2xl space-y-6">
        <Card title="Cash on delivery">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="cod" defaultChecked={cod} className="mt-0.5 h-4 w-4 flex-none accent-brand-600" />
            <span><span className="block font-medium text-stone-900">Take cash when the order is delivered</span><span className="text-stone-500">Untick it if you want to be paid before you send anything.</span></span>
          </label>
        </Card>
        <Card title="Your own UPI ID" description="Free, but you check every payment yourself. Leave it empty if you do not want this.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your UPI ID" name="upiId" defaultValue={upiId} maxLength={260} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="yourshop@okaxis" hint="Check it twice: the money goes here." />
            <Field label="Name on that account" name="upiName" defaultValue={upiName} maxLength={60} autoComplete="off" hint="Shoppers see it, so they know they are paying the right person." />
          </div>
          <p className="mt-4 text-sm text-stone-600">After paying, the shopper sends you the reference number. Check the money in your own account, press Payment received on the order, and then pack it.</p>
        </Card>
      </ActionForm>
      <Card title="Online payment with Razorpay" className="max-w-2xl"
        description="UPI, cards and net banking. Every payment is checked for you, and the order moves to your packing list by itself.">
        {razorpay ? (
          <div className="space-y-5 text-sm text-stone-600">
            <p><Badge tone={razorpay.startsWith("rzp_test_") ? "amber" : "green"}>{razorpay.startsWith("rzp_test_") ? "Test mode" : "Connected"}</Badge> <span className="ml-2">Key ID</span> <strong className="break-all font-mono text-stone-900">{razorpay}</strong></p>
            {razorpay.startsWith("rzp_test_") && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">These are test keys: orders look paid, but no real money moves. Put in your live keys before you open to customers.</p>}
            {webhookSecret && (
              <Optional title="Hear about payments at once" hint="Recommended">
                <p>Without this, a payment is noticed when you or the customer opens the order. In Razorpay open Account and Settings, then Webhooks, and add one with:</p>
                <dl className="mt-3 space-y-2">
                  <div><dt>Webhook URL</dt><dd className="select-all break-all font-mono text-stone-900">{shopUrl(store.slug)}/order/webhook</dd></div>
                  <div><dt>Secret</dt><dd className="select-all break-all font-mono text-stone-900">{webhookSecret}</dd></div>
                  <div><dt>Active events</dt><dd className="font-mono text-stone-900">payment.captured, payment.authorized</dd></div>
                </dl>
              </Optional>
            )}
            <Optional title="Change the keys">
              <ActionForm action={connectRazorpayAction.bind(null, store.slug)} submit="Save new keys" variant="secondary" className="space-y-4" resetOnSave><KeyFields /></ActionForm>
            </Optional>
            <ActionForm action={disconnectRazorpayAction.bind(null, store.slug)} submit="Disconnect Razorpay" variant="danger" quiet confirm="Stop taking online payment? The keys are deleted here. Money already paid stays in your Razorpay account." />
          </div>
        ) : (
          <ActionForm action={connectRazorpayAction.bind(null, store.slug)} submit="Connect Razorpay" className="space-y-4" quiet>
            <p className="text-sm text-stone-600">You need your own Razorpay account. The money goes straight to your bank, and Razorpay keeps its fee from each payment. In Razorpay open Account and Settings, then API Keys, and generate a key.</p>
            <KeyFields />
            <p className="text-sm text-stone-500">The items are kept aside for {PAY_MINUTES} minutes while somebody pays. After that the order is cancelled and they go back on sale.</p>
          </ActionForm>
        )}
      </Card>
    </>
  );
}

const KeyFields = () => (
  <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Key ID" name="keyId" required maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="rzp_live_…" />
    <Field label="Key Secret" name="keySecret" type="password" required maxLength={80} autoComplete="new-password" hint="Stored encrypted. Nobody can see it again, not even you." />
  </div>
);
