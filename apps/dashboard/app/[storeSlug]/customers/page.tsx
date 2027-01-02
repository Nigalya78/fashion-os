import { formatPaise, listCustomers, listNewAccounts, whatsappUrl } from "@fashionos/core";
import { Button, buttonClasses, Card, controlClasses, EmptyState, PageHeader, StoreIcon, Table } from "@fashionos/ui";
import Link from "next/link";
import { PasswordLink } from "@/components/password-link";
import { requireShopPage } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ q?: string; cursor?: string }> };

export default async function Customers({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { q = "", cursor } = await searchParams;
  const [{ customers, nextCursor }, waiting] = await Promise.all([
    listCustomers(store.id, { search: String(q), cursor }),
    cursor ? [] : listNewAccounts(store.id, String(q)),
  ]);
  return (
    <>
      <PageHeader title="Customers" description="Everyone who has ordered from your shop." />
      <form className="flex gap-2" role="search">
        <input type="search" name="q" defaultValue={q} maxLength={60} aria-label="Search by name or phone" placeholder="Search by name or phone" className={`${controlClasses} !mt-0 max-w-sm`} />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <Card flush>
        {customers.length === 0 ? (
          <EmptyState icon={<StoreIcon />} title={q ? "No customer matches" : "No customers yet"}>They appear here after their first order.</EmptyState>
        ) : (
          <Table head={["Customer", "Orders", "Spent", ""]}>
            {customers.map((c) => (
              <tr key={c.id}>
                <td><span className="font-semibold">{c.name}</span><a href={`tel:${c.phone}`} className="block py-1 text-xs text-stone-500 hover:underline">{c.phone}</a></td>
                <td className="tabular-nums"><Link href={`/${store.slug}/orders?q=${c.phone}`} className="inline-block px-2 py-1 text-brand-700 hover:underline">{c.orders}</Link></td>
                <td className="font-medium tabular-nums">{formatPaise(c.spentPaise)}</td>
                <td className="text-right">
                  {c.hasAccount && <PasswordLink storeSlug={store.slug} phone={c.phone} name={c.name} shopName={store.name} />}
                  <a href={whatsappUrl(c.phone, `Hello ${c.name}, this is ${store.name}.`)} target="_blank" rel="noreferrer" className={buttonClasses("ghost")}>WhatsApp</a></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {nextCursor && <Link href={`?${new URLSearchParams({ ...(q && { q: String(q) }), cursor: nextCursor })}`} className={buttonClasses("secondary")}>Next page</Link>}
      {waiting.length > 0 && (
        <Card flush title="Signed up, not ordered yet">
          <Table head={["Name", ""]}>
            {waiting.map((a) => (
              <tr key={a.id}>
                <td><span className="font-semibold">{a.name}</span><a href={`tel:${a.phone}`} className="block py-1 text-xs text-stone-500 hover:underline">{a.phone}</a></td>
                <td className="text-right"><PasswordLink storeSlug={store.slug} phone={a.phone} name={a.name} shopName={store.name} /></td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
