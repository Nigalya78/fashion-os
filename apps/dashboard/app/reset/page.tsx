import type { Metadata } from "next";
import { ResetForm } from "@/components/reset-form";

// The address holds a one-time secret, so it is never sent on to another site or indexed.
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer", robots: { index: false } };

export default async function Reset({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  return <ResetForm token={String((await searchParams).link ?? "")} />;
}
