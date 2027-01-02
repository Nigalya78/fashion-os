import { formatPaise, getDomainPayment, OrderError } from "@fashionos/core";
import { Card, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { PayPlan } from "@/components/pay-plan";
import { requireUser } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { getMembership } from "@/lib/shop";

/** May load Razorpay, see next.config.ts. Reached by a full page load. */
export default async function PayForDomain({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ order?: string | string[] }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  let start: Awaited<ReturnType<typeof getDomainPayment>> | undefined;
  let problem = "";
  try {
    start = await getDomainPayment(store.id, (await searchParams).order);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    problem = error.message;
  }
  const what = start && `${start.hostname}, ${start.renewal ? "another year" : "first year"}`;
  return (
    <>
      <PageHeader title="Pay for your domain" />
      <Card className="max-w-md" title={start ? `${what}: ${formatPaise(start.amountPaise)}` : "Payment"}>
        {start ? <PayPlan keyId={start.keyId} providerOrderId={start.providerOrderId} amountPaise={start.amountPaise} what={what!} email={user.email} shop={store.name} back={at(`/${store.slug}/domain/done`)} /> : <p role="alert" className="text-sm">{problem}</p>}
        <p className="mt-4 text-sm"><a href={at(`/${store.slug}/domain`)} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Back to your web address</a></p>
      </Card>
    </>
  );
}
