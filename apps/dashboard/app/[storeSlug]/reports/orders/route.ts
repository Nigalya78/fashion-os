import { ordersCsv, readRange } from "@fashionos/core";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

/** The orders of a period as a file. It holds customers' details, so staff logins cannot take it. */
export async function GET(request: Request, { params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") return new Response("Not found", { status: 404 });
  const { store } = membership;
  const days = readRange(store, new URL(request.url).searchParams.get("days"));
  return new Response(await ordersCsv(store.id, days), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="orders-last-${days}-days.csv"`, "Cache-Control": "no-store" },
  });
}
