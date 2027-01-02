import { domainsReady, getDomain } from "@fashionos/core";
import { Badge, buttonClasses, Card, Field, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { connectDomainAction, removeDomainAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { CopyText } from "@/components/copy-text";
import { requireUser } from "@/lib/auth";
import { getMembership, shopUrl } from "@/lib/shop";
import { at } from "@/lib/base-path";

export default async function WebAddress({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const domain = await getDomain(store.id);
  const free = shopUrl(store.slug);
  const link = "inline-block break-all py-1 font-semibold text-brand-700 hover:underline";
  const remove = (
    <ActionForm action={removeDomainAction.bind(null, store.slug)} submit="Remove domain" variant="secondary" quiet
      confirm={`Stop using ${domain?.hostname}? Links to it will no longer open your shop. Your free address keeps working.`} />
  );
  return (
    <>
      <PageHeader title="Web address" description="Where shoppers find your shop." />
      <Card title="Your free address" description="Always works, also when you use a domain of your own." className="max-w-2xl">
        <a href={free} target="_blank" rel="noreferrer" className={link}>{free.replace(/^https?:\/\//, "")}</a>
      </Card>
      {!domain && (domainsReady() ? (
        <Card title="Your own domain" description="If you have bought a name such as anjalisilks.in, your shop can use it." className="max-w-2xl">
          <ActionForm action={connectDomainAction.bind(null, store.slug)} submit="Connect domain" quiet>
            <Field label="Domain name" name="domain" required maxLength={300} placeholder="anjalisilks.in" autoCapitalize="none" autoComplete="off" spellCheck={false} />
          </ActionForm>
        </Card>
      ) : <p className="max-w-2xl text-sm text-stone-500">Using a domain name of your own is coming soon.</p>)}
      {domain?.connected && (
        <Card title="Your own domain" className="max-w-2xl">
          <p className="mb-4 flex flex-wrap items-center gap-3"><a href={`https://${domain.hostname}`} target="_blank" rel="noreferrer" className={link}>{domain.hostname}</a> <Badge tone="green">Connected</Badge></p>
          {remove}
        </Card>
      )}
      {domain && !domain.connected && (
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
