import { getLimits, listCategories } from "@fashionos/core";
import { Card, CategoryIcon, EmptyState, Field, PageHeader } from "@fashionos/ui";
import { createCategoryAction, deleteCategoryAction } from "@/app/catalogue-actions";
import { ActionForm } from "@/components/action-form";
import { requireShopPage } from "@/lib/shop";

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
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <span>
                    <span className="block font-semibold">{c.name}</span>
                    <span className="text-sm text-stone-500">{c._count.products} {c._count.products === 1 ? "product" : "products"}</span>
                  </span>
                  <ActionForm action={deleteCategoryAction.bind(null, store.slug, c.id)} submit="Delete" variant="danger"
                    confirm={`Delete "${c.name}"? Its products are kept.`} className="text-right" />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="New category">
          <ActionForm action={createCategoryAction.bind(null, store.slug)} submit="Add category" resetOnSave>
            <Field label="Category name" name="name" required minLength={2} maxLength={60} placeholder="Sarees" />
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
