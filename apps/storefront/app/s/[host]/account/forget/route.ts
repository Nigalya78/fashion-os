import { cookies } from "next/headers";
import { isSameOrigin, seeOther } from "@/lib/request";

/** Clears the delivery details and the last order from this browser. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const jar = await cookies();
  jar.delete("details");
  jar.delete("last_order");
  jar.delete("pincode");
  return seeOther("/account");
}
