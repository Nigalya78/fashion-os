import { AuthShell } from "@fashionos/ui";
import { redirect } from "next/navigation";
import { requireAdminAccount } from "@/lib/auth";
import { SetUp } from "./set-up";

export default async function TwoFactorPage() {
  const admin = await requireAdminAccount();
  if (admin.twoFactorEnabled) redirect("/");
  return (
    <AuthShell title="Turn on two-step login" subtitle="Required before you can manage shops." suffix="Admin"
      headline="One password is not enough here." points={["A code from your phone each time you sign in", "Backup codes if you lose it"]}>
      <SetUp />
    </AuthShell>
  );
}
