import { domainSalesReady, domainsReady, formatPaise, getDomain, getDomainSales, getRenewal, hasOpenDomainPayment, lastDomainOrder, OrderError, rateLimiter, searchDomains, type DomainSearch } from "@fashionos/core";
import { Badge, buttonClasses, Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { connectDomainAction, removeDomainAction, renewDomainAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { CopyText } from "@/components/copy-text";
import { requireUser } from "@/lib/auth";
import { getMembership, shopUrl } from "@/lib/shop";
import { at } from "@/lib/base-path";
import { date } from "@/lib/format";

const searches = rateLimiter(20, 10 * 60_000);
const STAGES = ["Paid", "Being bought", "Connecting", "Ready"];

/** How far a bought name is. */
function Stages({ now }: { now: number }) {
  return (
    <ol className="grid grid-cols-4 gap-2 text-center text-xs sm:text-sm">
      {STAGES.map((name, i) => (
        <li key={name} aria-current={i === now ? "step" : undefined} className={i <= now ? "font-semibold text-brand-700" : "text-stone-500"}>
          <span aria-hidden className={`mb-2 block h-1.5 rounded-full ${i <= now ? "bg-brand-600" : "bg-stone-200"}`} />
          {name}{i < now && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

export default async function WebAddress({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ q?: string | string[]; paid?: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const selling = domainSalesReady();
  const [domain, asked, order, open, { endings }] = await Promise.all([getDomain(store.id), searchParams, lastDomainOrder(store.id), hasOpenDomainPayment(store.id), getDomainSales()]);
  const buying = order?.status === "PAID" && !order.renewal;
  const ours = !!domain?.expiresAt || (order?.status === "BOUGHT" && !order.renewal && order.hostname === domain?.hostname);
  const renewal = domain?.expiresAt && !(order?.renewal && order.status === "PAID") ? await getRenewal(store.id) : null;
  const q = typeof asked.q === "string" ? asked.q.trim() : "";
  let search: DomainSearch | undefined;
  let problem = "";
  if (q && selling && !domain && !buying) {
    try {
      if (!searches(user.id)) throw new OrderError("That is a lot of searches. Wait a few minutes.");
      search = await searchDomains(q);
    } catch (error) {
      if (!(error instanceof OrderError)) throw error;
      problem = error.message;
    }
  }
  const free = shopUrl(store.slug);
  const link = "inline-block break-all py-1 font-semibold text-brand-700 hover:underline";
  const remove = (
    <ActionForm action={removeDomainAction.bind(null, store.slug)} submit="Remove domain" variant="secondary" quiet
      confirm={`Stop using ${domain?.hostname}? Links to it will no longer open your shop. Your free address keeps working.`} />
  );
  return (
    <>
      <PageHeader title="Web address" description="Where shoppers find your shop." />
      {asked.paid === "1" && <p role="status" className="max-w-2xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Thank you. Your payment has arrived.</p>}
      {asked.paid === "0" && <p role="status" className="max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Your payment has not arrived yet. If you have paid, it can take a few minutes. Do not pay twice.</p>}
      {!domain && order && (order.status === "FAILED" || order.status === "REFUNDED") && (
        <p role="status" className="max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          We could not get {order.hostname}: {order.reason} Your {formatPaise(order.amountPaise)} {order.status === "REFUNDED" ? "is on its way back. Banks take up to a week." : "will be sent back."}
        </p>
      )}
      {buying && (
        <Card title={order.hostname} description="We are buying it in your name. This usually takes a day." className="max-w-2xl"><Stages now={1} /></Card>
      )}
      <Card title="Your free address" description={domain?.connected ? "Leads shoppers to your own domain." : "Always works. Once you have a domain of your own, it leads shoppers there."} className="max-w-2xl">
        <a href={free} target="_blank" rel="noreferrer" className={link}>{free.replace(/^https?:\/\//, "")}</a>
      </Card>
      {!domain && !buying && selling && endings.length > 0 && (
        <Card title="Get a new domain" description="Type the name you want. We buy it in your name and connect it for you." className="max-w-2xl">
          <form action={at(`/${store.slug}/domain`)} method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1"><Field label="Name" name="q" required maxLength={100} defaultValue={q} placeholder={`anjalisilks.${endings[0]}`} autoCapitalize="none" autoComplete="off" spellCheck={false} /></div>
            <button className={buttonClasses()}>Search</button>
          </form>
          {problem && <p role="alert" className="mt-4 text-sm text-red-700">{problem}</p>}
          {search && (
            <div className="mt-5">
              <p role="status" className="text-sm">{search.exactTaken ? <><strong>{search.asked}</strong> is taken.{search.offers.length ? " These are free:" : " Try another name."}</> : <><strong>{search.asked}</strong> is free.</>}</p>
              {search.offers.length > 0 && (
                <ul className="mt-3 divide-y divide-stone-100 rounded-lg border border-stone-200">
                  {search.offers.map((o) => (
                    <li key={o.hostname} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <span className="min-w-0">
                        <span className="block break-all font-semibold">{o.hostname}</span>
                        <span className="block text-sm text-stone-600">{formatPaise(o.firstPaise)} for the first year, then {formatPaise(o.renewPaise)} a year</span>
                      </span>
                      <a href={at(`/${store.slug}/domain/buy?name=${encodeURIComponent(o.hostname)}`)} aria-label={`Choose ${o.hostname}`} className={buttonClasses("secondary")}>Choose</a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {open && <p className="mt-4 text-sm text-stone-500">Already paid, but not shown here? <a href={at(`/${store.slug}/domain/done`)} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Check my payment</a></p>}
        </Card>
      )}
      {!domain && !buying && (domainsReady() ? (
        <Card title={selling ? "Use a domain you have" : "Your own domain"} description="If you have bought a name such as anjalisilks.in, your shop can use it." className="max-w-2xl">
          <ActionForm action={connectDomainAction.bind(null, store.slug)} submit="Connect domain" quiet>
            <Field label="Domain name" name="domain" required maxLength={300} placeholder="anjalisilks.in" autoCapitalize="none" autoComplete="off" spellCheck={false} />
          </ActionForm>
        </Card>
      ) : <p className="max-w-2xl text-sm text-stone-500">Using a domain name of your own is coming soon.</p>)}
      {domain?.connected && (
        <Card title="Your own domain" className="max-w-2xl">
          <p className="mb-4 flex flex-wrap items-center gap-3"><a href={`https://${domain.hostname}`} target="_blank" rel="noreferrer" className={link}>{domain.hostname}</a> <Badge tone="green">Connected</Badge></p>
          {!ours && remove}
          {domain.expiresAt && <p className="text-sm text-stone-600">Yours until <strong>{date(domain.expiresAt)}</strong>.{order?.renewal && order.status === "PAID" ? " You have paid for the next year, and we are renewing it." : !renewal && " You can renew it 30 days before."}</p>}
          {renewal && (
            <div className="mt-4 border-t border-stone-100 pt-4">
              <p className="mb-3 text-sm">Another year costs <strong>{formatPaise(renewal.amountPaise)}</strong>. Without it the name stops working, and shoppers use your free address again.</p>
              <ActionForm action={renewDomainAction.bind(null, store.slug)} submit="Renew for a year" quiet />
              {open && <p className="mt-3 text-sm text-stone-500">Already paid, but not shown here? <a href={at(`/${store.slug}/domain/done`)} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Check my payment</a></p>}
            </div>
          )}
        </Card>
      )}
      {domain && !domain.connected && ours && (
        <Card title={domain.hostname} description="It is bought, and we are connecting it. You do not have to do anything." className="max-w-2xl"><Stages now={2} /></Card>
      )}
      {domain && !domain.connected && !ours && (
        <Card title={`Connect ${domain.hostname}`} description="Your shop stays on its free address until this is done." className="max-w-2xl">
          {domain.setup?.records.length ? (
            <ol className="list-decimal space-y-5 pl-5 text-sm">
              <li>Sign in where you bought the name, such as GoDaddy or Hostinger, and open its DNS settings.</li>
              <li>
                Add {domain.setup.records.length === 1 ? "this record" : "these records"}. If a record with the same type and name is there already, change that one.
                <ul className="mt-3 space-y-3">
                  {domain.setup.records.map((r) => (
                    <li key={r.type + r.name} className="rounded-lg border border-stone-200 bg-stone-50 p-4">
                      <dl className="grid grid-cols-[4rem_1fr] items-center gap-x-3 gap-y-2">
                        <dt className="text-stone-500">Type</dt><dd className="font-semibold">{r.type}</dd>
                        <dt className="text-stone-500">Name</dt><dd><CopyText text={r.name} label="name" /></dd>
                        <dt className="text-stone-500">Value</dt><dd><CopyText text={r.value} label="value" /></dd>
                      </dl>
                    </li>
                  ))}
                </ul>
              </li>
              <li>Come back and check. It usually takes a few minutes, sometimes a day. You can close this page meanwhile.</li>
            </ol>
          ) : <p role="alert" className="text-sm">We could not look this up just now. Try again in a minute.</p>}
          <div className="mt-6 flex flex-wrap items-start gap-3">
            {/* A full page load, so the menu's link to the shop is up to date too. */}
            <a href={at(`/${store.slug}/domain`)} className={buttonClasses()}>Check now</a>
            {remove}
          </div>
        </Card>
      )}
    </>
  );
}
