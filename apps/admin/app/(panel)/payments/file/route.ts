import { planPaymentsCsv } from "@fashionos/core";
import { requirePlatformAdmin } from "@/lib/auth";
import { csvFile } from "@/lib/format";

export async function GET() {
  await requirePlatformAdmin();
  return csvFile(await planPaymentsCsv(), "fashionos-payments");
}
