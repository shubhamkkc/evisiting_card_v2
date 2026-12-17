// Theme 8 — Jelly
// Dedicated renderer marker; keep the theme selector/router in sync.
// Matches the jelly homepage: Bagel Fat One + Figtree, pastel tinted
// background, bubbly rounded cards/buttons, cute jelly mascot accent.
// Accent colour comes from the business (themeColor / brandPalette) at
// render time in Theme8Card; tokens here are the GrowX-orange defaults.
export const theme8 = {
  isTheme8: true,
  container: "bg-[#FFF3E8] text-[#2B1608]",
  headerBg: "bg-[#FFB673]",
  accentText: "text-[#C25100]",
  accentBg: "bg-[#FF7A00] text-white",
  cardBg: "bg-white border border-[#FF7A00]/20",
  iconBg: "bg-[#FF7A00] text-white",
  buttonOutline: "border border-[#FF7A00]/40 text-[#2B1608] hover:bg-white/60",
  badge: "bg-[#FF7A00]/15 text-[#C25100] border border-[#FF7A00]/30",
  typography: {
    heading: "font-normal text-[#2B1608]",
    description: "text-[#6B4A2F] leading-relaxed",
    meta: "text-[#6B4A2F]",
    sectionTitle: "text-3xl font-normal tracking-tight text-[#2B1608]",
  },
  tokens: {
    ink: "#2B1608",
    inkDeep: "#1D0E04",
    canvas: "#FFF3E8",
    canvasWarm: "#FFE7D2",
    surface: "#FFFFFF",
    accent: "#FF7A00",
    accentSoft: "#FFB673",
    muted: "#6B4A2F",
  },
};
