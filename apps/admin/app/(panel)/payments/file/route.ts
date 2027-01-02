import { planPaymentsCsv } from "@fashionos/core";
import { requirePlatformAdmin } from "@/lib/auth";

export async function GET() {
  await requirePlatformAdmin();
  return new Response(await planPaymentsCsv(), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="fashionos-payments.csv"', "Cache-Control": "no-store" },
  });
}
