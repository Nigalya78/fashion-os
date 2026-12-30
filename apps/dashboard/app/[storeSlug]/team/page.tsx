import { listTeam } from "@fashionos/core";
import { Badge, Card, PageHeader } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { cancelInviteAction, removeMemberAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { InviteLink } from "@/components/invite-link";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

export default async function Team({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const { members, invites, limit } = await listTeam(user.id, store.slug);
  const staff = members.filter((m) => m.role !== "OWNER").length;
  return (
    <>
      <PageHeader title="Staff" description={`People who can help run your shop. ${staff} of ${limit === -1 ? "unlimited" : limit} staff ${limit === 1 ? "login" : "logins"} used.`} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card flush>
          <ul className="divide-y divide-stone-100">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <span><span className="block font-semibold">{m.user.name}</span><span className="block text-sm text-stone-500">{m.user.email}</span></span>
                <span className="flex items-center gap-2">
                  <Badge>{m.role.toLowerCase()}</Badge>
                  {m.role !== "OWNER" && <ActionForm action={removeMemberAction.bind(null, store.slug, m.id)} submit="Remove" variant="danger" confirm={`Remove ${m.user.name}?`} quiet />}
                </span>
              </li>
            ))}
            {invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-4 text-sm text-stone-500">
                <span>Invite link waiting, {i.role.toLowerCase()}. Ends {i.expiresAt.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}.</span>
                <ActionForm action={cancelInviteAction.bind(null, store.slug, i.id)} submit="Cancel" variant="ghost" quiet />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Invite someone"><InviteLink storeSlug={store.slug} shopName={store.name} /></Card>
      </div>
    </>
  );
}
