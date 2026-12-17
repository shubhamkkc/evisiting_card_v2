import Link from "next/link";
import { ArrowLeft, LogOut } from "lucide-react";
import { jellyFontClasses } from "@/lib/jelly-fonts";

/**
 * JellyOwnerShell — same jelly theme as homepage/auth for the owner
 * area (/owner/dashboard, /owner/edit, /owner/create): Bagel Fat One
 * + Figtree, pastel flood, giant word, frosted glass pill nav with
 * cute jelly logo. Visual only — pages keep their own logic.
 */
export default function JellyOwnerShell({
  title,
  subtitle,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`jelly-owner ${jellyFontClasses}`}>
      <div aria-hidden="true" className="jelly-owner-word">GROWX</div>
      <div aria-hidden="true" className="jelly-auth-flood jelly-auth-flood-a" />
      <div aria-hidden="true" className="jelly-auth-flood jelly-auth-flood-b" />

      <header className="jelly-owner-nav">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="jelly-owner-logo-blob">
            <span className="jelly-auth-eye jelly-auth-eye-l" />
            <span className="jelly-auth-eye jelly-auth-eye-r" />
            <span className="jelly-auth-blush jelly-auth-blush-l" />
            <span className="jelly-auth-blush jelly-auth-blush-r" />
            <span className="jelly-auth-smile" />
          </span>
          <div className="min-w-0">
            <div className="jelly-owner-display truncate text-base leading-tight">{title}</div>
            {subtitle && (
              <div className="truncate text-[11px] font-bold uppercase tracking-wide opacity-70">{subtitle}</div>
            )}
          </div>
        </div>
        <div className="flex flex-none items-center gap-2">
          {backHref && (
            <Link href={backHref} className="jelly-owner-btn">
              <ArrowLeft style={{ width: 14, height: 14 }} />
              <span className="hidden sm:inline">{backLabel || "Back"}</span>
            </Link>
          )}
          <a href="/api/auth/signout" className="jelly-owner-btn">
            <LogOut style={{ width: 14, height: 14 }} />
            Logout
          </a>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[820px] px-4 pb-16 pt-8 sm:px-6">{children}</main>
    </div>
  );
}
