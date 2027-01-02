/** Shown at once after a menu item is pressed, while the page loads. */
export default function Loading() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading</span>
      <div aria-hidden className="space-y-6 motion-safe:animate-pulse">
        <div className="h-9 w-48 rounded-lg bg-stone-200" />
        <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-6">
          {[1, 2, 3, 4, 5].map((n) => <div key={n} className="h-10 rounded-lg bg-stone-100" />)}
        </div>
      </div>
    </div>
  );
}
