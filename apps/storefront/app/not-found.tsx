export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center text-stone-900">
      <p className="text-sm font-semibold uppercase tracking-[0.25em] text-stone-400">404</p>
      <h1 className="shop-heading mt-3 text-4xl font-semibold">Page not found</h1>
      <p className="mt-3 max-w-sm text-stone-600">There is no shop or page at this address. Check the link and try again.</p>
    </main>
  );
}
