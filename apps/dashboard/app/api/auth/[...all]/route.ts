import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { at } from "@/lib/base-path";

export const { GET, POST } = toNextJsHandler((request) => {
  // Next.js leaves the app's own path out of the address, but sign-in needs the whole of it.
  const url = new URL(request.url);
  url.pathname = at(url.pathname);
  return getAuth().handler(new Request(url, request));
});
