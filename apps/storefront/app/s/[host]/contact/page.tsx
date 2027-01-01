import { parseProfile } from "@fashionos/core";
import type { Metadata } from "next";
import { ContactList } from "@/components/contact-list";
import { PostForm } from "@/components/post-form";
import { getShopper } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Contact" };

export default async function Contact({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const profile = parseProfile(store.profile);
  const shopper = await getShopper(store.id);
  const reachable = profile.whatsapp || profile.phone || profile.email || profile.instagram || profile.address;
  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-8">
        <p className="shop-eyebrow">Contact</p>
        <h1 className="shop-heading shop-title">Get in touch</h1>
        <p className="mt-2 opacity-70">Ask about sizes, colours, delivery or an order.</p>
      </header>
      <div className={`grid items-start gap-6 ${reachable ? "md:grid-cols-2" : "max-w-xl"}`}>
        <section className="shop-panel text-stone-900">
          <h2 className="mb-4 font-semibold">Send a message</h2>
          <PostForm action="/contact/send" submit="Send message" fields={[
            { name: "name", label: "Your name", value: shopper?.name, autoComplete: "name", maxLength: 80 },
            { name: "phone", label: "Mobile number", type: "tel", value: shopper?.phone, inputMode: "numeric", autoComplete: "tel", maxLength: 16, hint: "So the shop can call or WhatsApp you back" },
            { name: "message", label: "Your question", rows: 4, maxLength: 1000 },
          ]} />
        </section>
        {reachable && (
          <section className="shop-panel text-stone-900">
            <h2 className="mb-1 font-semibold">Or reach us directly</h2>
            <ContactList profile={profile} />
          </section>
        )}
      </div>
    </div>
  );
}
