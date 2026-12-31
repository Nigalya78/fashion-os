import { parseProfile } from "@fashionos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { ContactList } from "@/components/contact-list";
import { policyNames } from "@/lib/policies";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "About us" };

export default async function About({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const profile = parseProfile(store.profile);
  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <header>
        <p className="shop-eyebrow">About us</p>
        <h1 className="shop-heading shop-title">{store.name}</h1>
        {profile.tagline && <p className="mt-2 opacity-70">{profile.tagline}</p>}
        {profile.about && <p className="mt-5 whitespace-pre-line break-words leading-relaxed">{profile.about}</p>}
      </header>
      <section id="contact" className="shop-panel scroll-mt-32 text-stone-900">
        <h2 className="mb-1 font-semibold">Contact us</h2>
        <ContactList profile={profile} />
        <Link href="/contact" className="shop-button mt-5">Send a message</Link>
      </section>
      <nav aria-label="Good to know">
        <h2 className="shop-heading text-2xl font-semibold">Good to know</h2>
        <ul className="mt-3 divide-y divide-current/10">
          {Object.entries(policyNames).map(([key, title]) => <li key={key}><Link href={`/policies/${key}`} className="block py-3 font-semibold hover:text-[var(--shop-primary)]">{title} →</Link></li>)}
        </ul>
      </nav>
    </div>
  );
}
