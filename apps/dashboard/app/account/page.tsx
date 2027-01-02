import { BackIcon, Card, PageHeader, Wordmark } from "@fashionos/ui";
import Link from "next/link";
import { PasswordForm, TwoStepSettings } from "@/components/account-forms";
import { requireUser } from "@/lib/auth";

export default async function Account() {
  const user = await requireUser();
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between gap-4">
        <Wordmark />
        <Link href="/" className="inline-flex items-center gap-1.5 py-1.5 text-sm text-stone-500 hover:text-stone-900"><BackIcon className="h-4 w-4" /> Back</Link>
      </div>
      <PageHeader title="Your account" description={`${user.name} · ${user.email}`} />
      <Card title="Password"><PasswordForm /></Card>
      <Card title="Two-step login" description="Optional. A code from your phone, as well as your password."><TwoStepSettings enabled={!!user.twoFactorEnabled} /></Card>
    </main>
  );
}
