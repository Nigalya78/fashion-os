/**
 * A small per-instance cache. Nothing older than `ttlMs` is ever served, and simultaneous
 * misses share one load.
 */
export function ttlCache<T>(ttlMs: number, maxEntries = 500) {
  const entries = new Map<string, { expires: number; value: Promise<T> }>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const found = entries.get(key);
    if (found && found.expires > Date.now()) return found.value;
    const value = load();
    entries.delete(key);
    entries.set(key, { expires: Date.now() + ttlMs, value });
    // Oldest first, so memory stays bounded.
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
    value.catch(() => entries.delete(key));
    return value;
  };
}
