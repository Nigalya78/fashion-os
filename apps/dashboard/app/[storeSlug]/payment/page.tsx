import { getWebhookSecret, parsePayment, PAY_MINUTES } from "@fashionos/core";
import { Badge, Card, Field, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connectRazorpayAction, disconnectRazorpayAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { Optional } from "@/components/optional";
import { getMembership, shopUrl } from "@/lib/shop";

export default async function Payment({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const { cod, razorpay } = parsePayment(store.payment);
  const webhookSecret = razorpay ? await getWebhookSecret(user.id, store.slug).catch(() => null) : null;
  return (
    <>
      <PageHeader title="Payment" description={<>Take payment on your website. Cash on delivery is under <Link href={`/${store.slug}/delivery`} className="font-semibold text-brand-700 hover:underline">Delivery</Link>.</>} />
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
            <ActionForm action={disconnectRazorpayAction.bind(null, store.slug)} submit="Disconnect Razorpay" variant="danger" quiet confirm={`Stop taking online payment? The keys are deleted here. Money already paid stays in your Razorpay account.${cod ? "" : " Cash on delivery is turned on instead, so people can still order."}`} />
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
