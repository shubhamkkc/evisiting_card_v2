import JellyHome from "@/components/JellyHome";
import { Bagel_Fat_One, Figtree } from "next/font/google";

/* Self-hosted at build time by next/font — no runtime Google Fonts
   dependency, so the display face can never silently fall back. */
const bagelFatOne = Bagel_Fat_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jelly-display",
  display: "swap",
});
const figtree = Figtree({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-jelly-body",
  display: "swap",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "name": "GrowX Digital Card",
  "url": "https://card.growxdigitech.com",
  "description": "Digital business card service by GrowX Digitech for businesses worldwide",
  "priceRange": "Free / ₹499/year or $9/year",
  "areaServed": "Worldwide",
  "serviceType": "Digital Business Card",
};

export default function Home() {
  const whatsappUrl =
    "https://wa.me/918252744799?text=Hi%2C%20I%20want%20to%20create%20a%20digital%20business%20card%20for%20my%20business.";

  return (
    <div className={`${bagelFatOne.variable} ${figtree.variable}`}>
      <JellyHome whatsappUrl={whatsappUrl} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </div>
  );
}
