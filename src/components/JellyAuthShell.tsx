import Link from "next/link";
import { jellyFontClasses } from "@/lib/jelly-fonts";

/**
 * JellyAuthShell — server wrapper that puts every auth page
 * (/login, /signup, /forgot-password, /auth/reset-password) on the
 * same theme as the jelly homepage: Bagel Fat One display + Figtree
 * body, saturated pastel flood, giant word, frosted card, glossy
 * pill controls. Visual only — pages keep their own auth logic.
 */
export default function JellyAuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={`jelly-auth ${jellyFontClasses}`}>
      {/* giant word behind the card, same as the homepage */}
      <div aria-hidden="true" className="jelly-auth-word">GROWX</div>
      {/* soft colour floods */}
      <div aria-hidden="true" className="jelly-auth-flood jelly-auth-flood-a" />
      <div aria-hidden="true" className="jelly-auth-flood jelly-auth-flood-b" />

      <main className="relative z-10 mx-auto flex min-h-svh w-full max-w-md flex-col items-center justify-center px-4 py-10">
        <Link
          href="/"
          className="jelly-pill mb-8 inline-flex items-center gap-2 border border-white/70 bg-white/65 px-5 py-2.5 shadow backdrop-blur-xl"
          aria-label="GrowX Digital Card — back to home"
        >
          <span className="jelly-auth-display text-lg leading-none">
            Grow<span style={{ color: "#FF7A00" }}>X</span> Digital Card
          </span>
        </Link>

        {/* small jelly accent — decorative, never over the form fields */}
        <div aria-hidden="true" className="jelly-auth-blob">
          <span className="jelly-auth-eye jelly-auth-eye-l" />
          <span className="jelly-auth-eye jelly-auth-eye-r" />
          <span className="jelly-auth-blush jelly-auth-blush-l" />
          <span className="jelly-auth-blush jelly-auth-blush-r" />
          <span className="jelly-auth-smile" />
        </div>

        <div className="jelly-auth-card w-full">{children}</div>

        <p className="mt-8 text-center text-sm font-bold" style={{ color: "#3B1D08" }}>
          One link. Your business. Your whole world.
          <span className="mt-1 block text-xs font-semibold opacity-70">
            By GrowX Digitech · card.growxdigitech.com
          </span>
        </p>
      </main>
    </div>
  );
}
