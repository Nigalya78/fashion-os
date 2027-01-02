import { getLimits, listCategories, mediaUrl } from "@fashionos/core";
import { Badge, buttonClasses, Card, CategoryIcon, EmptyState, PageHeader } from "@fashionos/ui";
import { deleteCategoryAction, moveCategoryAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { CategoryEditor } from "@/components/category-form";
import { requireShopPage, shopUrl } from "@/lib/shop";

/** Keeps the room of a button that the first or last row does not have, so the others stay in line. */
const Gap = ({ children }: { children: string }) => <span aria-hidden className={buttonClasses("ghost", "invisible max-sm:hidden")}>{children}</span>;

export default async function Categories({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const categories = await listCategories(store.id);
  return (
    <>
      <PageHeader title="Categories" description={`Group products so shoppers can browse, such as Sarees or Kurtis. ${categories.length} of ${getLimits(store).categories} used.`} />
      <div className="space-y-3"><CategoryEditor storeSlug={store.slug} startOpen={categories.length === 0} /></div>
      <Card flush>
        {categories.length === 0 ? (
          <EmptyState icon={<CategoryIcon />} title="No categories yet">Add one above and it appears in your shop.</EmptyState>
        ) : (
          <ul className="divide-y divide-stone-100">
            {categories.map((c, index) => (
              <li key={c.id} className="flex flex-wrap items-start gap-x-1 gap-y-3 px-5 py-4">
                <div className="flex min-w-0 flex-1 basis-full items-start gap-4 sm:basis-60">
                  {c.imageKey
                    ? <img src={mediaUrl(c.imageKey, true)} alt="" className="h-20 w-16 flex-none rounded-lg object-cover" />
                    : <span aria-hidden className="flex h-20 w-16 flex-none items-center justify-center rounded-lg bg-stone-100 text-stone-400"><CategoryIcon /></span>}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.name} {!c.isVisible && <Badge>Hidden</Badge>}</p>
                    {c._count.products > 0
                      ? <p className="text-sm text-stone-500">{c._count.products} {c._count.products === 1 ? "product" : "products"}</p>
                      : <p className="text-sm text-amber-800">No products yet. Choose this category when you add or edit a product.</p>}
                    {c.description && <p className="mt-1 text-sm text-stone-600">{c.description}</p>}
                    {c.isVisible && <a href={`${shopUrl(store.slug, store.domain)}/c/${encodeURIComponent(c.slug)}`} target="_blank" rel="noreferrer" className="inline-block py-1 text-sm font-medium text-brand-700 hover:underline">See it in your shop</a>}
                  </div>
                </div>
                <CategoryEditor storeSlug={store.slug}
                  category={{ id: c.id, name: c.name, description: c.description, isVisible: c.isVisible, image: c.imageKey && mediaUrl(c.imageKey, true) }} />
                <div className="flex flex-wrap gap-1">
                    {index === 0 ? <Gap>↑ Up</Gap> : <ActionForm action={moveCategoryAction.bind(null, store.slug, c.id, "up")} submit="↑ Up" variant="ghost" quiet />}
                    {index === categories.length - 1 ? <Gap>↓ Down</Gap> : <ActionForm action={moveCategoryAction.bind(null, store.slug, c.id, "down")} submit="↓ Down" variant="ghost" quiet />}
                    <ActionForm action={deleteCategoryAction.bind(null, store.slug, c.id)} submit="Delete" variant="danger" confirm={`Delete "${c.name}"? Its products are kept.`} quiet />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
