import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="shop-heading text-3xl font-semibold">We could not find that</h1>
      <p className="mt-3 opacity-70">It may have been removed, or the link is wrong.</p>
      <Link href="/shop" className="shop-button mt-8">Browse the shop</Link>
    </div>
  );
}
