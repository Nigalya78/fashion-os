import { z } from "zod";

// Every shop shares one storefront layout. Owners choose a palette and a style from
// these lists, or give one colour of their own; they never supply CSS or HTML.

export const palettes = [
  { id: "rose", name: "Rose", primaryColor: "#9d174d", backgroundColor: "#fff7fb", textColor: "#1f2937" },
  { id: "emerald", name: "Emerald", primaryColor: "#065f46", backgroundColor: "#f4fbf7", textColor: "#1f2937" },
  { id: "royal", name: "Royal blue", primaryColor: "#1e3a8a", backgroundColor: "#f7f9ff", textColor: "#1f2937" },
  { id: "maroon", name: "Maroon and gold", primaryColor: "#7f1d1d", backgroundColor: "#fdf8ec", textColor: "#292524" },
  { id: "plum", name: "Plum", primaryColor: "#6b21a8", backgroundColor: "#fbf7ff", textColor: "#1f2937" },
  { id: "charcoal", name: "Charcoal", primaryColor: "#27272a", backgroundColor: "#ffffff", textColor: "#18181b" },
] as const;

// Each style is a whole template: its own header, home page layout, letters and corners.
export const styles = [
  { id: "modern", name: "Modern", description: "Like a fashion magazine: full-width photo, a mosaic of categories",
    font: "var(--font-ui), ui-sans-serif, system-ui, sans-serif",
    headingFont: "var(--font-editorial), var(--font-ui), ui-sans-serif, system-ui, 'Noto Sans Tamil', sans-serif", radius: 2 },
  { id: "classic", name: "Classic", description: "Elegant boutique: centred name, serif letters, arched categories",
    font: "var(--font-ui), ui-sans-serif, system-ui, sans-serif",
    headingFont: "var(--font-boutique), var(--font-display-face), Georgia, 'Noto Serif Tamil', serif", radius: 0 },
  { id: "soft", name: "Soft", description: "Friendly and rounded: floating menu, round categories, soft cards",
    font: "var(--font-round), ui-sans-serif, system-ui, sans-serif",
    headingFont: "var(--font-round), ui-sans-serif, system-ui, 'Noto Sans Tamil', sans-serif", radius: 999 },
] as const;

/** The letters of headings, apart from the template. Blank keeps the template's own. */
export const letters = [
  { id: "modern", name: "Clean", hint: "Simple and open" },
  { id: "classic", name: "Elegant", hint: "Thin and thick strokes, like a wedding card" },
  { id: "soft", name: "Friendly", hint: "Round and bold" },
] as const;

export type PaletteId = (typeof palettes)[number]["id"];
export type StyleId = (typeof styles)[number]["id"];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const themeSchema = z.object({
  primaryColor: hex.catch("#7c2d55").default("#7c2d55"),
  backgroundColor: hex.catch("#ffffff").default("#ffffff"),
  textColor: hex.catch("#1f2937").default("#1f2937"),
  style: z.enum(["modern", "classic", "soft"]).catch("modern").default("modern"),
  letters: z.enum(["", "modern", "classic", "soft"]).catch("").default(""),
});

export type Theme = z.infer<typeof themeSchema>;

/** How well white words read on a colour: 4.5 or more is readable. */
function contrastWithWhite(rgb: number[]) {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** A whole palette from one colour. Buttons carry white words, so a light colour is darkened until those can be read, also where the page is tinted. */
export function paletteFrom(colour: string) {
  let rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  while (contrastWithWhite(rgb) < 5) rgb = rgb.map((v) => v * 0.96);
  return { primaryColor: toHex(rgb), backgroundColor: toHex(rgb.map((v) => 255 - (255 - v) * 0.035)), textColor: "#1f2937" };
}

export const themeChoiceSchema = z.object({
  /** One of ours, or the seller's own colour. */
  palette: z.enum(["own", ...palettes.map((p) => p.id)] as ["own", ...PaletteId[]]),
  colour: hex.optional(),
  letters: z.enum(["", "modern", "classic", "soft"]).default(""),
  style: z.enum(styles.map((s) => s.id) as [StyleId, ...StyleId[]]),
}).refine((c) => c.palette !== "own" || c.colour, { message: "Pick your colour", path: ["colour"] });

export function parseTheme(value: unknown): Theme {
  const result = themeSchema.safeParse(value);
  return result.success ? result.data : themeSchema.parse({});
}

export function themeFromChoice(choice: z.infer<typeof themeChoiceSchema>): Theme {
  const { primaryColor, backgroundColor, textColor } = choice.palette === "own" ? paletteFrom(choice.colour!) : palettes.find((p) => p.id === choice.palette)!;
  return { primaryColor, backgroundColor, textColor, style: choice.style, letters: choice.letters };
}

export function getStyle(theme: Theme) {
  return styles.find((s) => s.id === theme.style)!;
}

export function themeCssVariables(theme: Theme): Record<string, string> {
  const style = getStyle(theme);
  return {
    "--shop-primary": theme.primaryColor,
    "--shop-background": theme.backgroundColor,
    "--shop-text": theme.textColor,
    "--shop-radius": `${style.radius}px`,
    "--shop-button-radius": `${style.radius}px`,
    "--shop-font": style.font,
    "--shop-heading-font": styles.find((s) => s.id === theme.letters)?.headingFont ?? style.headingFont,
  };
}
