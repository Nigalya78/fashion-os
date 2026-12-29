import { formatPaise, listProducts } from "@fashionos/core";
import { Badge, buttonClasses, Card, EmptyState, PageHeader, PlusIcon, ProductIcon, Table } from "@fashionos/ui";
import Link from "next/link";
import { requireShopPage } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ cursor?: string }> };

const statuses = { ACTIVE: ["On sale", "green"], DRAFT: ["Draft", "amber"], ARCHIVED: ["Archived", "neutral"] } as const;

export default async function Products({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { products, nextCursor } = await listProducts(store.id, { cursor: (await searchParams).cursor });
  const add = <Link href={`/${store.slug}/products/new`} className={buttonClasses()}><PlusIcon className="h-4 w-4" /> Add product</Link>;
  return (
    <>
      <PageHeader title="Products" description="Everything you sell, newest first." actions={add} />
      <Card flush>
        {products.length === 0 ? (
          <EmptyState icon={<ProductIcon />} title="No products yet" action={add}>Add your first item with its price, sizes and stock.</EmptyState>
        ) : (
          <Table className="max-sm:[&_td]:!px-3 max-sm:[&_th]:!px-3 max-sm:[&_th:nth-child(2)]:hidden max-sm:[&_th:nth-child(3)]:hidden" head={["Product", "Status", "Category", "Stock", <span key="p" className="block text-right">Price from</span>]}>
            {products.map((p) => {
              const stock = p.variants.reduce((sum, v) => sum + v.stock, 0);
              const [label, tone] = statuses[p.status];
              return (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td>
                    <Link href={`/${store.slug}/products/${p.id}`} className="flex items-center gap-3 font-semibold hover:text-brand-700">
                      <span aria-hidden className="flex h-12 w-10 flex-none max-sm:hidden items-center justify-center rounded-md bg-brand-50 font-display text-lg text-brand-700">
                        {Array.from(p.title)[0]}
                      </span>
                      <span>
                        {p.title}
                        {p.status !== "ACTIVE" && <span className="block text-xs font-normal text-stone-500 sm:hidden">{label}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap max-sm:hidden"><Badge tone={tone}>{label}</Badge></td>
                  <td className="text-stone-500 max-sm:hidden">{p.category?.name ?? "None"}</td>
                  <td>{stock === 0 ? <Badge tone="red">Sold out</Badge> : <span className="tabular-nums">{stock}</span>}</td>
                  <td className="text-right font-medium tabular-nums">{p.variants[0] && formatPaise(p.variants[0].pricePaise)}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
      {nextCursor && <Link href={`?cursor=${nextCursor}`} className={buttonClasses("secondary")}>Next page</Link>}
    </>
  );
}
