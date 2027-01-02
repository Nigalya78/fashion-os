import { shopsCsv } from "@fashionos/core";
import { requirePlatformAdmin } from "@/lib/auth";
import { csvFile } from "@/lib/format";

export async function GET() {
  await requirePlatformAdmin();
  return csvFile(await shopsCsv(), "fashionos-shops");
}
