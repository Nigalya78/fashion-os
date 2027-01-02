import { isId } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, buttonClasses, Card, Field, PageHeader, Stat, Table } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { correctPersonAction, platformAdminAction, signOutPersonAction, turnOffTwoStepAction } from "@/app/actions";
import { PasswordLink } from "@/components/password-link";
import { StatusBadge } from "@/components/shop-table";
import { listActivity } from "@/lib/activity";
import { requirePlatformAdmin } from "@/lib/auth";
import { date } from "@/lib/format";

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePlatformAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [user, { entries }] = await Promise.all([
    getDb().user.findUnique({
      where: { id },
      select: {
        id: true, name: true, email: true, createdAt: true, isPlatformAdmin: true, twoFactorEnabled: true,
        memberships: { select: { id: true, role: true, store: { select: { id: true, name: true, slug: true, status: true, opensOnPayment: true } } }, orderBy: { createdAt: "asc" }, take: 50 },
        sessions: { where: { expiresAt: { gt: new Date() } }, select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 },
      },
    }),
    listActivity({ actorId: id }, 10),
  ]);
  if (!user) notFound();
  const me = user.id === admin.id;
  return (
    <>
      <PageHeader title={user.name} description={user.email}
        actions={<>{user.isPlatformAdmin && <Badge tone="brand">Platform admin</Badge>}<a href={`mailto:${user.email}`} className={buttonClasses("secondary")}>Email</a></>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Joined" value={date(user.createdAt)} />
        <Stat label="Signed in on" value={`${user.sessions.length} ${user.sessions.length === 1 ? "device" : "devices"}`} detail={user.sessions[0] ? `Last signed in on ${date(user.sessions[0].createdAt)}` : "Not signed in now"} />
        <Stat label="Two-step login" value={user.twoFactorEnabled ? "On" : "Off"} />
      </div>
      <Card flush title="Shops">
        {user.memberships.length === 0 ? <p className="p-5 text-sm text-stone-500">No shops.</p> : (
          <Table head={["Shop", "Role", "Status"]}>
            {user.memberships.map(({ id: key, role, store }) => (
              <tr key={key}>
                <td><Link href={`/shops/${store.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{store.name}</Link><span className="block text-stone-500">{store.slug}</span></td>
                <td className="capitalize">{role.toLowerCase()}</td>
                <td><StatusBadge status={store.status} waiting={store.opensOnPayment} /></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
        <Card title="Help them sign in" description="Make sure it is really them before you change anything.">
          <ul className="space-y-5 text-sm">
            {!user.isPlatformAdmin && (
              <li><p className="font-medium">Forgot the password</p><p className="mb-1 text-stone-500">Make a link and send it to their own email.</p><PasswordLink userId={user.id} name={user.name} email={user.email} /></li>
            )}
            {!user.isPlatformAdmin && user.twoFactorEnabled && (
              <li><p className="font-medium">Lost the phone with the codes</p><p className="mb-1 text-stone-500">They sign in with only their password, and can turn it on again.</p>
                <ActionForm action={turnOffTwoStepAction.bind(null, user.id)} submit="Turn off two-step login" variant="secondary" confirm={`Turn off two-step login for ${user.name}? Only do this when you are sure it is them.`} /></li>
            )}
            <li><p className="font-medium">Signed in where they should not be</p><p className="mb-1 text-stone-500">{me ? "This signs you out here too." : "Every phone and computer has to sign in again."}</p>
              <ActionForm action={signOutPersonAction.bind(null, user.id)} submit="Sign out everywhere" variant="secondary" confirm={`Sign ${me ? "yourself" : user.name} out everywhere?`} /></li>
          </ul>
        </Card>
        <Card title="Platform admin" description="Admins see every shop and can change plans, payments and people.">
          {me ? <p className="text-sm text-stone-500">This is you. Another admin has to change your access.</p>
            : user.isPlatformAdmin ? <ActionForm action={platformAdminAction.bind(null, user.id, false)} submit="Take admin access away" variant="danger" confirm={`Take admin access from ${user.name}? They keep their own shops.`} />
              : <ActionForm action={platformAdminAction.bind(null, user.id, true)} submit="Make platform admin" variant="secondary" confirm={`Make ${user.name} a platform admin? ${user.email} will be able to open this panel and change every shop.`} />}
        </Card>
        </div>
        {(me || !user.isPlatformAdmin) && (
          <Card title="Name and email" description="For a typing mistake, or a lost mailbox. With a new email they have to sign in again.">
            <ActionForm key={user.email} action={correctPersonAction.bind(null, user.id)} submit="Save" variant="secondary" confirm={`Change the account of ${user.name}? Make sure it is really them.`}>
              <Field label="Name" name="name" required maxLength={80} defaultValue={user.name} />
              <Field label="Email" name="email" type="email" required maxLength={254} defaultValue={user.email} />
            </ActionForm>
          </Card>
        )}
      </div>
      {entries.length > 0 && (
        <Card flush title="What they did">
          <Table head={["When", "What", "Shop"]}>
            {entries.map((e) => (
              <tr key={e.id}><td className="whitespace-nowrap text-stone-500">{date(e.createdAt)}</td><td className="break-words">{e.what}</td><td>{e.store?.name ?? "Platform"}</td></tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
