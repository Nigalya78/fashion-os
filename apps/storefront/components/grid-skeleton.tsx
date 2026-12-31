/** Stands where the products will be while they load. */
export function GridSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading products</span>
      <ul aria-hidden className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="motion-safe:animate-pulse">
            <div className="shop-card aspect-[4/5] bg-current/10" />
            <div className="mt-3 h-4 w-3/4 rounded bg-current/10" />
            <div className="mt-2 h-4 w-1/3 rounded bg-current/10" />
          </li>
        ))}
      </ul>
    </div>
  );
}
