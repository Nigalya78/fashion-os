import { can, formatPaise, getLimits, monthlyPrice, showMb, type PlanSource, type Upgrade } from "@fashionos/core";
import { ArrowIcon, buttonClasses, Card } from "@fashionos/ui";
import { date } from "@/lib/format";

type Pack = PlanSource & { plan: { name: string; pricePaise: number; limits: unknown } };

/** What a seller gets, pays and when, as a picture: the two packs side by side, and the days that matter. */
export function UpgradeCard({ from, to, offer, paidUntil, payHref }: {
  from: Pack; to: Pack["plan"]; offer: Upgrade; paidUntil: Date; payHref: string;
}) {
  const next = { plan: to, planOverrides: {} };
  const [now, then] = [getLimits(from), getLimits(next)];
  const many = (n: number) => (n === -1 ? "No limit" : n.toLocaleString("en-IN"));
  const room = (mb: number) => (mb === -1 ? "No limit" : showMb(mb));
  const price = monthlyPrice(from);
  const rows = [
    ["Products", many(now.products), many(then.products)],
    ["Room for photos", room(now.photoMb), room(then.photoMb)],
    ["Categories", many(now.categories), many(then.categories)],
    ["Staff logins", many(now.staffLogins), many(then.staffLogins)],
    ["Reports", can(from, "fullReports") ? "12 months" : "30 days", can(next, "fullReports") ? "12 months" : "30 days"],
    ["Price a month", formatPaise(price), formatPaise(to.pricePaise)],
  ].filter(([, a, b]) => a !== b);
  const steps = [
    ["Today", `Pay ${formatPaise(offer.amountPaise)}`, offer.newMonth ? `${formatPaise(to.pricePaise)} minus the ${formatPaise(price)} you paid` : `The difference until ${date(offer.until)}`],
    ["At once", `${to.name} starts`, offer.newMonth ? "With a full new month" : "Your date stays the same"],
    [date(offer.until), `Next payment, ${formatPaise(to.pricePaise)}`, offer.newMonth ? `Instead of ${date(paidUntil)}` : "We remind you before"],
  ];
  return (
    <Card className="max-w-2xl" title={`Move up to ${to.name}`}>
      <div role="table" aria-label={`${from.plan.name} and ${to.name}`} className="grid grid-cols-[1.2fr_1fr_1fr] overflow-hidden rounded-lg border border-stone-200 text-sm">
        <div role="row" className="contents font-semibold">
          <span role="columnheader" className="bg-stone-50 px-3 py-2.5 sm:px-4"><span className="sr-only">What</span></span>
          <span role="columnheader" className="bg-stone-50 px-3 py-2.5 text-stone-600 sm:px-4">{from.plan.name}</span>
          <span role="columnheader" className="bg-brand-600 px-3 py-2.5 text-white sm:px-4">{to.name}</span>
        </div>
        {rows.map(([name, a, b]) => (
          <div key={name} role="row" className="contents [&>*]:border-t [&>*]:border-stone-100">
            <span role="rowheader" className="px-3 py-2.5 text-stone-600 sm:px-4">{name}</span>
            <span role="cell" className="px-3 py-2.5 tabular-nums text-stone-600 sm:px-4">{a}</span>
            <span role="cell" className="bg-brand-50 px-3 py-2.5 font-semibold tabular-nums text-brand-700 sm:px-4">{b}</span>
          </div>
        ))}
      </div>
      <ol className="mt-6 grid gap-5 sm:grid-cols-3 sm:gap-0">
        {steps.map(([when, what, why], i) => (
          <li key={when} className="relative flex gap-3 sm:block sm:pr-4">
            {i < 2 && <span aria-hidden className="absolute bg-brand-200 max-sm:bottom-[-1.25rem] max-sm:left-[0.9rem] max-sm:top-7 max-sm:w-0.5 sm:left-7 sm:right-0 sm:top-[0.9rem] sm:h-0.5" />}
            <span aria-hidden className="relative flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
            <span className="block text-sm sm:mt-3">
              <span className="block text-xs font-medium text-stone-500">{when}</span>
              <span className="block font-semibold">{what}</span>
              <span className="block text-stone-500">{why}</span>
            </span>
          </li>
        ))}
      </ol>
      {/* A full page load: only the pay page may open Razorpay. */}
      <a href={payHref} className={buttonClasses("primary", "mt-6 w-full !py-3 sm:w-auto")}>Pay {formatPaise(offer.amountPaise)} and move up <ArrowIcon className="h-4 w-4" /></a>
    </Card>
  );
}
