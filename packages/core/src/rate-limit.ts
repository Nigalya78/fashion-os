/**
 * A fixed window counter kept in this server instance. It slows abuse from one address;
 * it is not a global limit, which needs a shared store such as Upstash.
 */
export function rateLimiter(limit: number, windowMs: number, maxKeys = 10_000) {
  const windows = new Map<string, { count: number; ends: number }>();
  // Keeps memory bounded. A key that is being blocked is dropped only if every key is.
  const makeRoom = (newest: string, now: number) => {
    for (const [key, window] of windows) {
      if (key !== newest && (window.ends <= now || window.count < limit)) return windows.delete(key);
    }
    return windows.delete(windows.keys().next().value!);
  };
  return (key: string, now = Date.now()): boolean => {
    let window = windows.get(key);
    if (!window || window.ends <= now) {
      windows.delete(key);
      window = { count: 0, ends: now + windowMs };
      windows.set(key, window);
      if (windows.size > maxKeys) makeRoom(key, now);
    }
    return ++window.count <= limit;
  };
}
