import { PRICE_PATTERN } from "@fashionos/core/validation";
import { Field, Select, TextArea } from "@fashionos/ui";

interface Product {
  title: string;
  description: string;
  categoryId: string | null;
  status: string;
  attributes: unknown;
}

export function ProductFields({ categories, product }: { categories: { id: string; name: string }[]; product?: Product }) {
  const extra = (product?.attributes ?? {}) as Record<string, string>;
  return (
    <>
      <Field label="Product name" name="title" required minLength={2} maxLength={120} defaultValue={product?.title} />
      <TextArea label="Description" name="description" rows={4} maxLength={2000} defaultValue={product?.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Category" name="categoryId" defaultValue={product?.categoryId ?? ""}>
          <option value="">No category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select label="Status" name="status" defaultValue={product?.status ?? "ACTIVE"}>
          <option value="ACTIVE">On sale: shoppers can see it</option>
          <option value="DRAFT">Draft: hidden</option>
          <option value="ARCHIVED">Archived: hidden, not counted in your plan</option>
        </Select>
        <Field label="Fabric" name="fabric" maxLength={60} defaultValue={extra.fabric} />
        <Field label="Occasion" name="occasion" maxLength={60} defaultValue={extra.occasion} />
        <Field label="Neck" name="neck" maxLength={60} defaultValue={extra.neck} />
        <Field label="Sleeve" name="sleeve" maxLength={60} defaultValue={extra.sleeve} />
      </div>
    </>
  );
}

export function VariantFields({ variant }: { variant?: { sku: string; size: string; colour: string; pricePaise: number; stock: number } }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {variant && <input type="hidden" name="previousStock" value={variant.stock} />}
      <Field label="Size" name="size" maxLength={30} defaultValue={variant?.size} />
      <Field label="Colour" name="colour" maxLength={30} defaultValue={variant?.colour} />
      <Field label="SKU (your item code)" name="sku" required maxLength={60} defaultValue={variant?.sku} />
      <Field label="Price (₹)" name="price" required inputMode="decimal" pattern={PRICE_PATTERN} title="A price such as 1299 or 1299.50" defaultValue={variant && variant.pricePaise / 100} />
      <Field label="Stock" name="stock" type="number" min={0} max={1_000_000} step={1} required defaultValue={variant?.stock ?? 1} />
    </div>
  );
}
