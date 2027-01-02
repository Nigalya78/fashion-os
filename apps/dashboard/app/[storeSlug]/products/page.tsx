import { formatPaise, listCategories, listProducts, mediaUrl, variantCount } from "@fashionos/core";
import { Badge, Button, buttonClasses, Card, controlClasses, EmptyState, PageHeader, PlusIcon, ProductIcon, Table } from "@fashionos/ui";
import Link from "next/link";
import { deleteProductAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { deleteQuestion } from "@/lib/delete-question";
import { requireShopPage } from "@/lib/shop";

type Filters = { q?: string; category?: string; status?: string; stock?: string; cursor?: string };
type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<Filters> };

const statuses = { ACTIVE: ["On sale", "green"], DRAFT: ["Draft", "amber"], ARCHIVED: ["Archived", "neutral"] } as const;

export default async function Products({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { q = "", category = "", status = "", stock: level = "", cursor } = await searchParams;
  const [{ products, nextCursor }, categories] = await Promise.all([
    listProducts(store.id, { cursor, search: String(q), categoryId: category, status, stock: level }),
    listCategories(store.id),
  ]);
  const filtered = Boolean(q || category || status || level);
  const add = <Link href={`/${store.slug}/products/new`} className={buttonClasses()}><PlusIcon className="h-4 w-4" /> Add product</Link>;
  const next = new URLSearchParams(Object.entries({ q: String(q), category, status, stock: level, cursor: nextCursor ?? "" }).filter(([, v]) => v));
  const control = `${controlClasses} !mt-0 sm:!w-auto`;
  return (
    <>
      <PageHeader title="Products" description="Everything you sell, newest first." actions={<div className="flex flex-wrap gap-2"><Link href={`/${store.slug}/products/import`} className={buttonClasses("secondary")}>Add many</Link>{add}</div>} />
      <form className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="search">
        <input type="search" name="q" defaultValue={q} maxLength={60} aria-label="Search by name or code" placeholder="Search by name or code" className={`${control} col-span-2 flex-1 sm:max-xl:basis-full`} />
        <select name="category" defaultValue={category} aria-label="Category" className={control}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="status" defaultValue={status} aria-label="Status" className={control}>
          <option value="">All statuses</option>
          {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select name="stock" defaultValue={level} aria-label="Stock" className={control}>
          <option value="">Any stock</option>
          <option value="low">Running low</option>
          <option value="out">Something sold out</option>
        </select>
        <Button type="submit" variant="secondary">Filter</Button>
        {filtered && <Link href={`/${store.slug}/products`} className={buttonClasses("ghost", "max-sm:col-span-2")}>Clear</Link>}
      </form>
      <Card flush>
        {products.length === 0 ? (
          filtered ? <EmptyState icon={<ProductIcon />} title="No products match">Try another name, category or status.</EmptyState>
            : <EmptyState icon={<ProductIcon />} title="No products yet" action={add}>Add your first item with its price, sizes and stock, or <Link href={`/${store.slug}/products/import`} className="font-semibold text-brand-700 underline">add many from Excel</Link>.</EmptyState>
        ) : (
          <Table amounts={5} spare={[2, 3]} head={["Product", "Status", "Category", "Options", "Stock", "Price from", <span key="a" className="sr-only">Edit or delete</span>]}>
            {products.map((p) => {
              const stock = p.variants.reduce((sum, v) => sum + v.stock, 0);
              const [label, tone] = statuses[p.status];
              const swatch = p.variants.find((v) => v.colourHex)?.colourHex;
              return (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td>
                    <Link href={`/${store.slug}/products/${p.id}`} className="flex items-center gap-3 font-semibold hover:text-brand-700">
                      {p.images[0] ? <img src={mediaUrl(p.images[0].key, true)} alt="" className="h-12 w-10 flex-none rounded-md object-cover" /> : <span aria-hidden className="flex h-12 w-10 flex-none items-center justify-center rounded-md bg-brand-50 font-display text-lg text-brand-700"
                        style={swatch ? { boxShadow: `inset 0 -6px 0 ${swatch}` } : undefined}>
                        {Array.from(p.title)[0]}
                      </span>}
                      <span>
                        {p.title}
                        <span className="block text-xs font-normal text-stone-500">{p.code}{p.category && <span className="xl:hidden"> · {p.category.name}</span>}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{p.blockedReason ? <Badge tone="red">Taken off sale</Badge> : <Badge tone={tone}>{label}</Badge>}</td>
                  <td className="stack-skip text-stone-500 max-xl:hidden">{p.category?.name ?? "None"}</td>
                  <td className="stack-skip whitespace-nowrap text-stone-500 max-xl:hidden">
                    {[
                      variantCount(p.variants) > 1 && `${variantCount(p.variants)} variants`,
                      p.variants.some((v) => v.size) && `${new Set(p.variants.map((v) => v.size)).size} sizes`,
                    ].filter(Boolean).join(", ") || "One"}
                  </td>
                  <td>{stock === 0 ? <Badge tone="red">Sold out</Badge> : <span className="tabular-nums">{stock}</span>}</td>
                  <td className="text-right font-medium tabular-nums">{p.variants[0] && formatPaise(p.variants[0].pricePaise)}</td>
                  <td>
                    <div className="flex items-start justify-end gap-1">
                      <Link href={`/${store.slug}/products/${p.id}`} aria-label={`Edit ${p.title}`} className={buttonClasses("secondary")}>Edit</Link>
                      <ActionForm action={deleteProductAction.bind(null, store.slug, p.id, "list")} submit="Delete" variant="danger" confirm={deleteQuestion(p.title)} quiet />
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
      {nextCursor && <Link href={`?${next}`} className={buttonClasses("secondary")}>Next page</Link>}
    </>
  );
}
