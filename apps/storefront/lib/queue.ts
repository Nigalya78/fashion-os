// The cart and wishlist live in cookies, and every reply rewrites one. Two requests in
// flight would each start from the old value, so the later reply would drop the earlier item.
let last: Promise<unknown> = Promise.resolve();

/** Posts a form after the ones before it have answered. Null when it could not be sent. */
export function postInTurn(url: string, body: FormData | URLSearchParams): Promise<Response | null> {
  const next = last.then(() => fetch(url, { method: "POST", body, headers: { accept: "application/json" } }).catch(() => null));
  last = next;
  return next;
}
