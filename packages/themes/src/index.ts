import { z } from "zod";

// Every shop shares one storefront layout. Owners choose a palette and a style from
// these lists; they never supply CSS or HTML.

export const palettes = [
  { id: "rose", name: "Rose", primaryColor: "#9d174d", backgroundColor: "#fff7fb", textColor: "#1f2937" },
  { id: "emerald", name: "Emerald", primaryColor: "#065f46", backgroundColor: "#f4fbf7", textColor: "#1f2937" },
  { id: "royal", name: "Royal blue", primaryColor: "#1e3a8a", backgroundColor: "#f7f9ff", textColor: "#1f2937" },
  { id: "maroon", name: "Maroon and gold", primaryColor: "#7f1d1d", backgroundColor: "#fdf8ec", textColor: "#292524" },
  { id: "plum", name: "Plum", primaryColor: "#6b21a8", backgroundColor: "#fbf7ff", textColor: "#1f2937" },
  { id: "charcoal", name: "Charcoal", primaryColor: "#27272a", backgroundColor: "#ffffff", textColor: "#18181b" },
] as const;

export const styles = [
  { id: "modern", name: "Modern", description: "Clean letters, rounded corners, white header",
    font: "var(--font-ui), ui-sans-serif, system-ui, sans-serif", radius: 12, header: "plain" },
  { id: "classic", name: "Classic", description: "Serif letters, square buttons, centred header",
    font: "var(--font-display-face), Georgia, 'Noto Serif Tamil', serif", radius: 0, header: "centred" },
  { id: "soft", name: "Soft", description: "Clean letters, pill buttons, tinted header",
    font: "var(--font-ui), ui-sans-serif, system-ui, sans-serif", radius: 999, header: "tinted" },
] as const;

export type PaletteId = (typeof palettes)[number]["id"];
export type StyleId = (typeof styles)[number]["id"];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const themeSchema = z.object({
  primaryColor: hex.catch("#7c2d55").default("#7c2d55"),
  backgroundColor: hex.catch("#ffffff").default("#ffffff"),
  textColor: hex.catch("#1f2937").default("#1f2937"),
  style: z.enum(["modern", "classic", "soft"]).catch("modern").default("modern"),
});

export type Theme = z.infer<typeof themeSchema>;

export const themeChoiceSchema = z.object({
  palette: z.enum(palettes.map((p) => p.id) as [PaletteId, ...PaletteId[]]),
  style: z.enum(styles.map((s) => s.id) as [StyleId, ...StyleId[]]),
});

export function parseTheme(value: unknown): Theme {
  const result = themeSchema.safeParse(value);
  return result.success ? result.data : themeSchema.parse({});
}

export function themeFromChoice(choice: z.infer<typeof themeChoiceSchema>): Theme {
  const { primaryColor, backgroundColor, textColor } = palettes.find((p) => p.id === choice.palette)!;
  return { primaryColor, backgroundColor, textColor, style: choice.style };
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
  };
}
