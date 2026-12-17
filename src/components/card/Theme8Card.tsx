"use client";

// Theme 8 — Jelly
// Full-feature card theme matching the jelly homepage: Bagel Fat One +
// Figtree, pastel profession-tinted background, bubbly rounded cards and
// buttons, and a cute lightweight CSS/SVG jelly mascot (squash bounce,
// drag-to-play spring-back; no WebGL, so card pages stay fast).
// Feature parity with Theme 7: cover, logo, owner/designation/category,
// about, business details, services with photos/prices + per-service
// enquiry, full gallery with lightbox, videos (YouTube), Google Reviews
// widget + review CTA, all social links, enquiry form, share card with
// QR, install-app (PWA), save contact (vCard), card views, click
// tracking and a sticky mobile action bar.

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Phone, MessageCircle, Download, Instagram, Youtube, Facebook, MapPin,
  Star, Play, Send, Globe, Mail, ChevronRight, ChevronLeft, X, Clock,
  Eye, Share2, Copy, Check, Linkedin, Twitter, Music, Ghost, Link2,
  CalendarDays, Sparkles,
} from "lucide-react";
import { jellyFontClasses } from "@/lib/jelly-fonts";
import { resolveBrandPalette } from "@/lib/brand";

interface Theme8Business {
  slug: string;
  businessName: string;
  ownerName?: string | null;
  designation?: string | null;
  phone: string;
  whatsapp?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
  googleReviewWidget?: string | null;
  businessHours?: string | null;
  closingDay?: string | null;
  logo?: string | null;
  coverPhoto?: string | null;
  brandPalette?: string | null;
  themeColor?: string | null;
  about?: string | null;
  category?: string | null;
  yearEstd?: string | null;
  socialLinks?: unknown;
  services?: unknown;
  gallery?: unknown;
  showCardViews?: boolean;
}

type Social = { platform: string; url: string };
type Service = { title?: string; name?: string; description?: string; price?: string; image?: string };

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

function parseList<T>(value: unknown): T[] {
  if (!value) return [];
  if (typeof value === "string") {
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
    catch { return []; }
  }
  return Array.isArray(value) ? value as T[] : [];
}

const isHex = (v?: string | null) => Boolean(v && /^#[0-9a-fA-F]{6}$/.test(v));

/** Cute jelly mascot: pure SVG + CSS, drag-to-play with spring-back. */
function JellyMascot({ color, size = 92 }: { color: string; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, dx: offset.x, dy: offset.y };
    setDragging(true);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const clamp = (v: number) => Math.max(-46, Math.min(46, v));
    setOffset({
      x: clamp(drag.current.dx + e.clientX - drag.current.x),
      y: clamp(drag.current.dy + e.clientY - drag.current.y),
    });
  };
  const onUp = () => { drag.current = null; setDragging(false); setOffset({ x: 0, y: 0 }); };

  const stretch = Math.min(0.28, Math.hypot(offset.x, offset.y) / 160);
  return (
    <div
      ref={ref}
      role="img"
      aria-label="Jelly mascot — drag to play"
      className={`t8-mascot select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      style={{
        width: size, height: size, touchAction: "pan-y",
        transform: `translate(${offset.x}px, ${offset.y}px) scale(${1 + stretch}, ${1 - stretch * 0.7})`,
        transition: dragging ? "none" : "transform .55s cubic-bezier(.34,1.8,.4,1)",
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <svg viewBox="0 0 120 120" className="t8-bob h-full w-full" aria-hidden="true">
        <ellipse cx="60" cy="108" rx="34" ry="7" fill="rgba(43,22,8,.18)" />
        <path d="M22 92 C16 58 30 26 60 24 C90 26 104 58 98 92 C96 102 86 106 60 106 C34 106 24 102 22 92 Z" fill={color} />
        <path d="M34 44 C40 32 52 28 60 28 C46 34 40 44 38 58 C34 52 32 48 34 44 Z" fill="rgba(255,255,255,.45)" />
        <path d="M60 24 C58 14 64 8 72 6 C70 14 66 20 60 24 Z" fill="#3FA34D" />
        <circle cx="46" cy="66" r="7" fill="#2B1608" />
        <circle cx="74" cy="66" r="7" fill="#2B1608" />
        <circle cx="48.5" cy="63.5" r="2.4" fill="#fff" />
        <circle cx="76.5" cy="63.5" r="2.4" fill="#fff" />
        <ellipse cx="34" cy="78" rx="7" ry="4.5" fill="rgba(255,120,150,.55)" />
        <ellipse cx="86" cy="78" rx="7" ry="4.5" fill="rgba(255,120,150,.55)" />
        <path d="M52 79 Q60 86 68 79" stroke="#2B1608" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default function Theme8Card({ business, viewCount }: { business: Theme8Business; viewCount: number }) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState("");
  const [cardUrl, setCardUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [pwaPrompt, setPwaPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  // Profession/brand colour: business themeColor wins, then logo palette,
  // then GrowX orange. Pastel tints derive via color-mix in CSS below.
  const brand = resolveBrandPalette(business);
  const accent = isHex(business.themeColor) && business.themeColor !== "#0ea5e9"
    ? business.themeColor!
    : isHex(brand.primary) ? brand.primary : "#FF7A00";

  const services = parseList<Service>(business.services);
  const gallery = parseList<string | { url?: string; title?: string }>(business.gallery)
    .map((item) => typeof item === "string" ? { url: item, title: "" } : item)
    .filter((item): item is { url: string; title?: string } => Boolean(item?.url));
  const rawSocial = business.socialLinks;
  let parsedSocial: unknown = rawSocial;
  if (typeof rawSocial === "string") {
    try { parsedSocial = JSON.parse(rawSocial); } catch { parsedSocial = null; }
  }
  const socials: Social[] = Array.isArray(parsedSocial)
    ? (parsedSocial as Social[]).filter((x) => x?.url)
    : parsedSocial && typeof parsedSocial === "object"
      ? Object.entries(parsedSocial).filter(([, url]) => Boolean(url)).map(([platform, url]) => ({ platform, url: String(url) }))
      : [];
  const social = (...names: string[]) => socials.find((x) => names.includes(x.platform.toLowerCase()));
  const instagram = social("instagram");
  const youtube = social("youtube");
  const facebook = social("facebook");
  const review = social("googlereview", "google", "review");
  const otherSocials = socials.filter(
    (x) => !["instagram", "youtube", "facebook", "googlereview", "google", "review", "whatsapp"].includes(x.platform.toLowerCase())
  );
  const whatsappNumber = (business.whatsapp || business.phone || "").replace(/\D/g, "");
  const waLink = (text: string) =>
    whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}` : undefined;
  const whatsappUrl = waLink(`Hello ${business.businessName}, I would like to enquire about your services.`);
  const reviewUrl = review?.url || (business.googlePlaceId ? `https://search.google.com/local/writereview?placeid=${business.googlePlaceId}` : undefined);
  const website = business.website ? (business.website.startsWith("http") ? business.website : `https://${business.website}`) : undefined;
  const mapsUrl = business.googleMapsUrl || (business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined);
  const aboutText = business.about || "";
  const aboutLong = aboutText.length > 320;

  const track = useCallback((type: string) => {
    try {
      const payload = JSON.stringify({ slug: business.slug, type });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/track", new Blob([payload], { type: "application/json" }));
      } else {
        fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(() => {});
      }
    } catch { /* analytics must never block the card */ }
  }, [business.slug]);

  useEffect(() => {
    const href = `${window.location.origin}/${business.slug}`;
    setCardUrl(href);
    const el = shareRef.current;
    if (!el) return;
    let done = false;
    const generate = async () => {
      if (done) return;
      done = true;
      try {
        const QRCode = (await import("qrcode")).default;
        setQrCodeUrl(await QRCode.toDataURL(href, {
          width: 240, margin: 2, errorCorrectionLevel: "M",
          color: { dark: "#2B1608", light: "#FFFFFF" },
        }));
      } catch { /* QR is a bonus, never a blocker */ }
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { generate(); io.disconnect(); }
      }, { rootMargin: "200px" });
      io.observe(el);
      return () => io.disconnect();
    }
    generate();
  }, [business.slug]);

  useEffect(() => {
    if (!business.googleReviewWidget || !reviewRef.current) return;
    const fragment = document.createRange().createContextualFragment(business.googleReviewWidget);
    reviewRef.current.innerHTML = "";
    reviewRef.current.appendChild(fragment);
  }, [business.googleReviewWidget]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const registerSW = () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); };
      if (document.readyState === "complete") registerSW();
      else window.addEventListener("load", registerSW);
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setPwaInstalled(standalone);
    setIsIOS(/iPad|iPhone|iPod/.test(window.navigator.userAgent) &&
      !(window as unknown as { MSStream?: unknown }).MSStream);
    const handler = (e: Event) => { e.preventDefault(); setPwaPrompt(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setPwaInstalled(true); setPwaPrompt(null); track("pwa_install"); };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [track]);

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowRight") setLightbox((i) => (i === null ? i : (i + 1) % gallery.length));
      if (e.key === "ArrowLeft") setLightbox((i) => (i === null ? i : (i - 1 + gallery.length) % gallery.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, gallery.length]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(cardUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  };

  const shareCard = async () => {
    track("share_click");
    try {
      if (navigator.share) await navigator.share({ title: business.businessName, url: cardUrl });
      else await copyLink();
    } catch { /* user cancelled */ }
  };

  const installApp = async () => {
    if (!pwaPrompt) return;
    track("pwa_install_click");
    await pwaPrompt.prompt();
    await pwaPrompt.userChoice.catch(() => null);
    setPwaPrompt(null);
  };

  const socialIcon = (platform: string) => {
    switch (platform.toLowerCase()) {
      case "instagram": return <Instagram className="h-4 w-4" />;
      case "facebook": return <Facebook className="h-4 w-4" />;
      case "youtube": return <Youtube className="h-4 w-4" />;
      case "linkedin": return <Linkedin className="h-4 w-4" />;
      case "twitter": case "x": return <Twitter className="h-4 w-4" />;
      case "telegram": return <Send className="h-4 w-4" />;
      case "tiktok": return <Music className="h-4 w-4" />;
      case "snapchat": return <Ghost className="h-4 w-4" />;
      default: return <Link2 className="h-4 w-4" />;
    }
  };

  const image = (src: string, alt: string, className = "") => (
    <Image src={src} alt={alt} fill sizes="(max-width: 768px) 100vw, 430px" className={`object-cover ${className}`} />
  );

  const quickActions = [
    business.phone && { label: "Call", href: `tel:${business.phone}`, icon: <Phone className="h-4 w-4" />, track: "call_click" },
    whatsappUrl && { label: "WhatsApp", href: whatsappUrl, icon: <MessageCircle className="h-4 w-4" />, track: "whatsapp_click", external: true },
    business.email && { label: "Email", href: `mailto:${business.email}`, icon: <Mail className="h-4 w-4" />, track: "email_click" },
    website && { label: "Website", href: website, icon: <Globe className="h-4 w-4" />, track: "website_click", external: true },
    mapsUrl && { label: "Directions", href: mapsUrl, icon: <MapPin className="h-4 w-4" />, track: "maps_click", external: true },
    { label: "Save Contact", href: `/api/vcard/${business.slug}`, icon: <Download className="h-4 w-4" />, track: "save_contact_click", download: true },
  ].filter(Boolean) as { label: string; href: string; icon: React.ReactNode; track: string; external?: boolean; download?: boolean }[];

  const detailRows: [string, string][] = [
    business.ownerName ? ["Owner", business.ownerName] : null,
    business.designation ? ["Designation", business.designation] : null,
    business.category ? ["Category", business.category] : null,
    business.yearEstd ? ["Established", business.yearEstd] : null,
    business.businessHours ? ["Timings", business.businessHours] : null,
    business.closingDay ? ["Closed", business.closingDay] : null,
    business.address ? ["Address", business.address] : null,
    business.phone ? ["Phone", business.phone] : null,
    business.email ? ["Email", business.email] : null,
  ].filter(Boolean) as [string, string][];

  return (
    <main
      className={`t8-root ${jellyFontClasses} min-h-screen overflow-x-hidden pb-24 text-[#2B1608]`}
      style={{ ["--t8-accent" as string]: accent, fontFamily: "var(--font-jelly-body), ui-sans-serif, system-ui, sans-serif" }}
    >
      <style>{`
        .t8-root { background: color-mix(in srgb, var(--t8-accent) 14%, #FFF8F1); }
        .t8-display { font-family: var(--font-jelly-display), ui-rounded, system-ui, sans-serif; font-weight: 400; letter-spacing: .01em; }
        .t8-hero { background: linear-gradient(160deg, color-mix(in srgb, var(--t8-accent) 62%, #FFFFFF), color-mix(in srgb, var(--t8-accent) 88%, #FFFFFF) 58%, var(--t8-accent)); }
        .t8-accent-bg { background: var(--t8-accent); color: #fff; }
        .t8-accent-text { color: color-mix(in srgb, var(--t8-accent) 78%, #2B1608); }
        .t8-chip { background: color-mix(in srgb, var(--t8-accent) 16%, #FFFFFF); color: color-mix(in srgb, var(--t8-accent) 80%, #2B1608); }
        .t8-card { background: #fff; border: 2px solid color-mix(in srgb, var(--t8-accent) 22%, #FFFFFF); border-radius: 28px; box-shadow: 0 10px 28px color-mix(in srgb, var(--t8-accent) 18%, transparent); }
        .t8-pill { border-radius: 999px; }
        .t8-root a:focus-visible,.t8-root button:focus-visible,.t8-root input:focus-visible,.t8-root textarea:focus-visible,.t8-root select:focus-visible { outline: 3px solid color-mix(in srgb, var(--t8-accent) 65%, #FFFFFF); outline-offset: 2px; }
        .t8-root ::selection { background: var(--t8-accent); color: #fff; }
        @media (prefers-reduced-motion: no-preference) {
          .t8-bob { animation: t8-bob 2.6s ease-in-out infinite; transform-origin: 50% 92%; }
          @keyframes t8-bob { 0%,100% { transform: translateY(0) scale(1,1); } 30% { transform: translateY(-7px) scale(.97,1.04); } 55% { transform: translateY(0) scale(1.05,.94); } 75% { transform: translateY(-3px) scale(.99,1.02); } }
          .t8-hover { transition: transform .22s cubic-bezier(.34,1.6,.4,1), box-shadow .22s ease; }
          .t8-hover:hover { transform: translateY(-3px) scale(1.01); }
          .t8-hover:active { transform: scale(.97,.93); }
        }
      `}</style>

      {/* HERO */}
      <section className="t8-hero relative overflow-hidden rounded-b-[44px] px-5 pb-9 pt-6 text-white">
        {business.coverPhoto && (
          <div className="absolute inset-0 opacity-25">{image(business.coverPhoto, `${business.businessName} cover`)}</div>
        )}
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            {business.category ? (
              <span className="t8-pill bg-white/25 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[.14em] backdrop-blur">
                {business.category}
              </span>
            ) : <span />}
            {business.showCardViews && (
              <span className="t8-pill inline-flex items-center gap-1.5 bg-black/20 px-3 py-1.5 text-[11px] font-bold backdrop-blur">
                <Eye className="h-3.5 w-3.5" /> {viewCount} views
              </span>
            )}
          </div>

          <div className="mt-5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              {business.logo ? (
                <div className="relative mb-3 h-20 w-20 overflow-hidden rounded-[26px] border-4 border-white/80 bg-white shadow-xl">
                  {image(business.logo, business.businessName)}
                </div>
              ) : null}
              <h1 className="t8-display text-[34px] leading-[1.05] drop-shadow-sm">{business.businessName}</h1>
              {(business.ownerName || business.designation) && (
                <p className="mt-1.5 text-sm font-bold text-white/95">
                  {[business.ownerName, business.designation].filter(Boolean).join(" · ")}
                </p>
              )}
              {(business.address || business.businessHours) && (
                <div className="mt-3 space-y-1 text-xs font-semibold text-white/90">
                  {business.address && <p className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{business.address}</p>}
                  {business.businessHours && <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 shrink-0" />{business.businessHours}{business.closingDay ? ` · Closed ${business.closingDay}` : ""}</p>}
                </div>
              )}
            </div>
            <div className="shrink-0 text-center">
              <JellyMascot color="#FFFFFF" size={88} />
              <p className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[.16em] text-white/85">Drag to play</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            {whatsappUrl && (
              <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")}
                className="t8-pill t8-hover flex min-h-12 items-center justify-center gap-2 bg-white px-4 text-sm font-extrabold text-[#2B1608] shadow-lg">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            )}
            {business.phone && (
              <a href={`tel:${business.phone}`} onClick={() => track("call_click")}
                className="t8-pill t8-hover flex min-h-12 items-center justify-center gap-2 bg-black/25 px-4 text-sm font-extrabold text-white backdrop-blur">
                <Phone className="h-4 w-4" /> Call Now
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-6 px-4 py-6">
        {/* QUICK ACTIONS */}
        <section className="flex flex-wrap justify-center gap-2.5" aria-label="Quick actions">
          {quickActions.map((a) => (
            <a key={a.label} href={a.href}
              {...(a.external ? { target: "_blank", rel: "noreferrer" } : {})}
              {...(a.download ? { download: true } : {})}
              onClick={() => track(a.track)}
              className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold">
              {a.icon}{a.label}
            </a>
          ))}
          {!pwaInstalled && pwaPrompt && (
            <button type="button" onClick={installApp} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold">
              <Download className="h-4 w-4" /> Install App
            </button>
          )}
        </section>

        {/* ABOUT + DETAILS */}
        {(aboutText || detailRows.length > 0) && (
          <section className="t8-card p-6">
            <p className="t8-accent-text text-[11px] font-extrabold uppercase tracking-[.22em]">About Us</p>
            <h2 className="t8-display mt-1.5 text-[26px] leading-tight">Hello, nice to meet you!</h2>
            {aboutText && (
              <>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#6B4A2F]">
                  {aboutLong && !aboutExpanded ? `${aboutText.slice(0, 320)}…` : aboutText}
                </p>
                {aboutLong && (
                  <button type="button" onClick={() => setAboutExpanded((v) => !v)} className="t8-accent-text mt-2 text-xs font-extrabold uppercase tracking-wide">
                    {aboutExpanded ? "Read less" : "Read more"}
                  </button>
                )}
              </>
            )}
            {detailRows.length > 0 && (
              <dl className="mt-5 space-y-2.5 border-t border-dashed border-[#2B1608]/10 pt-4 text-sm">
                {detailRows.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-6">
                    <dt className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#6B4A2F]">{k}</dt>
                    <dd className="text-right font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        {/* SERVICES */}
        {services.length > 0 && (
          <section>
            <div className="px-1">
              <p className="t8-accent-text text-[11px] font-extrabold uppercase tracking-[.22em]">What We Offer</p>
              <h2 className="t8-display mt-1 text-[28px] leading-tight">Our Services</h2>
            </div>
            <div className="mt-4 space-y-4">
              {services.map((service, i) => {
                const title = service.title || service.name || "Service";
                const enquiry = waLink(`Hello ${business.businessName}, I want to enquire about ${title}.`);
                return (
                  <article key={i} className="t8-card t8-hover overflow-hidden">
                    {service.image && (
                      <div className="relative aspect-[16/9]">{image(service.image, title)}</div>
                    )}
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="t8-display text-xl leading-snug">{title}</h3>
                        {service.price && <span className="t8-pill t8-chip shrink-0 px-3 py-1 text-sm font-extrabold">{service.price}</span>}
                      </div>
                      {service.description && (
                        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#6B4A2F]">{service.description}</p>
                      )}
                      {enquiry && (
                        <a href={enquiry} target="_blank" rel="noreferrer" onClick={() => track("service_enquiry_click")}
                          className="t8-pill t8-hover t8-accent-bg mt-4 inline-flex min-h-11 items-center gap-1.5 px-5 text-sm font-extrabold shadow-md">
                          Enquiry <ChevronRight className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* GALLERY */}
        {gallery.length > 0 && (
          <section>
            <div className="flex items-end justify-between px-1">
              <div>
                <p className="t8-accent-text text-[11px] font-extrabold uppercase tracking-[.22em]">Gallery</p>
                <h2 className="t8-display mt-1 text-[28px] leading-tight">Take a Look</h2>
              </div>
              <span className="t8-pill t8-chip px-3 py-1 text-xs font-extrabold">{gallery.length} photos</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {gallery.map((item, i) => (
                <button key={`${item.url}-${i}`} type="button" onClick={() => setLightbox(i)}
                  className={`t8-hover group relative overflow-hidden rounded-[24px] ${i === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"}`}
                  aria-label={`Open gallery image ${i + 1}`}>
                  {image(item.url, item.title || `Gallery ${i + 1}`, "transition duration-500 group-hover:scale-105")}
                  {item.title && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold text-white backdrop-blur">{item.title}</span>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* VIDEOS + SOCIAL */}
        {(youtube || instagram || facebook || otherSocials.length > 0) && (
          <section className="t8-card p-6">
            <p className="t8-accent-text text-[11px] font-extrabold uppercase tracking-[.22em]">Follow Along</p>
            <h2 className="t8-display mt-1.5 text-[26px] leading-tight">Watch &amp; Connect</h2>
            {youtube && (
              <a href={youtube.url} target="_blank" rel="noreferrer" onClick={() => track("youtube_click")}
                className="t8-pill t8-hover t8-accent-bg mt-4 inline-flex min-h-12 items-center gap-2 px-6 text-sm font-extrabold shadow-md">
                <Play className="h-4 w-4 fill-current" /> Watch Videos
              </a>
            )}
            <div className="mt-4 flex flex-wrap gap-2.5">
              {instagram && <a href={instagram.url} target="_blank" rel="noreferrer" onClick={() => track("instagram_click")} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold"><Instagram className="h-4 w-4" /> Instagram</a>}
              {facebook && <a href={facebook.url} target="_blank" rel="noreferrer" onClick={() => track("facebook_click")} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold"><Facebook className="h-4 w-4" /> Facebook</a>}
              {youtube && <a href={youtube.url} target="_blank" rel="noreferrer" onClick={() => track("youtube_click")} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold"><Youtube className="h-4 w-4" /> YouTube</a>}
              {otherSocials.map((s) => (
                <a key={s.platform} href={s.url} target="_blank" rel="noreferrer" onClick={() => track(`${s.platform.toLowerCase()}_click`)}
                  className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-4 text-sm font-extrabold capitalize">
                  {socialIcon(s.platform)} {s.platform}
                </a>
              ))}
            </div>
          </section>
        )}

        {/* GOOGLE REVIEWS */}
        {(reviewUrl || business.googleReviewWidget) && (
          <section className="t8-card p-6 text-center">
            {reviewUrl && (
              <>
                <div className="flex justify-center gap-1">
                  {[0, 1, 2, 3, 4].map((n) => <Star key={n} className="t8-accent-text h-5 w-5 fill-current" />)}
                </div>
                <h2 className="t8-display mt-3 text-[24px] leading-tight">Happy with our work?</h2>
                <p className="mt-1 text-sm text-[#6B4A2F]">Your kind words help more customers find us.</p>
                <a href={reviewUrl} target="_blank" rel="noreferrer" onClick={() => track("google_review_click")}
                  className="t8-pill t8-hover t8-accent-bg mt-4 inline-flex min-h-12 items-center gap-2 px-6 text-sm font-extrabold shadow-md">
                  <Star className="h-4 w-4" /> Write a Google Review
                </a>
              </>
            )}
            {business.googleReviewWidget && (
              <div className={reviewUrl ? "mt-6 text-left" : "text-left"}>
                <p className="t8-accent-text text-[11px] font-extrabold uppercase tracking-[.22em]">Customer Reviews</p>
                <div ref={reviewRef} className="mt-3 overflow-hidden rounded-[20px] bg-[#FFF8F1] p-3" />
              </div>
            )}
          </section>
        )}

        {/* ENQUIRY */}
        <section id="enquiry" className="t8-card overflow-hidden">
          <div className="t8-hero px-6 py-6 text-white">
            <p className="text-[11px] font-extrabold uppercase tracking-[.22em] text-white/85">Get in Touch</p>
            <h2 className="t8-display mt-1 text-[28px] leading-tight">Send an Enquiry</h2>
            <p className="mt-1 text-sm font-semibold text-white/90">Tell us what you need — we will get back to you soon.</p>
          </div>
          <form className="space-y-3 p-5" onSubmit={(e) => {
            e.preventDefault();
            track("enquiry_click");
            const f = e.currentTarget;
            const name = (f.elements.namedItem("t8name") as HTMLInputElement).value;
            const phone = (f.elements.namedItem("t8phone") as HTMLInputElement).value;
            const service = (f.elements.namedItem("t8service") as HTMLSelectElement).value;
            const msg = (f.elements.namedItem("t8message") as HTMLTextAreaElement).value;
            const text = `Hello ${business.businessName}! I'm ${name}. Phone: ${phone}. Interested in: ${service}. Details: ${msg}`;
            if (whatsappNumber) window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
            else if (business.email) window.location.href = `mailto:${business.email}?subject=${encodeURIComponent("Enquiry")}&body=${encodeURIComponent(text)}`;
          }}>
            <input name="t8name" required placeholder="Your name" className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-sm font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
            <input name="t8phone" required type="tel" placeholder="Phone number" className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-sm font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
            <select name="t8service" defaultValue={services[0]?.title || services[0]?.name || "General enquiry"} className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-sm font-semibold outline-none">
              {services.length > 0
                ? services.map((s, i) => <option key={i}>{s.title || s.name || `Service ${i + 1}`}</option>)
                : <><option>General enquiry</option><option>Price enquiry</option><option>Booking</option></>}
            </select>
            <textarea name="t8message" rows={3} placeholder="Anything else we should know?" className="w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 py-3 text-sm font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
            <button type="submit" className="t8-pill t8-hover t8-accent-bg flex min-h-12 w-full items-center justify-center gap-2 px-5 text-sm font-extrabold shadow-md">
              Send Enquiry <Send className="h-4 w-4" />
            </button>
            <p className="text-center text-[11px] font-semibold text-[#6B4A2F]">Your enquiry opens in WhatsApp or your email app.</p>
          </form>
        </section>

        {/* SHARE + INSTALL */}
        <section ref={shareRef} className="t8-card p-6 text-center">
          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-[28px] bg-[#FFF8F1] p-2">
            {qrCodeUrl
              ? <Image src={qrCodeUrl} alt={`QR code for ${business.businessName}`} width={160} height={160} unoptimized />
              : <Sparkles className="t8-accent-text h-10 w-10" />}
          </div>
          <h2 className="t8-display mt-4 text-[26px] leading-tight">Scan. Save. Share.</h2>
          <p className="mt-1 break-all text-xs font-semibold text-[#6B4A2F]">{cardUrl}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button type="button" onClick={shareCard} className="t8-pill t8-hover t8-accent-bg inline-flex min-h-11 items-center gap-2 px-5 text-sm font-extrabold shadow-md">
              <Share2 className="h-4 w-4" /> Share
            </button>
            <button type="button" onClick={copyLink} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-5 text-sm font-extrabold">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy Link"}
            </button>
            {!pwaInstalled && pwaPrompt && (
              <button type="button" onClick={installApp} className="t8-pill t8-hover t8-chip inline-flex min-h-11 items-center gap-2 px-5 text-sm font-extrabold">
                <Download className="h-4 w-4" /> Install App
              </button>
            )}
          </div>
          {!pwaInstalled && !pwaPrompt && isIOS && (
            <p className="mt-4 text-xs leading-6 text-[#6B4A2F]">
              Install on iPhone: tap the <strong>Share</strong> button in Safari, then <strong>Add to Home Screen</strong>.
            </p>
          )}
        </section>

        {/* FOOTER */}
        <footer className="px-2 pb-4 pt-2 text-center">
          <div className="flex justify-center"><JellyMascot color={accent} size={64} /></div>
          <p className="t8-display mt-1 text-xl">{business.businessName}</p>
          <p className="mt-1 text-[11px] font-extrabold uppercase tracking-[.2em] text-[#6B4A2F]">
            {business.category || "Digital Business Card"}
          </p>
          {socials.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              {socials.filter((s) => !["googlereview", "google", "review", "whatsapp"].includes(s.platform.toLowerCase())).map((s) => (
                <a key={s.platform} href={s.url} target="_blank" rel="noreferrer" aria-label={s.platform}
                  onClick={() => track(`${s.platform.toLowerCase()}_click`)}
                  className="t8-hover t8-chip flex h-11 w-11 items-center justify-center rounded-full">
                  {socialIcon(s.platform)}
                </a>
              ))}
            </div>
          )}
          <p className="mt-6 text-[11px] font-semibold text-[#6B4A2F]">
            Digital card by <Link href="/" className="t8-accent-text font-extrabold">GrowX Digital Card</Link>
          </p>
        </footer>
      </div>

      {/* STICKY MOBILE ACTION BAR */}
      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-[430px] grid-cols-4 gap-1 border-t-2 border-white/70 bg-white/90 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur" aria-label="Quick actions">
        {business.phone && <a href={`tel:${business.phone}`} onClick={() => track("call_click")} className="t8-hover flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10px] font-extrabold"><Phone className="t8-accent-text h-4 w-4" />Call</a>}
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")} className="t8-hover t8-accent-bg flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10px] font-extrabold shadow-md"><MessageCircle className="h-4 w-4" />WhatsApp</a>}
        <a href="#enquiry" className="t8-hover flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10px] font-extrabold"><CalendarDays className="t8-accent-text h-4 w-4" />Enquiry</a>
        <a href={`/api/vcard/${business.slug}`} download onClick={() => track("save_contact_click")} className="t8-hover flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[10px] font-extrabold"><Download className="t8-accent-text h-4 w-4" />Save</a>
      </nav>

      {/* LIGHTBOX */}
      {lightbox !== null && gallery[lightbox] && (
        <div role="dialog" aria-modal="true" aria-label="Gallery image" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 p-4" onClick={() => setLightbox(null)}>
          <button type="button" aria-label="Close" onClick={() => setLightbox(null)} className="absolute right-5 top-5 z-10 rounded-full border border-white/30 p-2.5 text-white"><X className="h-5 w-5" /></button>
          {gallery.length > 1 && <>
            <button type="button" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); setLightbox((lightbox - 1 + gallery.length) % gallery.length); }} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 p-2.5 text-white"><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" aria-label="Next image" onClick={(e) => { e.stopPropagation(); setLightbox((lightbox + 1) % gallery.length); }} className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 p-2.5 text-white"><ChevronRight className="h-5 w-5" /></button>
          </>}
          <div className="relative h-[82vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {image(gallery[lightbox].url, gallery[lightbox].title || "Expanded image", "object-contain")}
          </div>
          <p className="absolute bottom-5 left-1/2 -translate-x-1/2 text-xs font-bold tracking-[.2em] text-white/70">
            {lightbox + 1} / {gallery.length}{gallery[lightbox].title ? ` · ${gallery[lightbox].title}` : ""}
          </p>
        </div>
      )}
    </main>
  );
}
