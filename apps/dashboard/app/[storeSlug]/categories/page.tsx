import { getLimits, listCategories, mediaUrl } from "@fashionos/core";
import { Badge, Card, CategoryIcon, EmptyState, Field, PageHeader, TextArea } from "@fashionos/ui";
import { createCategoryAction, deleteCategoryAction, moveCategoryAction, updateCategoryAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { CategoryPhoto } from "@/components/photos";
import { requireShopPage } from "@/lib/shop";

function CategoryFields({ category }: { category?: { name: string; description: string; isVisible: boolean } }) {
  return (
    <>
      <Field label="Category name" name="name" required minLength={2} maxLength={60} placeholder="Sarees" defaultValue={category?.name} />
      <TextArea label="Description" name="description" rows={2} maxLength={300} defaultValue={category?.description} />
      <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
        <input type="checkbox" name="isVisible" defaultChecked={category?.isVisible ?? true} className="h-4 w-4 accent-brand-600" />
        Show in the shop menu
      </label>
    </>
  );
}

export default async function Categories({ params }: { params: Promise<{ storeSlug: string }> }) {
  const store = await requireShopPage(params);
  const categories = await listCategories(store.id);
  return (
    <>
      <PageHeader title="Categories" description={`Group products so shoppers can browse, such as Sarees or Kurtis. ${categories.length} of ${getLimits(store).categories} used.`} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card flush>
          {categories.length === 0 ? (
            <EmptyState icon={<CategoryIcon />} title="No categories yet">Add one and it appears in your shop&apos;s menu.</EmptyState>
          ) : (
            <ul className="divide-y divide-stone-100">
              {categories.map((c, index) => (
                <li key={c.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    {c.imageKey && <img src={mediaUrl(c.imageKey, true)} alt="" className="h-16 w-14 flex-none rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.name} {!c.isVisible && <Badge>Hidden</Badge>}</p>
                      <p className="text-sm text-stone-500">/c/{c.slug} · {c._count.products} {c._count.products === 1 ? "product" : "products"}</p>
                      {c.description && <p className="mt-1 text-sm text-stone-600">{c.description}</p>}
                    </div>
                    <div className="flex gap-1">
                      {index > 0 && <ActionForm action={moveCategoryAction.bind(null, store.slug, c.id, "up")} submit="↑ Up" variant="ghost" quiet />}
                      {index < categories.length - 1 && <ActionForm action={moveCategoryAction.bind(null, store.slug, c.id, "down")} submit="↓ Down" variant="ghost" quiet />}
                    </div>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-medium text-brand-700">Edit</summary>
                    <div className="mt-3"><CategoryPhoto storeSlug={store.slug} categoryId={c.id} hasPhoto={!!c.imageKey} /></div>
                    <ActionForm action={updateCategoryAction.bind(null, store.slug, c.id)} submit="Save" variant="secondary" className="mt-3 max-w-md space-y-3">
                      <CategoryFields category={c} />
                    </ActionForm>
                    <ActionForm action={deleteCategoryAction.bind(null, store.slug, c.id)} submit="Delete category" variant="danger"
                      confirm={`Delete "${c.name}"? Its products are kept.`} className="mt-2" />
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="New category">
          <ActionForm action={createCategoryAction.bind(null, store.slug)} submit="Add category" resetOnSave>
            <CategoryFields />
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
