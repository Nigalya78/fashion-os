/** Read-only stars. The number is read out, not the shapes. */
export function Stars({ value, count, className = "" }: { value: number; count?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span role="img" aria-label={`${value} out of 5 stars`} className="relative inline-block whitespace-nowrap leading-none tracking-[0.1em] text-stone-300">
        ★★★★★
        <span className="absolute inset-y-0 left-0 overflow-hidden text-amber-500" style={{ width: `${(value / 5) * 100}%` }}>★★★★★</span>
      </span>
      {count !== undefined && <span className="text-xs opacity-75">({count})</span>}
    </span>
  );
}
