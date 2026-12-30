// Line drawings that stand in for product photos until owners can upload them.
const shapes = {
  saree: (
    <>
      <path d="M41 22c3 4 15 4 18 0l10 6 5 18-9 3-3-9-2 20c4 16 10 38 12 56H28c2-18 8-40 12-56l-2-20-3 9-9-3 5-18z" />
      <path d="M41 22c6 22 18 34 30 40M38 40c6 14 18 26 29 30M50 68l-6 48M57 72l1 44" />
    </>
  ),
  lehenga: (
    <>
      <path d="M40 20c4 5 16 5 20 0l9 6 5 14-10 4-2-7-2 17H40l-2-17-2 7-10-4 5-14z" />
      <path d="M40 62h20l24 54c-18 8-50 8-68 0zM47 62l-11 58M53 62l11 58M50 62v60" />
    </>
  ),
  dress: (
    <>
      <path d="M40 20c2 8 18 8 20 0l12 7 8 24-10 4-6-14-2 21 14 52c-16 7-36 7-52 0l14-52-2-21-6 14-10-4 8-24z" />
      <path d="M38 62h24M50 28v34" />
    </>
  ),
  top: (
    <>
      <path d="M39 34c3 9 19 9 22 0l15 8 9 19-12 6-6-11v44H33V56l-6 11-12-6 9-19z" />
      <path d="M33 90h34" />
    </>
  ),
  hanger: (
    <>
      <path d="M50 58v-6c7-1 9-12 0-13-6-1-10 4-8 9" />
      <path d="M50 58 14 84c-3 3-2 7 3 7h66c5 0 6-4 3-7z" />
    </>
  ),
};

const kinds: [RegExp, keyof typeof shapes][] = [
  [/saree|sari\b/i, "saree"],
  [/lehenga|skirt|ghagra/i, "lehenga"],
  [/kurt|anarkali|dress|gown|frock|salwar/i, "dress"],
  [/top|shirt|blouse|\btee/i, "top"],
];

/** The first word that names a garment wins, so pass the product name before its category. */
export function Garment({ names, seed, className = "" }: { names: (string | undefined)[]; seed: string; className?: string }) {
  const kind = names.flatMap((name) => kinds.filter(([pattern]) => name && pattern.test(name)))[0]?.[1] ?? "hanger";
  const tone = Array.from(seed).reduce((sum, char) => sum + char.codePointAt(0)!, 0) % 4;
  return (
    <div aria-hidden className={`shop-art shop-art-${tone} ${className}`}>
      <svg viewBox="0 0 100 140" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
        {shapes[kind]}
      </svg>
    </div>
  );
}
