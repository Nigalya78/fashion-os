/** A path as the browser needs it. Next.js does this itself for links, redirects and the router, but not for plain <a>, forms and headers. */
export const at = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
