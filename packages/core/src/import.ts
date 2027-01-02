import { withStore, type Tx } from "@fashionos/db";
import { CatalogueError, catalogueRules as rules, slugify, type Shop } from "./catalogue";
import { getLimits } from "./plans";
import { swatchFor } from "./swatches";

// Many products at once, from a file or from cells pasted out of Excel or Google Sheets.
// One line for each size or colour; lines with the same name make one product.

export const MAX_IMPORT_PRODUCTS = 500;
const MAX_LINES = 3000;
const MAX_TEXT = 2_000_000;

/** What each column may be called, in any case. The first is the one in our example. */
const columns = {
  title: ["name", "product", "product name", "title", "item", "item name"],
  price: ["price", "selling price", "sale price", "rate"],
  mrp: ["mrp"],
  stock: ["stock", "quantity", "qty"],
  size: ["size", "sizes"],
  colour: ["colour", "color", "colours", "colors"],
  category: ["category"],
  description: ["description", "details"],
  fabric: ["fabric", "material"],
  code: ["code", "product code", "style code"],
  sku: ["sku"],
} as const;
type Column = keyof typeof columns;

export const importExample = [
  ["Name", "Price", "MRP", "Stock", "Size", "Colour", "Category", "Description", "Fabric", "Code"],
  ["Anarkali kurti", "1499", "1999", "5", "S", "Maroon", "Kurtis", "Flared, with a soft lining", "Cotton", "AK-1"],
  ["Anarkali kurti", "1499", "1999", "8", "M", "Maroon", "", "", "", ""],
  ["Anarkali kurti", "1599", "1999", "3", "L", "Navy", "", "", "", ""],
  ["Silk dupatta", "699", "", "10", "", "", "Dupattas", "", "Silk", ""],
].map((row) => row.map((cell) => (cell.includes(",") ? `"${cell}"` : cell)).join(",")).join("\r\n");

/** Rows of cells. Commas, semicolons or tabs, whichever the first line uses. */
export function readSheet(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const first = body.slice(0, (body.search(/[\r\n]/) + 1 || body.length + 1) - 1);
  const count = (mark: string) => first.split(mark).length;
  const mark = ["\t", ";", ","].reduce((best, m) => (count(m) > count(best) ? m : best));
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell.trim());
  return rows;
}

type Line = Record<Column, string> & { line: number };
interface Draft { line: number; details: Record<string, string>; category: string; variants: ReturnType<typeof rules.toVariant>["data"][] }

export interface ImportCheck {
  /** Ready to add. */
  products: { title: string; options: number; category: string }[];
  /** Names already in the shop, which are left as they are. */
  skipped: string[];
  newCategories: string[];
  errors: { line: number; message: string }[];
}

/** Reads the lines, collecting every mistake instead of stopping at the first. */
function readDrafts(text: string) {
  if (!text.trim()) throw new CatalogueError("Choose a file, or paste your products");
  if (text.startsWith("PK\u0003")) throw new CatalogueError("That is an Excel file. In Excel, copy the cells and paste them here, or save it as “CSV UTF-8”.");
  if (text.length > MAX_TEXT) throw new CatalogueError("That file is too large. Split it into smaller ones.");
  const [head, ...rows] = readSheet(text);
  const at = {} as Record<Column, number>;
  const names = head!.map((name) => name.toLowerCase().replace(/[*:]/g, "").replace(/\s*\(.*\)$/, "").trim());
  for (const [column, called] of Object.entries(columns)) at[column as Column] = names.findIndex((n) => (called as readonly string[]).includes(n));
  const missing = (["title", "price", "stock"] as const).filter((c) => at[c] < 0).map((c) => columns[c][0]);
  if (missing.length) throw new CatalogueError(`The first line must name the columns. Missing: ${missing.join(", ")}.`);
  if (rows.length > MAX_LINES) throw new CatalogueError(`Add at most ${MAX_LINES} lines at a time`);

  const errors: ImportCheck["errors"] = [];
  const attempt = <T>(line: number, work: () => T): T | undefined => {
    try {
      return work();
    } catch (error) {
      if (!(error instanceof CatalogueError)) throw error;
      errors.push({ line, message: error.message });
    }
  };

  // Lines that belong together. A blank name carries on with the product above.
  const groups: Line[][] = [];
  const byName = new Map<string, Line[]>();
  for (const [index, cells] of rows.entries()) {
    if (cells.every((c) => !c)) continue;
    const line = { line: index + 2 } as Line;
    for (const column of Object.keys(columns) as Column[]) line[column] = at[column] < 0 ? "" : (cells[at[column]] ?? "");
    const name = line.title.toLowerCase();
    let group = name ? byName.get(name) : groups.at(-1);
    // The same name with another code is another product.
    if (group && line.code && group[0]!.code && line.code.toUpperCase() !== group[0]!.code.toUpperCase()) group = groups.find((g) => g[0]!.title.toLowerCase() === (name || group![0]!.title.toLowerCase()) && g[0]!.code.toUpperCase() === line.code.toUpperCase());
    if (!group) {
      if (!name) { errors.push({ line: line.line, message: "Enter a product name" }); continue; }
      groups.push((group = []));
      byName.set(name, group);
    }
    group.push(line);
  }
  if (!groups.length && !errors.length) throw new CatalogueError("There are no products under the first line");
  if (groups.length > MAX_IMPORT_PRODUCTS) throw new CatalogueError(`Add at most ${MAX_IMPORT_PRODUCTS} products at a time`);

  const drafts: Draft[] = [];
  const codes = new Set<string>(), skus = new Set<string>();
  for (const lines of groups) {
    const top = lines[0]!;
    // What describes the whole product may stand on any of its lines.
    const any = (column: Column) => lines.find((l) => l[column])?.[column] ?? "";
    const details = attempt(top.line, () => rules.parse(rules.productSchema, { title: top.title, description: any("description"), fabric: any("fabric"), code: any("code") }));
    const category = any("category");
    if (category) attempt(top.line, () => rules.parse(rules.categoryName, category));
    if (details?.code && codes.size === codes.add(details.code).size) errors.push({ line: top.line, message: `The code ${details.code} is used by two products` });

    const variants: Draft["variants"] = [];
    const seen = new Set<string>();
    for (const l of lines) {
      const list = (cell: string) => cell.split(",").map((v) => v.trim()).filter(Boolean);
      const money = (cell: string) => cell.replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/\/-$/, "");
      for (const colour of list(l.colour).length ? list(l.colour) : [""]) for (const size of list(l.size).length ? list(l.size) : [""]) {
        const made = attempt(l.line, () => rules.toVariant({ sku: l.sku, size, colour, colourHex: swatchFor(colour), price: money(l.price || any("price")), mrp: money(l.mrp), stock: l.stock.replaceAll(",", "") }))?.data;
        if (!made) break;
        const key = rules.variantKey(made);
        if (seen.has(key)) errors.push({ line: l.line, message: size || colour ? `${[size, colour].filter(Boolean).join(", ")} is listed twice for ${top.title}` : `${top.title} is listed twice. Give each line its own size or colour.` });
        else if (skus.has(made.sku)) errors.push({ line: l.line, message: `The SKU ${made.sku} is used twice` });
        seen.add(key);
        skus.add(made.sku);
        variants.push(made);
      }
    }
    if (details) drafts.push({ line: top.line, details: details as unknown as Record<string, string>, category, variants });
  }
  return { drafts, errors };
}

/** Compares the lines with what the shop has and what its plan allows. Call under the lock. */
async function compare(tx: Tx, shop: Shop, { drafts, errors }: ReturnType<typeof readDrafts>) {
  const limits = getLimits(shop);
  const existing = await tx.product.findMany({ select: { title: true, code: true, slug: true, status: true } });
  const categories = new Map((await tx.category.findMany({ select: { id: true, name: true } })).map((c) => [c.name.toLowerCase(), c.id]));
  const titles = new Set(existing.map((p) => p.title.toLowerCase())), codes = new Map(existing.filter((p) => p.code).map((p) => [p.code, p.title]));
  // With a code, the code decides; without one, the name does. So the same file can be sent twice.
  const known = (d: Draft) => (d.details.code ? codes.get(d.details.code)?.toLowerCase() === d.details.title!.toLowerCase() : titles.has(d.details.title!.toLowerCase()));
  const fresh = drafts.filter((d) => !known(d));
  const problems = [...errors];
  for (const d of fresh) {
    if (d.details.code && codes.has(d.details.code)) problems.push({ line: d.line, message: `${codes.get(d.details.code)} already has the code ${d.details.code}` });
    if (limits.variantsPerProduct !== -1 && d.variants.length > limits.variantsPerProduct) problems.push({ line: d.line, message: `Your plan allows ${limits.variantsPerProduct} sizes and colours per product` });
  }
  const used = new Set((await tx.variant.findMany({ where: { sku: { in: fresh.flatMap((d) => d.variants.map((v) => v.sku)) } }, select: { sku: true } })).map((v) => v.sku));
  for (const d of fresh) for (const v of d.variants) if (used.has(v.sku)) problems.push({ line: d.line, message: `The SKU ${v.sku} is already used in your shop` });

  const newCategories = [...new Map(fresh.filter((d) => d.category && !categories.has(d.category.toLowerCase())).map((d) => [d.category.toLowerCase(), d.category])).values()];
  const have = existing.filter((p) => p.status !== "ARCHIVED").length;
  if (limits.products !== -1 && have + fresh.length > limits.products) problems.push({ line: 0, message: `Your plan allows ${limits.products} products. You have ${have}, and this would add ${fresh.length}.` });
  if (limits.categories !== -1 && newCategories.length && categories.size + newCategories.length > limits.categories) problems.push({ line: 0, message: `Your plan allows ${limits.categories} categories. This needs ${newCategories.length} new ones.` });
  return { fresh, existing, categories, newCategories, problems: problems.sort((a, b) => a.line - b.line), skipped: drafts.filter(known).map((d) => d.details.title!) };
}

/** Says what a file would add, without adding it. */
export async function checkImport(shop: Shop, text: string): Promise<ImportCheck> {
  const read = readDrafts(text);
  const found = await withStore(shop.id, (tx) => compare(tx, shop, read));
  return {
    products: found.fresh.map((d) => ({ title: d.details.title!, options: d.variants.length, category: d.category })),
    skipped: found.skipped, newCategories: found.newCategories, errors: found.problems.slice(0, 30),
  };
}

/** Adds every product in the file, or none of them. Returns how many. */
export async function importProducts(shop: Shop, text: string, onSale: boolean): Promise<number> {
  const read = readDrafts(text);
  return withStore(shop.id, async (tx) => {
    await rules.lockCatalogue(tx, shop.id);
    const { fresh, existing, categories, newCategories, problems } = await compare(tx, shop, read);
    if (problems.length) throw new CatalogueError("Something changed since you checked. Check the file again.");
    if (!fresh.length) return 0;
    for (const name of newCategories) categories.set(name.toLowerCase(), (await rules.addCategory(tx, shop, name, { description: "", isVisible: true })).id);

    const slugs = new Set(existing.map((p) => p.slug)), codes = new Set([...existing.map((p) => p.code), ...fresh.map((d) => d.details.code!)]);
    let number = 1001 + existing.length;
    const now = Date.now();
    const rows = fresh.map((d, index) => {
      const base = slugify(d.details.title!);
      let slug = base;
      for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
      slugs.add(slug);
      let code = d.details.code!;
      while (!code || (!d.details.code && codes.has(code))) code = `P${number++}`;
      codes.add(code);
      const { title, description, fabric } = d.details;
      return {
        storeId: shop.id, title: title!, description: description!, slug, code, status: onSale ? ("ACTIVE" as const) : ("DRAFT" as const),
        categoryId: categories.get(d.category.toLowerCase()) ?? null,
        attributes: { fabric: fabric!, occasion: "", neck: "", sleeve: "", fit: "", washCare: "" },
        // Listed newest first, so the top of the file comes first in the shop.
        createdAt: new Date(now - index),
      };
    });
    const ids = new Map((await tx.product.createManyAndReturn({ data: rows, select: { id: true, slug: true } })).map((p) => [p.slug, p.id]));
    await tx.variant.createMany({ data: fresh.flatMap((d, i) => d.variants.map((v) => ({ ...v, productId: ids.get(rows[i]!.slug)!, storeId: shop.id }))) });
    return fresh.length;
  }, { timeout: 25_000 }).catch(rules.friendly);
}
