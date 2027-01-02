export interface Bar { key: string; count: number; paise: number }

const name = (key: string, short = false) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`)
  .toLocaleDateString("en-IN", { timeZone: "UTC", ...(key.length === 7 ? { month: "short", ...(!short && { year: "numeric" }) } : { day: "numeric", month: "short", ...(!short && { weekday: "short" }) }) });

/** The next round amount at or above the highest bar: 1, 2 or 5 and zeros, in rupees. */
function roundUp(paise: number) {
  const rupees = Math.max(1, paise / 100);
  const ten = 10 ** Math.floor(Math.log10(rupees));
  return ([1, 2, 5, 10].find((n) => n * ten >= rupees) ?? 10) * ten * 100;
}

/** Money by day or month, one bar each. `one` and `many` name what is counted. Point at a bar, or tab to it, for its numbers. */
export function Bars({ bars, format, one, many }: { bars: Bar[]; format: (paise: number) => string; one: string; many: string }) {
  const counted = (b: Bar) => `${b.count} ${b.count === 1 ? one : many}`;
  const top = roundUp(Math.max(...bars.map((b) => b.paise)));
  // About five names under the bars, however many there are.
  const every = Math.ceil(bars.length / 5);
  const words = (b: Bar) => `${name(b.key)}: ${format(b.paise)}, ${counted(b)}`;
  return (
    <figure>
      <div className="flex gap-3">
        <div aria-hidden className="flex h-56 flex-none flex-col justify-between text-right text-xs leading-none tabular-nums text-stone-500">
          {[top, top / 2, 0].map((value) => <span key={value}>{format(value)}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <ol className="relative flex h-56 items-end bg-[linear-gradient(#e7e5e4,#e7e5e4),linear-gradient(#f0eeed,#f0eeed),linear-gradient(#f0eeed,#f0eeed)] bg-[length:100%_1px] bg-[position:0_100%,0_50%,0_0] bg-no-repeat">
            {bars.map((b, i) => (
              <li key={b.key} tabIndex={0} aria-label={words(b)} className="group relative flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none">
                <span aria-hidden className="w-full max-w-6 rounded-t bg-brand-500 group-hover:bg-brand-700 group-focus-visible:bg-brand-700" style={{ height: b.paise ? `max(2px, ${(b.paise / top) * 100}%)` : 0 }} />
                <span aria-hidden className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-stone-900 px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-visible:block ${i < bars.length / 2 ? "left-0" : "right-0"}`}>
                  <span className="block text-sm font-semibold tabular-nums">{format(b.paise)}</span>
                  {name(b.key)} · {counted(b)}
                </span>
              </li>
            ))}
          </ol>
          <div aria-hidden className="mt-2 flex text-xs text-stone-500">
            {bars.map((b, i) => <span key={b.key} className="relative h-4 min-w-0 flex-1">{(bars.length - 1 - i) % every === 0 && <span className="absolute right-1/2 translate-x-1/2 whitespace-nowrap last:translate-x-1/2">{name(b.key, true)}</span>}</span>)}
          </div>
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer py-1 font-semibold text-brand-700">Show as a list</summary>
        <ul className="mt-2 max-h-72 divide-y divide-stone-100 overflow-y-auto">
          {bars.filter((b) => b.count).reverse().map((b) => (
            <li key={b.key} className="flex justify-between gap-3 py-2"><span>{name(b.key)}</span><span className="tabular-nums">{counted(b)}, {format(b.paise)}</span></li>
          ))}
        </ul>
      </details>
    </figure>
  );
}
