import Link from "next/link";
import { jellyFontClasses } from "@/lib/jelly-fonts";
export const metadata = { title: "Terms of Service", description: "Terms of Service for GrowX Digital Card." };
export default function Page() {
  return (
    <main className={jellyFontClasses} style={{ background: "#FFB673", color: "#3B1D08", minHeight: "100svh" }}>
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Link href="/" className="font-extrabold underline">← GrowX Digital Card</Link>
        <h1 className="jelly-display mt-8 text-4xl">Terms of Service</h1>
        <div className="jelly-card mt-8 rounded-[2rem] p-8">
          <p className="leading-relaxed font-semibold">GrowX Digital Card provides a hosted digital business card. Free and Paid plan limits are shown on the pricing section. You are responsible for the accuracy and rights of content you publish. Paid is ₹499/year in India or $9/year elsewhere. We may suspend cards that misuse the service or publish unlawful content.</p>
          <p className="mt-4 text-sm font-semibold opacity-70">Last updated: 17 December 2026. Please review before production launch.</p>
        </div>
      </div>
    </main>
  );
}
