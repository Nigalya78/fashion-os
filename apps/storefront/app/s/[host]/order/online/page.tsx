import { formatPaise, OrderError, RazorpayError, settleOnlineOrder, startOnlinePayment } from "@fashionos/core";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PayOnline } from "@/components/pay-online";
import { canSeeOrder } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Pay for your order" };

/** The only page that may load Razorpay, see next.config.ts. Reached by a full page load. */
export default async function OnlinePayment({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<{ order?: string }> }) {
  const store = await getStore((await params).host);
  const last = (await cookies()).get("last_order")?.value;
  const id = String((await searchParams).order ?? last ?? "");
  if (!(await canSeeOrder(store.id, id))) notFound();
  const back = id === last ? "/order/placed" : `/account/orders/${id}`;

  let start: Awaited<ReturnType<typeof startOnlinePayment>> | undefined;
  let problem = "";
  try {
    if ((await settleOnlineOrder(store.id, id)) !== "paid") start = await startOnlinePayment(store.id, id);
  } catch (error) {
    if (!(error instanceof OrderError || error instanceof RazorpayError)) throw error;
    console.error(`Could not start the payment of order ${id}:`, error.message);
    problem = error instanceof OrderError ? error.message : "Online payment is not working right now. Try again in a minute, or contact the shop.";
  }
  if (!start && !problem) redirect(back);
  return (
    <section className="mx-auto max-w-md text-center">
      <h1 className="shop-heading text-3xl font-semibold">{start ? `Pay ${formatPaise(start.amountPaise)}` : "Payment"}</h1>
      {start && <p className="mt-2 opacity-80">Order #{start.number}. Your items are kept aside while you pay.</p>}
      {start ? <PayOnline {...start} shopName={store.name} back={back} /> : (
        <div className="shop-panel mt-6 text-stone-900">
          <p role="alert">{problem}</p>
          <a href={back} className="shop-button mt-5">See the order</a>
        </div>
      )}
    </section>
  );
}
