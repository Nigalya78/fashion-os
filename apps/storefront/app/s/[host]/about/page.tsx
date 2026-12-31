import { parseProfile, whatsappUrl } from "@fashionos/core";
import type { Metadata } from "next";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "About and contact" };

export default async function About({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const p = parseProfile(store.profile);
  const link = "font-semibold text-[var(--shop-primary)] hover:underline";
  const contact = [
    p.whatsapp && ["WhatsApp", <a key="w" className={link} href={whatsappUrl(p.whatsapp)} target="_blank" rel="noreferrer">{p.whatsapp}</a>],
    p.phone && ["Phone", <a key="p" className={link} href={`tel:${p.phone}`}>{p.phone}</a>],
    p.email && ["Email", <a key="e" className={link} href={`mailto:${p.email}`}>{p.email}</a>],
    p.instagram && ["Instagram", <a key="i" className={link} href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer">@{p.instagram}</a>],
    p.address && ["Address", <span key="a">{p.address}</span>],
  ].filter(Boolean) as [string, React.ReactNode][];

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <header>
        <p className="shop-eyebrow">About and contact</p>
        <h1 className="shop-heading shop-title">{store.name}</h1>
        {p.tagline && <p className="mt-2 opacity-70">{p.tagline}</p>}
        {p.about && <p className="mt-5 whitespace-pre-line leading-relaxed">{p.about}</p>}
      </header>
      {contact.length > 0 && (
        <section id="contact" className="shop-panel scroll-mt-32 text-stone-900">
          <h2 className="mb-3 font-semibold">Contact us</h2>
          <dl className="divide-y divide-stone-100 text-sm">
            {contact.map(([name, value]) => <div key={name} className="flex justify-between gap-4 py-3"><dt className="text-stone-500">{name}</dt><dd className="text-right">{value}</dd></div>)}
          </dl>
        </section>
      )}
      <section id="delivery" className="scroll-mt-32">
        <h2 className="shop-heading text-2xl font-semibold">Delivery and payment</h2>
        <p className="mt-2">{deliveryLine(store.shipping)}. Pay in cash when your order arrives.</p>
      </section>
      {p.returns && (
        <section id="returns" className="scroll-mt-32">
          <h2 className="shop-heading text-2xl font-semibold">Returns and exchange</h2>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{p.returns}</p>
        </section>
      )}
    </div>
  );
}
