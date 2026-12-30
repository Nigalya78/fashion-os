import { findInvite } from "@fashionos/core";
import { AuthShell, buttonClasses } from "@fashionos/ui";
import { headers } from "next/headers";
import Link from "next/link";
import { acceptInviteAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { getAuth } from "@/lib/auth";

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const requestHeaders = await headers();
  const invite = await findInvite(token);
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  const next = `?next=${encodeURIComponent(`/join/${token}`)}`;
  const accept = async () => {
    "use server";
    return (await acceptInviteAction(token)) ?? {};
  };
  return (
    <AuthShell title={invite ? `Join ${invite.store.name}` : "This link no longer works"}
      subtitle={invite ? "You have been invited to help run this shop." : "Ask the shop owner for a new one."}
      headline="Your boutique, open online." points={["Add products", "Pack and ship orders"]}>
      {invite && (session ? (
        <ActionForm action={accept} submit={`Join as ${session.user.name}`} quiet />
      ) : (
        <div className="space-y-3">
          <Link href={`/sign-up${next}`} className={buttonClasses("primary", "w-full py-2.5")}>Create an account</Link>
          <Link href={`/sign-in${next}`} className={buttonClasses("secondary", "w-full py-2.5")}>I already have one</Link>
        </div>
      ))}
    </AuthShell>
  );
}
