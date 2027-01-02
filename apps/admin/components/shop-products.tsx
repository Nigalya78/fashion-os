import { formatPaise, listProducts, shopUrl } from "@fashionos/core";
import { Badge, Card, EmptyState, Field, ProductIcon, Table } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import { freeProductAction, holdProductAction } from "@/app/actions";
import { Pager, SearchBar } from "@/components/list-controls";

const states = { ACTIVE: ["green", "On sale"], DRAFT: ["neutral", "Draft"], ARCHIVED: ["neutral", "Archived"] } as const;

/** What a shop sells, to look into a complaint. Staff can take a product off sale, not change it. */
export async function ShopProducts({ shop, q, cursor }: { shop: { id: string; name: string; slug: string; domain: string }; q: string; cursor?: string }) {
  const { products, nextCursor } = await listProducts(shop.id, { search: q, cursor });
  return (
    <Card flush>
      <SearchBar q={q} placeholder="Product name or code"><input type="hidden" name="tab" value="products" /></SearchBar>
      {products.length === 0 ? <EmptyState icon={<ProductIcon />} title="No products found" /> : (
        <Table head={["Product", "Price", "State", <span key="a" className="sr-only">Change</span>]}>
          {products.map((p) => (
            <tr key={p.id}>
              <td>
                {p.status === "ACTIVE" ? <a href={`${shopUrl(shop.slug, shop.domain)}/p/${p.slug}`} target="_blank" rel="noreferrer" className="inline-block py-1 font-semibold text-brand-700 hover:underline">{p.title}</a> : <span className="font-semibold">{p.title}</span>}
                <span className="block text-xs text-stone-500">{p.code}{p.category && `, ${p.category.name}`}</span>
              </td>
              <td className="whitespace-nowrap tabular-nums">{formatPaise(p.minPricePaise)}</td>
              <td>{p.blockedReason ? <><Badge tone="red">Taken off sale</Badge><span className="mt-1 block text-xs text-stone-500">{p.blockedReason}</span></> : <Badge tone={states[p.status][0]}>{states[p.status][1]}</Badge>}</td>
              <td>
                {p.blockedReason ? <ActionForm action={freeProductAction.bind(null, shop.id, p.id)} submit="Allow it again" variant="secondary" quiet confirm={`Allow ${p.title} again? It stays a draft until the seller puts it on sale.`} /> : (
                  <details className="text-sm">
                    <summary className="cursor-pointer whitespace-nowrap py-1 font-semibold text-stone-600">Take off sale</summary>
                    <ActionForm action={holdProductAction.bind(null, shop.id, p.id)} submit="Take off sale" variant="danger" quiet className="mt-2 space-y-3" confirm={`Take ${p.title} off sale? ${shop.name} sees your reason and cannot sell it until you allow it.`}>
                      <Field label="Why, for the seller" name="reason" required maxLength={200} placeholder="The photos belong to another brand." />
                    </ActionForm>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <Pager path={`/shops/${shop.id}`} query={{ tab: "products", q }} paged={!!cursor} next={nextCursor ?? undefined} />
    </Card>
  );
}
