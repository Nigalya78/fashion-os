import { whatsappUrl, type Profile } from "@fashionos/core";

/** Every way to reach the shop that the seller has filled in. */
export function ContactList({ profile: p }: { profile: Profile }) {
  const link = "font-semibold text-[var(--shop-primary)] hover:underline";
  const rows = [
    p.whatsapp && ["WhatsApp", <a key="w" className={link} href={whatsappUrl(p.whatsapp)} target="_blank" rel="noreferrer">{p.whatsapp}</a>],
    p.phone && ["Phone", <a key="p" className={link} href={`tel:${p.phone}`}>{p.phone}</a>],
    p.email && ["Email", <a key="e" className={`${link} break-all`} href={`mailto:${p.email}`}>{p.email}</a>],
    p.instagram && ["Instagram", <a key="i" className={link} href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer">@{p.instagram}</a>],
    p.address && ["Address", <span key="a">{p.address}</span>],
  ].filter(Boolean) as [string, React.ReactNode][];
  if (!rows.length) return null;
  return (
    <dl className="divide-y divide-stone-100 text-sm">
      {rows.map(([name, value]) => <div key={name} className="flex justify-between gap-4 py-3"><dt className="text-stone-500">{name}</dt><dd className="min-w-0 text-right">{value}</dd></div>)}
    </dl>
  );
}
