import type { Metadata } from "next";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Track your order" };

const problems: Record<string, string> = {
  none: "No order matches that number and phone. Check both and try again.",
  wait: "Too many tries. Please wait a few minutes.",
};

export default async function Track({ params, searchParams }: { params: Promise<{ host: string }>; searchParams: Promise<{ problem?: string }> }) {
  await getStore((await params).host);
  const key = (await searchParams).problem ?? "";
  return (
    <section className="mx-auto max-w-md">
      <h1 className="shop-heading text-3xl font-semibold">Track your order</h1>
      <p className="mt-2 opacity-70">Enter the order number and the mobile number you ordered with.</p>
      <form action="/track/find" method="post" className="shop-panel mt-6 space-y-4 text-stone-900">
        {Object.hasOwn(problems, key) && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{problems[key]}</p>}
        <label className="block text-sm font-medium">Order number<input name="number" required inputMode="numeric" maxLength={12} placeholder="1001" className="shop-input" /></label>
        <label className="block text-sm font-medium">Mobile number<input name="phone" type="tel" required maxLength={16} autoComplete="tel" className="shop-input" /></label>
        <button className="shop-button w-full">Show my order</button>
      </form>
    </section>
  );
}
