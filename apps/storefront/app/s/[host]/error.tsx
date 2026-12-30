"use client";

export default function ShopError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="py-20 text-center">
      <h1 className="shop-heading text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-3 opacity-70">Check your connection and try again.</p>
      <button type="button" onClick={reset} className="shop-button mt-8">Try again</button>
    </div>
  );
}
