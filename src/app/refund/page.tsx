import Link from "next/link";
import { jellyFontClasses } from "@/lib/jelly-fonts";
export const metadata = { title: "Refund Policy", description: "Refund Policy for GrowX Digital Card." };
export default function Page() {
  return (
    <main className={jellyFontClasses} style={{ background: "#FFB673", color: "#3B1D08", minHeight: "100svh" }}>
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Link href="/" className="font-extrabold underline">← GrowX Digital Card</Link>
        <h1 className="jelly-display mt-8 text-4xl">Refund Policy</h1>
        <div className="jelly-card mt-8 rounded-[2rem] p-8">
          <p className="leading-relaxed font-semibold">Review your card preview before paying. If we cannot deliver your Paid card as described, contact us on WhatsApp within 7 days of payment and we will fix it or refund the Paid amount. Renewals can be cancelled before the next yearly charge.</p>
          <p className="mt-4 text-sm font-semibold opacity-70">Last updated: 17 December 2026. Please review before production launch.</p>
        </div>
      </div>
    </main>
  );
}
