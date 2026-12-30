/** Where a stored photo is served from. `small` is the copy for grids and lists. */
export function mediaUrl(key: string, small = false): string {
  const base = process.env.MEDIA_PUBLIC_URL?.replace(/\/+$/, "") || "/media";
  return `${base}/${small ? key.replace(/\.webp$/, "-s.webp") : key}`;
}
