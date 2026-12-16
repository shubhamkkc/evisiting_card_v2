import { Bagel_Fat_One, Figtree } from "next/font/google";

/* Self-hosted at build time by next/font — no runtime Google Fonts
   dependency, so the display face can never silently fall back.
   Shared by the jelly homepage and the auth pages (one theme). */
export const bagelFatOne = Bagel_Fat_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jelly-display",
  display: "swap",
});

export const figtree = Figtree({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-jelly-body",
  display: "swap",
});

export const jellyFontClasses = `${bagelFatOne.variable} ${figtree.variable}`;
