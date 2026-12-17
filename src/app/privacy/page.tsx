import Link from "next/link";
import { jellyFontClasses } from "@/lib/jelly-fonts";
export const metadata = { title: "Privacy Policy", description: "Privacy Policy for GrowX Digital Card." };
export default function Page() {
  return (
    <main className={jellyFontClasses} style={{ background: "#FFB673", color: "#3B1D08", minHeight: "100svh" }}>
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Link href="/" className="font-extrabold underline">← GrowX Digital Card</Link>
        <h1 className="jelly-display mt-8 text-4xl">Privacy Policy</h1>
        <div className="jelly-card mt-8 rounded-[2rem] p-8">
          <p className="leading-relaxed font-semibold">We collect the details you add to your card and account so your card can be shown and managed. Card details you publish are visible to anyone with your link. We do not sell personal data. For access, correction or deletion requests, contact us on WhatsApp at +91 82527 44799.</p>
          <p className="mt-4 text-sm font-semibold opacity-70">Last updated: 17 December 2026. Please review before production launch.</p>
        </div>
      </div>
    </main>
  );
}
