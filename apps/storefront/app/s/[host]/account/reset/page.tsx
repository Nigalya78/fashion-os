import type { Metadata } from "next";
import { PostForm } from "@/components/post-form";
import { getStore } from "@/lib/store";

// The address holds a one-time secret, so it is never sent on to another site or indexed.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer", robots: { index: false } };

export default async function Reset({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<{ link?: string }> }) {
  await getStore((await params).host);
  return (
    <section className="mx-auto max-w-md">
      <h1 className="shop-heading text-3xl font-semibold">Choose a new password</h1>
      <p className="mt-2 opacity-70">You will be signed out on your other devices.</p>
      <div className="shop-panel mt-6 text-stone-900">
        <PostForm action="/account/new-password" submit="Save and sign in" hidden={{ token: String((await searchParams).link ?? "") }}
          fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", maxLength: 128, hint: "At least 8 characters" }]} />
      </div>
    </section>
  );
}
