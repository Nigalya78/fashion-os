import { Cormorant_Garamond, Fraunces, Inter, Jost, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-ui" });
const display = Fraunces({ subsets: ["latin"], variable: "--font-display-face" });
// Only a template that uses these downloads them.
const boutique = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-boutique", preload: false });
const editorial = Jost({ subsets: ["latin"], variable: "--font-editorial", preload: false });
const round = Nunito({ subsets: ["latin"], variable: "--font-round", preload: false });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${sans.variable} ${display.variable} ${boutique.variable} ${round.variable} ${editorial.variable}`}>
      <body>{children}</body>
    </html>
  );
}
