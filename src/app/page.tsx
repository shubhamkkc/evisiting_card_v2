import JellyHome from "@/components/JellyHome";
import { jellyFontClasses } from "@/lib/jelly-fonts";

const FAQS = [
  ["What exactly is a GrowX Digital Card?", "A single link that holds your phone number, WhatsApp, services, photo gallery and Google Review link. Share it in your Instagram bio, on WhatsApp, or as a QR code at your counter."],
  ["What is the difference between Free and Paid?", "Free includes Theme 1, one service, two gallery photos and two social links. Paid, at ₹499/year, unlocks all 7+ themes, up to 10 services, 30 gallery photos, unlimited links, a cover photo, the Google Review widget and a customer enquiry form."],
  ["How long does it take to set up?", "A free card takes minutes to create yourself. With Paid, we build it for you and set up your WhatsApp button and links, ready within 24 hours."],
  ["How do I pay?", "Message us on WhatsApp and review your card preview first. If you like it, pay ₹499 for the year. Outside India it is $9/year."],
  ["Can it replace my paper business card?", "Paper cards get lost; a link never does. Place the QR code at your counter or print it on a physical card — one scan opens your entire business."],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "GrowX Digitech",
      url: "https://growxdigitech.com",
      sameAs: ["https://www.instagram.com/growxdigitech/"],
      contactPoint: { "@type": "ContactPoint", telephone: "+91-82527-44799", contactType: "customer support" },
    },
    {
      "@type": "Product",
      name: "GrowX Digital Card",
      description: "Digital business card with calls, WhatsApp, gallery, Google Reviews, QR and enquiry form in one link.",
      brand: { "@type": "Brand", name: "GrowX Digitech" },
      offers: [
        { "@type": "Offer", price: "0", priceCurrency: "INR", name: "Free" },
        { "@type": "Offer", price: "499", priceCurrency: "INR", name: "Paid yearly" },
        { "@type": "Offer", price: "9", priceCurrency: "USD", name: "Paid yearly" },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQS.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ],
};

export default function Home() {
  const whatsappUrl =
    "https://wa.me/918252744799?text=Hi%2C%20I%20want%20to%20create%20a%20digital%20business%20card%20for%20my%20business.";
  return (
    <div className={jellyFontClasses}>
      <JellyHome whatsappUrl={whatsappUrl} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
