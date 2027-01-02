import { domainSalesReady, formatPaise, openDomainOrders } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, buttonClasses, Card, EmptyState, Field, GlobeIcon, type Tone } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { checkDomainPaymentsAction, domainBoughtAction, refundDomainAction, setUpDomainAction } from "@/app/actions";
import { date } from "@/lib/format";

const states: Record<string, [Tone, string]> = { PAID: ["amber", "To buy"], FAILED: ["red", "Money to send back"], BOUGHT: ["green", "Bought"], REFUNDED: ["neutral", "Money sent back"] };

/** What sellers have paid for: first what is left to do, then the last ones that are done. */
export async function DomainOrders() {
  const db = getDb();
  const include = { store: { select: { id: true, name: true, domains: { select: { hostname: true, status: true } } } } };
  const [open, done] = await Promise.all([
    db.domainOrder.findMany({ where: openDomainOrders, include, orderBy: { paidAt: "asc" }, take: 50 }),
    db.domainOrder.findMany({ where: { status: { in: ["BOUGHT", "REFUNDED"] } }, include, orderBy: { doneAt: "desc" }, take: 20 }),
  ]);
  return (
    <>
      {!domainSalesReady() && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Sellers cannot buy a domain yet. It opens when the Hostinger, Razorpay and Vercel keys are in the server&apos;s settings.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">Sellers pay first. You buy the name at Hostinger, and we connect it.</p>
        <ActionForm action={checkDomainPaymentsAction} submit="Check for new payments" variant="secondary" quiet />
      </div>
      {open.length + done.length === 0 && <Card><EmptyState icon={<GlobeIcon />} title="No domain orders yet">When a seller pays for a domain, it shows up here.</EmptyState></Card>}
      {[...open, ...done].map((o) => {
        const owner = o.owner as Partial<Record<"name" | "email" | "phone" | "address" | "city" | "state" | "pincode", string>>;
        const [tone, label] = states[o.status]!;
        const here = o.store.domains.find((d) => d.hostname === o.hostname);
        const unfinished = o.status === "BOUGHT" && !o.renewal && here?.status !== "VERIFIED";
        return (
          <Card key={o.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-all text-lg font-semibold">{o.hostname}</h2>
                <p className="text-sm text-stone-600">{o.renewal ? "Another year" : "New"} for <Link href={`/shops/${o.store.id}`} className="font-semibold text-brand-700 hover:underline">{o.store.name}</Link>, paid {date(o.paidAt!)}</p>
              </div>
              <Badge tone={tone}>{o.status === "PAID" && o.renewal ? "To renew" : label}</Badge>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              <div><dt className="text-stone-500">Seller paid</dt><dd className="font-semibold tabular-nums">{formatPaise(o.amountPaise)}</dd></div>
              <div><dt className="text-stone-500">Hostinger, with tax</dt><dd className="font-semibold tabular-nums">{formatPaise(o.costPaise)}</dd></div>
              <div><dt className="text-stone-500">Left for FashionOS</dt><dd className="font-semibold tabular-nums">{formatPaise(o.amountPaise - o.costPaise)}</dd></div>
            </dl>
            {o.status === "PAID" && (
              <div className="mt-5 border-t border-stone-100 pt-5">
                <ol className="list-decimal space-y-4 pl-5 text-sm">
                  <li>
                    {o.renewal ? "Renew it at Hostinger for one year." : "Buy it at Hostinger for one year, in this name:"}
                    {!o.renewal && <address className="mt-2 select-all whitespace-pre-line rounded-lg bg-stone-50 p-3 not-italic">{`${owner.name}\n${owner.address}\n${owner.city}, ${owner.state} ${owner.pincode}\n${owner.phone}\n${owner.email}`}</address>}
                    <a href="https://hpanel.hostinger.com/domains" target="_blank" rel="noreferrer" className={`mt-3 ${buttonClasses("secondary")}`}>Open Hostinger</a>
                  </li>
                  {!o.renewal && <li>Turn off auto-renew for it there, so you never pay before the seller does.</li>}
                  <li>Then press this. We check at Hostinger{o.renewal ? "." : ", set the records and connect the shop."}
                    <div className="mt-3"><ActionForm action={domainBoughtAction.bind(null, o.id)} submit={o.renewal ? "Renewed" : "Bought"} quiet /></div>
                  </li>
                </ol>
                <details className="mt-5 text-sm">
                  <summary className="cursor-pointer py-1 font-semibold text-stone-600">I cannot {o.renewal ? "renew" : "buy"} it</summary>
                  <ActionForm action={refundDomainAction.bind(null, o.id)} submit="Send money back" variant="danger" quiet className="mt-3 max-w-md space-y-3" confirm={`Send ${formatPaise(o.amountPaise)} back to ${o.store.name}? The order for ${o.hostname} is closed.`}>
                    <Field label="Why, for the seller" name="reason" required maxLength={200} placeholder="Somebody else bought it first." />
                  </ActionForm>
                </details>
              </div>
            )}
            {o.status === "FAILED" && <div className="mt-4"><p className="mb-3 text-sm">{o.reason}</p><ActionForm action={refundDomainAction.bind(null, o.id)} submit="Send money back" variant="danger" quiet /></div>}
            {o.status === "REFUNDED" && <p className="mt-4 text-sm text-stone-600">{o.reason}</p>}
            {unfinished && (
              <div className="mt-4 border-t border-stone-100 pt-4">
                <p className="mb-3 text-sm">{here ? "Connected at our side. It works as soon as the records have spread, which can take a few hours." : "It is not connected to the shop yet."}</p>
                <ActionForm action={setUpDomainAction.bind(null, o.id)} submit={here ? "Set the records again" : "Connect"} variant="secondary" quiet />
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}
