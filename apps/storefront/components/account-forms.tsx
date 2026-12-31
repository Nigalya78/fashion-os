import Link from "next/link";
import { PostForm } from "./post-form";

const phone = { name: "phone", label: "Mobile number", type: "tel", inputMode: "numeric", autoComplete: "tel", maxLength: 16 } as const;

/** Sign in and create account, side by side in one card. `next` is where to go afterwards. */
export function AccountForms({ joining, next, whatsapp }: { joining: boolean; next: string; whatsapp: string }) {
  const tab = (active: boolean) => `flex-1 border-b-2 py-3 text-center text-sm font-semibold ${active ? "border-[var(--shop-primary)] text-[var(--shop-primary)]" : "border-stone-200 text-stone-500 hover:text-stone-900"}`;
  const to = (join: boolean) => `/account?${new URLSearchParams({ ...(join && { new: "1" }), ...(next !== "/account" && { next }) })}`;
  return (
    <section className="shop-panel text-stone-900">
      <nav aria-label="Account" className="mb-6 flex">
        <Link href={to(false)} aria-current={joining ? undefined : "page"} className={tab(!joining)}>Sign in</Link>
        <Link href={to(true)} aria-current={joining ? "page" : undefined} className={tab(joining)}>Create account</Link>
      </nav>
      {joining ? (
        <PostForm key="join" action="/account/join" submit="Create account" hidden={{ next }} fields={[
          { name: "name", label: "Your name", autoComplete: "name", maxLength: 80 }, phone,
          { name: "password", label: "Password", type: "password", autoComplete: "new-password", maxLength: 128, hint: "At least 8 characters" },
        ]} />
      ) : (
        <>
          <PostForm key="enter" action="/account/enter" submit="Sign in" hidden={{ next }} fields={[
            phone, { name: "password", label: "Password", type: "password", autoComplete: "current-password", maxLength: 128 },
          ]} />
          <p className="mt-4 text-center text-sm text-stone-500">
            Forgot your password? {whatsapp
              ? <a href={whatsapp} target="_blank" rel="noreferrer" className="font-semibold text-[var(--shop-primary)] underline">Ask the shop for a new link</a>
              : <Link href="/about#contact" className="font-semibold text-[var(--shop-primary)] underline">Contact the shop for a new link</Link>}
          </p>
        </>
      )}
    </section>
  );
}
