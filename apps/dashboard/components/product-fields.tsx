import { PRICE_PATTERN } from "@fashionos/core/validation";
import { Card, Field, Select, TextArea } from "@fashionos/ui";
import type { ReactNode } from "react";
import { SizeChartFields } from "./size-chart";

/** A colour input cannot be empty, so this grey stands for "not picked". Core drops it. */
const NO_SWATCH = "#d6d3d1";

interface Product {
  title: string;
  description: string;
  categoryId: string | null;
  status: string;
  attributes: unknown;
  sizeChart: unknown;
}

/** Main column: what the item is. Side column: where it shows. */
export function ProductFields({ categories, product, children }: {
  categories: { id: string; name: string }[]; product?: Product; children?: ReactNode;
}) {
  const extra = (product?.attributes ?? {}) as Record<string, string>;
  const attribute = (label: string, name: string, placeholder: string, maxLength = 60) => (
    <Field label={label} name={name} maxLength={maxLength} placeholder={placeholder} defaultValue={extra[name]} />
  );
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1fr_19rem]">
      <div className="min-w-0 space-y-6">
        <Card title="Product information">
          <div className="space-y-4">
            <Field label="Product name" name="title" required minLength={2} maxLength={120} placeholder="Floral print Anarkali kurti" defaultValue={product?.title} />
            <TextArea label="Description" name="description" rows={4} maxLength={2000} defaultValue={product?.description} />
          </div>
        </Card>
        <Card title="Fabric and fit" description="Shown on the product page. Leave blank what does not apply.">
          <div className="grid gap-4 sm:grid-cols-2">
            {attribute("Fabric", "fabric", "Cotton, silk, georgette")}
            {attribute("Occasion", "occasion", "Casual, festive, wedding")}
            {attribute("Fit", "fit", "Regular, straight, A-line")}
            {attribute("Neck", "neck", "Round, V neck")}
            {attribute("Sleeve", "sleeve", "Sleeveless, three-quarter")}
            {attribute("Wash care", "washCare", "Hand wash cold", 200)}
          </div>
        </Card>
        {children}
        <Card title="Size chart" description="Optional. Measurements in inches.">
          <SizeChartFields initial={product?.sizeChart as never} />
        </Card>
      </div>
      <div className="space-y-6 xl:sticky xl:top-6">
        <Card title="Organise">
          <div className="space-y-4">
            <Select label="Status" name="status" defaultValue={product?.status ?? "ACTIVE"}>
              <option value="ACTIVE">On sale: shoppers can see it</option>
              <option value="DRAFT">Draft: hidden</option>
              <option value="ARCHIVED">Archived: hidden, not counted in your plan</option>
            </Select>
            <Select label="Category" name="categoryId" defaultValue={product?.categoryId ?? ""}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function VariantFields({ variant }: {
  variant: { sku: string; size: string; colour: string; colourHex: string; pricePaise: number; mrpPaise: number | null; stock: number };
}) {
  const price = { inputMode: "decimal" as const, pattern: PRICE_PATTERN, title: "A price such as 1299 or 1299.50" };
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <input type="hidden" name="previousStock" value={variant.stock} />
      <Field label="Size" name="size" maxLength={30} defaultValue={variant.size} />
      <Field label="Colour" name="colour" maxLength={30} defaultValue={variant.colour} />
      <Field label="Swatch" name="colourHex" type="color" defaultValue={variant.colourHex || NO_SWATCH}
        className="mt-1.5 block h-[42px] w-full cursor-pointer rounded-lg border border-stone-300 bg-white p-1.5 shadow-sm" />
      <Field label="SKU" name="sku" required maxLength={60} defaultValue={variant.sku} />
      <Field label="Selling price (₹)" name="price" required {...price} defaultValue={variant.pricePaise / 100} />
      <Field label="MRP (₹)" name="mrp" {...price} defaultValue={variant.mrpPaise ? variant.mrpPaise / 100 : ""} />
      <Field label="Stock" name="stock" type="number" min={0} max={1_000_000} step={1} required defaultValue={variant.stock} />
    </div>
  );
}
