"use client";

import { Card, Field, Select, TextArea } from "@fashionos/ui";
import { useState, type ReactNode } from "react";
import { SizeChartFields } from "./size-chart";

interface Product {
  title: string;
  code: string;
  description: string;
  categoryId: string | null;
  status: string;
  attributes: unknown;
  sizeChart: unknown;
  optionName: string;
}

/** A card that stays closed until wanted, so the form looks as short as it is. */
function Optional({ title, hint, open, children }: { title: string; hint: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rounded-xl border border-stone-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-5 py-4 font-semibold text-stone-900">
        {title} <span className="ml-1 text-sm font-normal text-stone-500">{hint}</span>
      </summary>
      <div className="border-t border-stone-100 p-5">{children}</div>
    </details>
  );
}

/** Main column: what the item is. Side column: where it shows. */
export function ProductFields({ categories, product, photos, children }: {
  categories: { id: string; name: string }[]; product?: Product; photos?: ReactNode; children?: ReactNode;
}) {
  const extra = (product?.attributes ?? {}) as Record<string, string>;
  const [category, setCategory] = useState(product?.categoryId ?? "");
  const attribute = (label: string, name: string, placeholder: string, maxLength = 60) => (
    <Field label={label} name={name} maxLength={maxLength} placeholder={placeholder} defaultValue={extra[name]} />
  );
  const chart = (product?.sizeChart ?? []) as never[];
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1fr_19rem]">
      <div className="min-w-0 space-y-6">
        <Card title="Product">
          <div className="space-y-4">
            <Field label="Product name" name="title" required minLength={2} maxLength={120} placeholder="Floral print Anarkali kurti" defaultValue={product?.title} />
            <Field label="Product code" name="code" maxLength={30} placeholder="Automatic, or your own such as KRT-001" autoCapitalize="characters"
              hint="Shoppers can search for this. Leave it blank and one is made for you." defaultValue={product?.code} />
            <TextArea label="Description" name="description" rows={3} maxLength={2000} defaultValue={product?.description} />
          </div>
        </Card>
        {photos}
        {children}
        {/* The add form's builder sends this; the edit form keeps what is saved. */}
        {product && <input type="hidden" name="optionName" value={product.optionName} />}
        <Optional title="Fabric and fit" hint="Optional" open={Object.values(extra).some(Boolean)}>
          <div className="grid gap-4 sm:grid-cols-2">
            {attribute("Fabric", "fabric", "Cotton, silk, georgette")}
            {attribute("Occasion", "occasion", "Casual, festive, wedding")}
            {attribute("Fit", "fit", "Regular, straight, A-line")}
            {attribute("Neck", "neck", "Round, V neck")}
            {attribute("Sleeve", "sleeve", "Sleeveless, three-quarter")}
            {attribute("Wash care", "washCare", "Hand wash cold", 200)}
          </div>
        </Optional>
        <Optional title="Size chart" hint="Optional, in inches" open={chart.length > 0}>
          <SizeChartFields initial={chart} />
        </Optional>
      </div>
      <div className="space-y-6 xl:sticky xl:top-6">
        <Card title="Organise">
          <div className="space-y-4">
            <Select label="Status" name="status" defaultValue={product?.status ?? "ACTIVE"}>
              <option value="ACTIVE">On sale: shoppers can see it</option>
              <option value="DRAFT">Draft: hidden</option>
              <option value="ARCHIVED">Archived: hidden, not counted in your plan</option>
            </Select>
            <Select label="Category" name="categoryId" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="new">+ New category…</option>
            </Select>
            {category === "new" && <Field label="New category name" name="newCategory" required minLength={2} maxLength={60} placeholder="Sarees" autoFocus />}
          </div>
        </Card>
      </div>
    </div>
  );
}
