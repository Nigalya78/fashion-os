import { formatPaise, getDomainOffer, OrderError, type DomainOffer } from "@fashionos/core";
import { Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { orderDomainAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { getMembership } from "@/lib/shop";

/** Who owns the name, and what it costs, before the payment. */
export default async function BuyDomain({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ name?: string | string[] }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  let offer: DomainOffer | undefined;
  let problem = "";
  try {
    offer = await getDomainOffer(String((await searchParams).name ?? ""));
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    problem = error.message;
  }
  const back = <p className="text-sm"><a href={at(`/${store.slug}/domain`)} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Choose another name</a></p>;
  if (!offer) return (
    <>
      <PageHeader title="Get a new domain" />
      <Card className="max-w-2xl"><p role="alert" className="mb-3 text-sm">{problem}</p>{back}</Card>
    </>
  );
  return (
    <>
      <PageHeader title={offer.hostname} description="Check the price, then tell us whose name it is." />
      <Card className="max-w-2xl">
        <dl className="grid grid-cols-2 gap-4">
          <div><dt className="text-sm text-stone-500">Now, for the first year</dt><dd className="text-2xl font-bold tabular-nums">{formatPaise(offer.firstPaise)}</dd></div>
          <div><dt className="text-sm text-stone-500">Each year after that</dt><dd className="text-2xl font-bold tabular-nums">{formatPaise(offer.renewPaise)}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-stone-600">Tax is included. Nothing is taken by itself: we remind you before the year ends. Prices of later years can change.</p>
      </Card>
      <Card title="Who owns the name" description="The registry asks for these details." className="max-w-2xl">
        <ActionForm action={orderDomainAction.bind(null, store.slug, offer.hostname)} submit="Go to payment" className="space-y-4" quiet>
          <input type="hidden" name="amount" value={offer.firstPaise} />
          <Field label="Full name" name="name" required maxLength={80} autoComplete="name" defaultValue={user.name} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" required maxLength={254} autoComplete="email" defaultValue={user.email} />
            <Field label="Mobile number" name="phone" type="tel" required maxLength={16} autoComplete="tel-national" />
          </div>
          <Field label="Address" name="address" required maxLength={300} autoComplete="street-address" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="City or town" name="city" required maxLength={80} autoComplete="address-level2" />
            <Field label="State" name="state" required maxLength={60} autoComplete="address-level1" defaultValue="Tamil Nadu" />
            <Field label="Pincode" name="pincode" required inputMode="numeric" maxLength={6} autoComplete="postal-code" />
          </div>
          <label className="flex gap-3 text-sm">
            <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 flex-none accent-brand-600" />
            <span>I have checked the spelling of <strong className="break-words">{offer.hostname}</strong>. Once it is bought, it cannot be changed or returned. If FashionOS cannot get it, I get all my money back.</span>
          </label>
        </ActionForm>
        <div className="mt-4">{back}</div>
      </Card>
    </>
  );
}
