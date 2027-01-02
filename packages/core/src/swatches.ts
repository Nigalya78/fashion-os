// Common boutique colours, so the swatch matches the name without picking it by hand.
export const SWATCHES: Record<string, string> = {
  black: "#111111", white: "#ffffff", "off white": "#f5f1e8", cream: "#f3e9d2", ivory: "#f8f4e3", beige: "#d9c7a5",
  grey: "#8a8a8a", gray: "#8a8a8a", silver: "#c0c0c0", gold: "#c9a227", brown: "#7b4a2e", coffee: "#4b3025",
  red: "#c62828", maroon: "#7f1d1d", wine: "#722f37", pink: "#ec6fa3", "rani pink": "#d6246e", peach: "#f4a988",
  coral: "#f26d5b", orange: "#ea7317", rust: "#b7471c", mustard: "#c99a06", yellow: "#f2c409", lime: "#8bbf2f",
  green: "#2e7d32", "bottle green": "#0b4f3a", olive: "#6b7a2a", mint: "#9fd8c0", teal: "#0f766e",
  "sky blue": "#76bde8", blue: "#1d4ed8", "navy blue": "#172554", navy: "#172554", "royal blue": "#1e3a8a",
  lavender: "#b9a0dc", purple: "#6b21a8", violet: "#7c3aed", magenta: "#b5179e",
};

/** The last listed colour word wins, so "Deep navy" is still navy. */
export function swatchFor(name: string): string | undefined {
  const value = name.trim().toLowerCase();
  if (SWATCHES[value]) return SWATCHES[value];
  return SWATCHES[value.split(/\s+/).at(-1) ?? ""];
}
