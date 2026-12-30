import { localImageResponse } from "@fashionos/core/media";

export async function GET(_: Request, { params }: { params: Promise<{ store: string; file: string }> }) {
  const { store, file } = await params;
  return localImageResponse(`${store}/${file}`);
}
