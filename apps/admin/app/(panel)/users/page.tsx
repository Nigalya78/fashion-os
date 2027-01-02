import { isId } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, Card, EmptyState, PageHeader, Table, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { Pager, SearchBar } from "@/components/list-controls";
import { PasswordLink } from "@/components/password-link";
import { requirePlatformAdmin } from "@/lib/auth";
import { date, queryText } from "@/lib/format";

const PAGE = 25;

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const q = queryText(params.q);
  const cursor = isId(params.cursor) ? params.cursor : undefined;

  const users = await getDb().user.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {},
    select: {
      id: true, name: true, email: true, createdAt: true, isPlatformAdmin: true,
      memberships: { select: { store: { select: { id: true, name: true } } }, take: 10 },
      _count: { select: { memberships: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const page = users.slice(0, PAGE);

  return (
    <>
      <PageHeader title="Users" description="People who sign in to manage shops. Shoppers are not listed here." />
      <Card flush>
        <SearchBar q={q} placeholder="Name or email" />
        {page.length === 0 ? <EmptyState icon={<UserCheckIcon />} title="No users found" /> : (
          <Table head={["User", "Shops", "Joined", <span key="a" className="sr-only">Help them sign in</span>]}>
            {page.map((user) => (
              <tr key={user.id} className="hover:bg-stone-50">
                <td>
                  <span className="flex items-center gap-2 font-semibold">
                    {user.name} {user.isPlatformAdmin && <Badge tone="brand">Platform admin</Badge>}
                  </span>
                  <span className="text-stone-500">{user.email}</span>
                </td>
                <td>
                  {user.memberships.length === 0 ? <span className="text-stone-400">None</span> : (
                    <span className="flex flex-wrap gap-x-3">
                      {user.memberships.map(({ store }) => (
                        <Link key={store.id} href={`/shops/${store.id}`} className="inline-block py-1 text-brand-700 hover:underline">{store.name}</Link>
                      ))}
                      {user._count.memberships > user.memberships.length && <span className="text-stone-500">and {user._count.memberships - user.memberships.length} more</span>}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap text-stone-500">{date(user.createdAt)}</td>
                <td>{!user.isPlatformAdmin && <PasswordLink userId={user.id} name={user.name} email={user.email} />}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pager path="/users" query={{ q }} paged={!!cursor} next={users.length > PAGE ? page.at(-1)?.id : undefined} />
      </Card>
    </>
  );
}
