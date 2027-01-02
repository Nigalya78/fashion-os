import { parseProfile, whatsappUrl } from "@fashionos/core";
import { CashIcon, DeliveryIcon, SizeIcon } from "@fashionos/ui";
import Link from "next/link";
import { policyNames } from "@/lib/policies";

export type FooterLink = [href: string, label: string];

interface Props {
  template: "modern" | "classic" | "soft"; storeName: string; logo: string; profile: ReturnType<typeof parseProfile>;
  delivery: string; payment: { title: string; text: string }; categories: { slug: string; name: string }[]; offers: boolean; arrivals: boolean; paused: boolean;
}

// The footer in each template's manner.
const looks = {
  modern: { footer: "bg-stone-950 text-white", heading: "font-semibold uppercase tracking-[0.18em]" },
  classic: {
    footer: "border-t-4 border-double border-[var(--shop-primary)] bg-[color-mix(in_srgb,var(--shop-primary)_7%,var(--shop-background))]",
    heading: "shop-heading !text-base font-bold text-[var(--shop-primary)]",
  },
  soft: { footer: "rounded-t-[2.5rem] bg-[color-mix(in_srgb,var(--shop-primary)_88%,black)] text-white", heading: "font-extrabold" },
};

const icons = {
  WhatsApp: "M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20z M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2L9 9z",
  Call: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z",
  Email: "M4 6h16v12H4z M4 7l8 6 8-6",
  Instagram: "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M17 7h.01",
};

export function ShopFooter({ template, storeName, logo, profile, delivery, payment, categories, offers, arrivals, paused }: Props) {
  const look = looks[template];
  const year = new Date().getFullYear();
  if (paused) {
    return <footer className={`mt-16 ${look.footer}`}><p className="shop-container py-6 text-xs opacity-70">© {year} {storeName}</p></footer>;
  }
  const ways = [
    profile.whatsapp && ["WhatsApp", whatsappUrl(profile.whatsapp)],
    profile.phone && ["Call", `tel:${profile.phone}`],
    profile.email && ["Email", `mailto:${profile.email}`],
    profile.instagram && ["Instagram", `https://instagram.com/${profile.instagram}`],
  ].filter(Boolean) as [keyof typeof icons, string][];
  const promises = [
    [DeliveryIcon, "Delivery", delivery],
    [CashIcon, payment.title, payment.text],
    profile.returns ? [SizeIcon, "Returns and exchange", "See how it works"] : null,
  ].filter(Boolean) as [typeof CashIcon, string, string][];
  const columns: [string, FooterLink[]][] = [
    ["Shop", [
      ["/shop", "All products"],
      ...(arrivals ? [["/#new", "New arrivals"] as FooterLink] : []),
      ...(offers ? [["/shop?offer=1", "Offers"] as FooterLink] : []),
    ]],
    // A column of their own, so the shop's links stay short however many there are.
    ...(categories.length ? [["Categories", [
      ...categories.slice(0, 6).map((c): FooterLink => [`/c/${c.slug}`, c.name]),
      ...(categories.length > 6 ? [["/categories", "All categories"] as FooterLink] : []),
    ]] as [string, FooterLink[]]] : []),
    ["Your orders", [["/track", "Track order"], ["/account", "Your account"], ["/wishlist", "Wishlist"], ["/cart", "Cart"]]],
    ["Information", [
      ["/about", "About us"], ["/contact", "Contact us"],
      ...Object.entries(policyNames).map(([key, title]): FooterLink => [`/policies/${key}`, title]),
    ]],
  ];

  return (
    <footer className={`mt-16 pb-16 md:pb-0 ${look.footer}`}>
      <ul className="shop-container grid gap-4 border-b border-current/15 py-7 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
        {promises.map(([Icon, title, text]) => (
          <li key={title} className="flex items-center gap-3">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-current/25"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 text-sm">
              <span className="block font-semibold">{title}</span>
              {title === "Returns and exchange"
                ? <Link href="/policies/returns" className="inline-block py-0.5 opacity-70 hover:underline">{text}</Link>
                : <span className="block opacity-70">{text}</span>}
            </span>
          </li>
        ))}
      </ul>
      <div className="shop-container grid gap-10 py-12 lg:grid-cols-[17rem_1fr] lg:gap-16 lg:py-16">
        <div className="max-w-sm">
          <Link href="/" className="flex items-center gap-3">
            {logo && <img src={logo} alt="" loading="lazy" className="h-12 w-12 flex-none rounded-full bg-white object-cover" />}
            <span className="shop-heading min-w-0 break-words text-2xl font-bold">{storeName}</span>
          </Link>
          {(profile.tagline || profile.about) && <p className="mt-3 line-clamp-3 text-sm leading-relaxed opacity-75">{profile.tagline || profile.about}</p>}
          {(profile.phone || profile.address || profile.email) && (
            <address className="mt-5 space-y-1 text-sm not-italic leading-relaxed">
              {profile.address && <span className="block opacity-75">{profile.address}</span>}
              {profile.phone && <a href={`tel:${profile.phone}`} className="block w-fit py-0.5 opacity-75 hover:underline hover:opacity-100">{profile.phone}</a>}
              {profile.email && <a href={`mailto:${profile.email}`} className="block w-fit break-all py-0.5 opacity-75 hover:underline hover:opacity-100">{profile.email}</a>}
            </address>
          )}
          {ways.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {ways.map(([name, href]) => (
                <li key={name}>
                  <a href={href} aria-label={name} title={name} {...(href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-current/25 transition-colors hover:border-[var(--shop-primary)] hover:bg-[var(--shop-primary)] hover:text-white">
                    <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 fill-none stroke-current" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 border-t border-current/15 pt-9 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] lg:border-0 lg:pt-1">
          {columns.map(([title, links]) => (
            <nav key={title} aria-label={title} className="min-w-0">
              <h2 className={`text-xs ${look.heading}`}>{title}</h2>
              <ul className="mt-3 text-sm">
                {links.map(([href, label]) => <li key={href}><Link href={href} className="inline-block break-words py-1.5 opacity-75 hover:underline hover:opacity-100">{label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      {/* Kept to the left: the WhatsApp button floats over the right corner. */}
      <div className="shop-container flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-current/15 py-5 pr-24 text-xs">
        <p className="opacity-75">© {year} {storeName}. All rights reserved.</p>
        <a href="#top" className="py-1 font-semibold hover:underline">Back to top ↑</a>
      </div>
    </footer>
  );
}
