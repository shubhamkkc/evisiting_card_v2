import JellyHome from "@/components/JellyHome";
import { jellyFontClasses } from "@/lib/jelly-fonts";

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
    <div className={jellyFontClasses}>
      <JellyHome whatsappUrl={whatsappUrl} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </div>
  );
}
