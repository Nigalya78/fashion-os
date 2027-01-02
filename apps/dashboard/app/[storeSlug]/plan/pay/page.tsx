import { formatPaise, OrderError, RazorpayError, startPlanPayment } from "@fashionos/core";
import { Card, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { PayPlan } from "@/components/pay-plan";
import { requireUser } from "@/lib/auth";
import { getAnyMembership } from "@/lib/shop";
import { at } from "@/lib/base-path";

const words = (months: number) => (months === 0 ? "moving up" : months === 1 ? "1 month" : "1 year");

/** The only page that may load Razorpay, see next.config.ts. Reached by a full page load. */
export default async function PayForPlan({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ choice?: string }> }) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  let start: Awaited<ReturnType<typeof startPlanPayment>> | undefined;
  let problem = "";
  try {
    const [, code = "", months = ""] = /^([a-z]+)-(\d+)$/.exec(String((await searchParams).choice)) ?? [];
    start = await startPlanPayment(user.id, store.slug, code, months ? Number(months) : NaN);
  } catch (error) {
    if (!(error instanceof OrderError || error instanceof RazorpayError)) throw error;
    problem = error instanceof OrderError ? error.message : "Online payment is not working right now. Try again in a few minutes.";
    if (error instanceof RazorpayError) console.error("Could not start a plan payment:", error.message);
  }
  return (
    <>
      <PageHeader title="Pay for your plan" />
      <Card className="max-w-md" title={start ? `${start.pack}, ${words(start.months)}: ${formatPaise(start.amountPaise)}` : "Payment"}>
        {start ? <PayPlan {...start} what={`${start.pack}, ${words(start.months)}`} email={user.email} shop={store.name} back={at(`/${store.slug}/plan/done`)} /> : <p role="alert" className="text-sm">{problem}</p>}
        <p className="mt-4 text-sm"><a href={at(`/${store.slug}/plan`)} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Back to your plan</a></p>
      </Card>
    </>
  );
}
