import { importExample } from "@fashionos/core";

/** The file sellers fill in. The mark at the start makes Excel read Tamil and other scripts correctly. */
export function GET() {
  return new Response(`\uFEFF${importExample}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="products-example.csv"' },
  });
}
