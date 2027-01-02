"use client";

import { Card, Field, Select, TextArea } from "@fashionos/ui";
import { useState, type ReactNode } from "react";
import { Optional } from "./optional";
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

/** What every product needs, then the rest in one closed part. */
export function ProductFields({ categories, product, photos, children }: {
  categories: { id: string; name: string }[]; product?: Product; photos?: ReactNode; children?: ReactNode;
}) {
  const extra = (product?.attributes ?? {}) as Record<string, string>;
  const [category, setCategory] = useState(product?.categoryId ?? "");
  const attribute = (label: string, name: string, placeholder: string, maxLength = 60) => (
    <Field label={label} name={name} maxLength={maxLength} placeholder={placeholder} defaultValue={extra[name]} />
  );
  const chart = (product?.sizeChart ?? []) as never[];
  // Open only for a product that already says something here.
  const described = Object.values(extra).some(Boolean) || chart.length > 0;
  return (
    <div className="min-w-0 space-y-6">
      <Card title="Product">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Product name" name="title" required minLength={2} maxLength={120} placeholder="Floral print Anarkali kurti" defaultValue={product?.title} /></div>
          <div className="space-y-4">
            <Select label="Category" name="categoryId" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="new">+ New category…</option>
            </Select>
            {category === "new" && <Field label="New category name" name="newCategory" required minLength={2} maxLength={60} placeholder="Sarees" autoFocus />}
          </div>
          <Select label="Status" name="status" defaultValue={product?.status ?? "ACTIVE"}>
            <option value="ACTIVE">On sale</option>
            <option value="DRAFT">Draft, hidden</option>
            <option value="ARCHIVED">Archived, hidden</option>
          </Select>
          <div className="sm:col-span-2"><TextArea label="Description (optional)" name="description" rows={3} maxLength={2000} defaultValue={product?.description} /></div>
        </div>
      </Card>
      {photos}
      {children}
      {/* The add form's builder sends this; the edit form keeps what is saved. */}
      {product && <input type="hidden" name="optionName" value={product.optionName} />}
      <Optional title="More details" hint="Code, fabric, fit and size chart" open={described}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product code" name="code" maxLength={30} placeholder="Made for you if left empty" autoCapitalize="characters" defaultValue={product?.code} />
          {attribute("Fabric", "fabric", "Cotton, silk, georgette")}
          {attribute("Occasion", "occasion", "Casual, festive, wedding")}
          {attribute("Fit", "fit", "Regular, straight, A-line")}
          {attribute("Neck", "neck", "Round, V neck")}
          {attribute("Sleeve", "sleeve", "Sleeveless, three-quarter")}
          <div className="sm:col-span-2">{attribute("Wash care", "washCare", "Hand wash cold", 200)}</div>
        </div>
        <h3 className="mb-3 mt-6 text-sm font-medium text-stone-700">Size chart, in inches</h3>
        <SizeChartFields initial={chart} />
      </Optional>
    </div>
  );
}
