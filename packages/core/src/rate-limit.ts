/**
 * A fixed window counter kept in this server instance. It slows abuse from one address;
 * it is not a global limit, which needs a shared store such as Upstash.
 */
export function rateLimiter(limit: number, windowMs: number, maxKeys = 10_000) {
  const windows = new Map<string, { count: number; ends: number }>();
  return (key: string, now = Date.now()): boolean => {
    let window = windows.get(key);
    if (!window || window.ends <= now) {
      windows.delete(key);
      window = { count: 0, ends: now + windowMs };
      windows.set(key, window);
      // Oldest first, so memory stays bounded.
      if (windows.size > maxKeys) windows.delete(windows.keys().next().value!);
    }
    return ++window.count <= limit;
  };
}
