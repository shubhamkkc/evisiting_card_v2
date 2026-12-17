"use client";

// Theme 7 — Wedding Photographer Portfolio
// Full-feature theme: every field/feature the other themes expose is
// rendered here too — cover, logo, owner/designation/category, about,
// business details (hours, closing day, year established), services with
// photos + per-service enquiry, full gallery with lightbox, videos,
// Google Reviews widget + review CTA, all social links, enquiry form,
// share card with QR, install-app (PWA), save contact, card views and
// click tracking. Design: cinematic charcoal, warm gold, editorial type.

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Camera, CalendarDays, Phone, MessageCircle, Download, Instagram,
  Youtube, Facebook, MapPin, Star, Play, ArrowUpRight, Send, Globe,
  Mail, ChevronRight, ChevronLeft, X, Clock, Eye, Share2, Copy, Check,
  Linkedin, Twitter, Music, Ghost, Link2,
} from "lucide-react";

interface Theme7Business {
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

const GOLD = "#D7AE62";
const MUTED = "#B9B2A7";

export default function Theme7Card({ business, viewCount }: { business: Theme7Business; viewCount: number }) {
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
  const whatsappUrl = waLink(`Hello ${business.businessName}, I want to enquire about a photoshoot.`);
  const reviewUrl = review?.url || (business.googlePlaceId ? `https://search.google.com/local/writereview?placeid=${business.googlePlaceId}` : undefined);
  const website = business.website ? (business.website.startsWith("http") ? business.website : `https://${business.website}`) : undefined;
  const mapsUrl = business.googleMapsUrl || (business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : undefined);
  const heroImage = business.coverPhoto || gallery[0]?.url;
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

  // QR for the share section — generated lazily when it scrolls into view.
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
          color: { dark: "#17120B", light: "#F7F2E9" },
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

  // Google Reviews widget embed, only when the business configured one.
  useEffect(() => {
    if (!business.googleReviewWidget || !reviewRef.current) return;
    const fragment = document.createRange().createContextualFragment(business.googleReviewWidget);
    reviewRef.current.innerHTML = "";
    reviewRef.current.appendChild(fragment);
  }, [business.googleReviewWidget]);

  // PWA install: register the service worker and capture the prompt.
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

  // Lightbox keyboard navigation.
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
      if (navigator.share) {
        await navigator.share({ title: business.businessName, url: cardUrl });
      } else {
        await copyLink();
      }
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
    <Image src={src} alt={alt} fill sizes="(max-width: 768px) 100vw, 700px" className={`object-cover ${className}`} />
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
    <main className="t7-root min-h-screen overflow-x-hidden bg-[#11100F] pb-20 text-[#F7F2E9] md:pb-0" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      <style>{`
        .t7-root { --t7-gold:${GOLD}; --t7-muted:${MUTED}; }
        .t7-sans { font-family: ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif; }
        .t7-outline { border:1px solid rgba(215,174,98,.35); }
        .t7-gold-button { background:linear-gradient(135deg,#F1D49A,#C18B3D); color:#17120B; }
        .t7-root a:focus-visible,.t7-root button:focus-visible,.t7-root input:focus-visible,.t7-root textarea:focus-visible,.t7-root select:focus-visible { outline:2px solid #F1D49A; outline-offset:3px; }
        .t7-root ::selection { background:#D7AE62; color:#11100F; }
        @media(prefers-reduced-motion:no-preference){.t7-root .t7-hover{transition:transform .25s ease,border-color .25s ease}.t7-root .t7-hover:hover{transform:translateY(-3px);border-color:#D7AE62}}
      `}</style>

      {/* HERO */}
      <section className="relative isolate min-h-[590px] overflow-hidden md:min-h-[680px]">
        {heroImage ? image(heroImage, `${business.businessName} cover`, "absolute inset-0 -z-20 opacity-65") : (
          <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_75%_30%,#59452D_0%,#211B15_35%,#11100F_72%)]" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#11100F] via-[#11100F]/75 to-[#11100F]/15" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#11100F] via-transparent to-black/25" />
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-10">
          <div className="flex items-center gap-3">
            {business.logo ? <div className="relative h-11 w-11 overflow-hidden rounded-full border border-[#D7AE62]/70">{image(business.logo, business.businessName)}</div> : <Camera className="h-9 w-9" style={{ color: GOLD }} />}
            <div>
              <p className="t7-sans text-sm font-semibold tracking-[.16em] uppercase">{business.businessName}</p>
              <p className="t7-sans text-[9px] tracking-[.32em] text-[#D7AE62]">{(business.category || "WEDDING PHOTOGRAPHY").toUpperCase()}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {business.showCardViews && (
              <span className="t7-sans t7-outline hidden items-center gap-1.5 rounded-full px-3 py-2 text-[11px] sm:inline-flex">
                <Eye className="h-3.5 w-3.5 text-[#D7AE62]" /> {viewCount} views
              </span>
            )}
            <a href="#enquiry" className="t7-sans t7-outline rounded-full px-4 py-2 text-xs font-semibold tracking-wide">LET&apos;S TALK <ArrowUpRight className="ml-1 inline h-3.5 w-3.5" /></a>
          </div>
        </header>
        <div className="mx-auto flex max-w-6xl items-center px-5 pb-24 pt-20 md:px-10 md:pt-28">
          <div className="max-w-2xl">
            <p className="t7-sans mb-4 text-xs font-semibold tracking-[.35em] text-[#D7AE62]">AUTHENTIC MOMENTS · TIMELESS STORIES</p>
            <h1 className="text-5xl leading-[1.02] tracking-[-.04em] md:text-7xl">Every love story<br /><em className="font-normal text-[#D7AE62]">deserves to be</em><br />remembered.</h1>
            {(business.ownerName || business.designation) && (
              <p className="t7-sans mt-5 text-sm tracking-wide text-[#E4DCCF]">
                {[business.ownerName, business.designation].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className="t7-sans mt-4 max-w-lg text-sm leading-7 text-[#E4DCCF] md:text-base">
              {aboutText ? (aboutLong && !aboutExpanded ? `${aboutText.slice(0, 220)}…` : aboutText)
                : "We capture the real emotions, beautiful details and unforgettable moments of your wedding day."}
            </p>
            <div className="t7-sans mt-8 flex flex-wrap gap-3">
              <a href="#enquiry" className="t7-gold-button inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-bold"><CalendarDays className="h-4 w-4" /> Check Availability</a>
              {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")} className="t7-outline inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
              {business.phone && <a href={`tel:${business.phone}`} onClick={() => track("call_click")} className="t7-outline inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold"><Phone className="h-4 w-4" /> Call Now</a>}
            </div>
            {(business.address || business.businessHours) && (
              <div className="t7-sans mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#D8CDBD]">
                {business.address && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#D7AE62]" />{business.address}</span>}
                {business.businessHours && <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-[#D7AE62]" />{business.businessHours}{business.closingDay ? ` · Closed ${business.closingDay}` : ""}</span>}
              </div>
            )}
            <div className="t7-sans mt-12 flex flex-wrap gap-8 text-xs text-[#D8CDBD]"><span><strong className="block text-2xl text-[#D7AE62]">01</strong>YOUR STORY</span><span><strong className="block text-2xl text-[#D7AE62]">02</strong>OUR LENS</span><span><strong className="block text-2xl text-[#D7AE62]">∞</strong>FOREVER</span></div>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D7AE62]/70 to-transparent" />
      </section>

      {/* QUICK ACTIONS */}
      <section className="border-b border-white/10 bg-[#141210]">
        <div className="t7-sans mx-auto flex max-w-6xl flex-wrap justify-center gap-2.5 px-5 py-5 md:px-10">
          {quickActions.map((a) => (
            <a key={a.label} href={a.href}
              {...(a.external ? { target: "_blank", rel: "noreferrer" } : {})}
              {...(a.download ? { download: true } : {})}
              onClick={() => track(a.track)}
              className="t7-outline t7-hover inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold">
              <span className="text-[#D7AE62]">{a.icon}</span>{a.label}
            </a>
          ))}
          {!pwaInstalled && pwaPrompt && (
            <button type="button" onClick={installApp} className="t7-outline t7-hover inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold">
              <Download className="h-4 w-4 text-[#D7AE62]" /> Install App
            </button>
          )}
        </div>
      </section>

      {/* INTRO / ABOUT */}
      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[.9fr_1.1fr] md:items-center md:px-10 md:py-24">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] border border-[#D7AE62]/30 bg-[#27221C]">
          {gallery[0]?.url ? image(gallery[0].url, "Featured photograph") : heroImage ? image(heroImage, "Featured photograph") : <div className="flex h-full items-center justify-center"><Camera className="h-16 w-16 text-[#D7AE62]/40" /></div>}
          <div className="absolute bottom-4 left-4 border-l-2 border-[#D7AE62] bg-black/40 px-4 py-2"><p className="t7-sans text-[10px] tracking-[.25em]">THE ART OF</p><p className="text-xl italic">being together</p></div>
        </div>
        <div>
          <p className="t7-sans text-[11px] tracking-[.3em] text-[#D7AE62]">BEHIND THE CAMERA</p>
          <h2 className="mt-4 text-4xl leading-tight md:text-5xl">A little about<br /><em className="font-normal text-[#D7AE62]">the artist.</em></h2>
          <p className="t7-sans mt-6 whitespace-pre-line text-sm leading-7 text-[#B9B2A7]">
            {aboutText
              ? (aboutLong && !aboutExpanded ? `${aboutText.slice(0, 320)}…` : aboutText)
              : `${business.ownerName || business.businessName} believes the best photographs are felt, not just seen. From quiet candid moments to grand celebrations, every frame is made with care.`}
          </p>
          {aboutLong && (
            <button type="button" onClick={() => setAboutExpanded((v) => !v)} className="t7-sans mt-3 text-xs font-semibold tracking-wide text-[#D7AE62]">
              {aboutExpanded ? "READ LESS" : "READ MORE"}
            </button>
          )}
          <div className="t7-sans mt-8 grid grid-cols-2 gap-5 border-y border-white/10 py-6">
            <div><p className="text-2xl text-[#D7AE62]">{business.yearEstd ? `Since ${business.yearEstd}` : "Every season"}</p><p className="mt-1 text-[10px] tracking-[.2em] text-[#B9B2A7]">EXPERIENCE</p></div>
            <div><p className="text-2xl text-[#D7AE62]">Personal</p><p className="mt-1 text-[10px] tracking-[.2em] text-[#B9B2A7]">YOUR STORY, OUR FOCUS</p></div>
          </div>
          {detailRows.length > 0 && (
            <dl className="t7-sans mt-6 space-y-2.5 text-sm">
              {detailRows.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-6">
                  <dt className="text-[11px] tracking-[.18em] text-[#B9B2A7]">{k.toUpperCase()}</dt>
                  <dd className="text-right font-medium text-[#E4DCCF]">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {/* PORTFOLIO — every gallery image */}
      {gallery.length > 0 && <section className="border-y border-white/10 bg-[#181613] py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10"><div className="mb-8 flex items-end justify-between"><div><p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">SELECTED STORIES</p><h2 className="mt-2 text-4xl">The <em className="font-normal text-[#D7AE62]">Portfolio</em></h2></div><span className="t7-sans text-xs text-[#B9B2A7]">{gallery.length} MOMENTS</span></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5">{gallery.map((item, i) => <button key={`${item.url}-${i}`} type="button" onClick={() => setLightbox(i)} className={`t7-hover group relative overflow-hidden bg-[#28231C] ${i === 0 ? "col-span-2 aspect-[1.65] md:col-span-1 md:row-span-2 md:aspect-[.72]" : "aspect-[.9]"}`} aria-label={`Open portfolio image ${i + 1}`}>{image(item.url, item.title || `Portfolio ${i + 1}`, "transition duration-500 group-hover:scale-105")}<span className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent opacity-70" /><span className="absolute bottom-3 left-3 t7-sans text-[10px] tracking-[.18em] text-white">{item.title || `STORY ${String(i + 1).padStart(2, "0")}`}</span></button>)}</div>
        </div>
      </section>}

      {/* SERVICES — with photos and per-service enquiry */}
      {services.length > 0 && <section className="mx-auto max-w-6xl px-5 py-16 md:px-10 md:py-20">
        <p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">WHAT WE CREATE</p>
        <h2 className="mt-2 text-4xl">Our <em className="font-normal text-[#D7AE62]">Services</em></h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service, i) => {
            const title = service.title || service.name || "Photography Service";
            const enquiry = waLink(`Hello ${business.businessName}, I want to enquire about ${title}.`);
            return (
              <article key={i} className="t7-hover t7-outline flex flex-col overflow-hidden bg-[#181613]">
                <div className="relative aspect-[4/3] bg-[#28231C]">
                  {service.image
                    ? image(service.image, title, "transition duration-500 hover:scale-105")
                    : <div className="flex h-full items-center justify-center"><Camera className="h-12 w-12 text-[#D7AE62]/40" /></div>}
                  <span className="t7-sans absolute left-3 top-3 bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-[#F1D49A]">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-xl">{title}</h3>
                  {service.description && <p className="t7-sans mt-2 flex-1 whitespace-pre-line text-xs leading-6 text-[#B9B2A7]">{service.description}</p>}
                  <div className="mt-4 flex items-center justify-between gap-3">
                    {service.price
                      ? <p className="t7-sans text-sm font-bold text-[#D7AE62]">{service.price}</p>
                      : <span />}
                    {enquiry && (
                      <a href={enquiry} target="_blank" rel="noreferrer" onClick={() => track("service_enquiry_click")}
                        className="t7-gold-button t7-sans inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold">
                        Enquiry <ChevronRight className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>}

      {/* FILMS + SOCIAL */}
      <section className="bg-[#181613] py-14"><div className="mx-auto grid max-w-6xl gap-8 px-5 md:grid-cols-2 md:items-center md:px-10">
        <div><p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">MOVING MEMORIES</p><h2 className="mt-2 text-4xl">Relive the <em className="font-normal text-[#D7AE62]">feeling.</em></h2><p className="t7-sans mt-4 text-sm leading-7 text-[#B9B2A7]">Watch our wedding films and cinematic highlights.</p>{youtube && <a href={youtube.url} target="_blank" rel="noreferrer" onClick={() => track("youtube_click")} className="t7-gold-button t7-sans mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold"><Play className="h-4 w-4 fill-current" /> Watch Wedding Films</a>}</div>
        <div className="t7-outline flex min-h-48 flex-col justify-center p-7">
          <div className="flex flex-wrap gap-3">
            {instagram && <a href={instagram.url} target="_blank" rel="noreferrer" onClick={() => track("instagram_click")} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Instagram className="h-4 w-4 text-[#D7AE62]" /> Instagram</a>}
            {facebook && <a href={facebook.url} target="_blank" rel="noreferrer" onClick={() => track("facebook_click")} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Facebook className="h-4 w-4 text-[#D7AE62]" /> Facebook</a>}
            {youtube && <a href={youtube.url} target="_blank" rel="noreferrer" onClick={() => track("youtube_click")} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Youtube className="h-4 w-4 text-[#D7AE62]" /> YouTube</a>}
            {otherSocials.map((s) => (
              <a key={s.platform} href={s.url} target="_blank" rel="noreferrer" onClick={() => track(`${s.platform.toLowerCase()}_click`)} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm capitalize">
                <span className="text-[#D7AE62]">{socialIcon(s.platform)}</span> {s.platform}
              </a>
            ))}
          </div>
          <p className="t7-sans mt-5 text-xs leading-6 text-[#B9B2A7]">Follow along for recent weddings, behind-the-scenes moments and new stories.</p>
        </div>
      </div></section>

      {/* GOOGLE REVIEWS */}
      {(reviewUrl || business.googleReviewWidget) && <section className="mx-auto max-w-6xl px-5 py-14 md:px-10">
        {reviewUrl && <div className="t7-outline flex flex-col items-center justify-between gap-5 p-7 text-center md:flex-row md:px-10 md:text-left"><div><div className="flex justify-center gap-1 md:justify-start">{[0,1,2,3,4].map((n) => <Star key={n} className="h-4 w-4 fill-[#D7AE62] text-[#D7AE62]" />)}</div><h2 className="mt-3 text-2xl">Loved your photographs?</h2><p className="t7-sans mt-1 text-xs text-[#B9B2A7]">Your kind words help more couples find us.</p></div><a href={reviewUrl} target="_blank" rel="noreferrer" onClick={() => track("google_review_click")} className="t7-gold-button t7-sans inline-flex min-h-11 items-center gap-2 rounded-full px-6 text-sm font-bold"><Star className="h-4 w-4" /> Write a Google Review</a></div>}
        {business.googleReviewWidget && (
          <div className="mt-8">
            <p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">CUSTOMER REVIEWS</p>
            <div ref={reviewRef} className="t7-sans mt-4 rounded-sm bg-[#F7F2E9] p-4 text-[#17120B]" />
          </div>
        )}
      </section>}

      {/* ENQUIRY */}
      <section id="enquiry" className="bg-[#D7AE62] px-5 py-16 text-[#17120B] md:py-20"><div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[.85fr_1.15fr] md:items-center md:px-5"><div><p className="t7-sans text-[10px] font-bold tracking-[.3em]">LET&apos;S MAKE SOMETHING TIMELESS</p><h2 className="mt-3 text-4xl leading-tight md:text-5xl">Your date.<br /><em className="font-normal">Our next story.</em></h2><p className="t7-sans mt-5 max-w-sm text-sm leading-7 text-black/70">Tell us a little about your celebration. We&apos;ll get back to you to discuss availability and details.</p><div className="t7-sans mt-7 space-y-3 text-sm">{business.phone && <a href={`tel:${business.phone}`} onClick={() => track("call_click")} className="flex items-center gap-2"><Phone className="h-4 w-4" />{business.phone}</a>}{business.email && <a href={`mailto:${business.email}`} onClick={() => track("email_click")} className="flex items-center gap-2"><Mail className="h-4 w-4" />{business.email}</a>}{business.address && <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{business.address}</p>}{business.businessHours && <p className="flex items-center gap-2"><Clock className="h-4 w-4" />{business.businessHours}{business.closingDay ? ` · Closed ${business.closingDay}` : ""}</p>}</div></div>
        <form className="space-y-3 rounded-sm bg-[#17120B] p-5 text-white md:p-7" onSubmit={(e) => { e.preventDefault(); track("enquiry_click"); const f = e.currentTarget; const name = (f.elements.namedItem("t7name") as HTMLInputElement).value; const phone = (f.elements.namedItem("t7phone") as HTMLInputElement).value; const date = (f.elements.namedItem("t7date") as HTMLInputElement).value; const type = (f.elements.namedItem("t7type") as HTMLSelectElement).value; const msg = (f.elements.namedItem("t7message") as HTMLTextAreaElement).value; const text = `Hello ${business.businessName}! I'm ${name}. Phone: ${phone}. Event date: ${date}. Event: ${type}. Details: ${msg}`; if (whatsappNumber) window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer"); else if (business.email) window.location.href = `mailto:${business.email}?subject=${encodeURIComponent("Photography enquiry")}&body=${encodeURIComponent(text)}`; }}>
          <h3 className="text-2xl">Tell us about your day.</h3><div className="grid gap-3 sm:grid-cols-2"><input name="t7name" required placeholder="Your name" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm outline-none placeholder:text-white/50"/><input name="t7phone" required type="tel" placeholder="Phone number" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm outline-none placeholder:text-white/50"/><input name="t7date" type="date" aria-label="Event date" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm text-white [color-scheme:dark]"/><select name="t7type" defaultValue={services[0]?.title || services[0]?.name || "Wedding"} className="t7-sans min-h-12 w-full border border-white/20 bg-[#17120B] px-4 text-sm">{services.length > 0 ? services.map((s, i) => <option key={i}>{s.title || s.name || `Service ${i + 1}`}</option>) : <><option>Wedding</option><option>Pre-wedding</option><option>Engagement</option><option>Other event</option></>}</select></div><textarea name="t7message" rows={3} placeholder="Venue or anything else we should know?" className="t7-sans w-full border border-white/20 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-white/50"/><button type="submit" className="t7-gold-button t7-sans flex min-h-12 w-full items-center justify-center gap-2 px-5 text-sm font-bold">Send Enquiry <Send className="h-4 w-4" /></button><p className="t7-sans text-[10px] text-white/50">Your enquiry opens in WhatsApp or your email app.</p>
        </form>
      </div></section>

      {/* SHARE CARD + INSTALL */}
      <section className="mx-auto max-w-6xl px-5 py-14 md:px-10">
        <div ref={shareRef} className="t7-outline grid items-center gap-8 p-7 md:grid-cols-[auto_1fr] md:p-10">
          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-sm bg-[#F7F2E9] p-2">
            {qrCodeUrl
              ? <Image src={qrCodeUrl} alt={`QR code for ${business.businessName}`} width={160} height={160} unoptimized />
              : <Camera className="h-10 w-10 text-[#17120B]/30" />}
          </div>
          <div className="text-center md:text-left">
            <p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">SHARE THIS CARD</p>
            <h2 className="mt-2 text-3xl">Scan. Save. <em className="font-normal text-[#D7AE62]">Share.</em></h2>
            <p className="t7-sans mt-3 break-all text-xs text-[#B9B2A7]">{cardUrl}</p>
            <div className="t7-sans mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
              <button type="button" onClick={shareCard} className="t7-gold-button inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold"><Share2 className="h-4 w-4" /> Share</button>
              <button type="button" onClick={copyLink} className="t7-outline inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold">
                {copied ? <Check className="h-4 w-4 text-[#D7AE62]" /> : <Copy className="h-4 w-4 text-[#D7AE62]" />} {copied ? "Copied" : "Copy Link"}
              </button>
              {!pwaInstalled && pwaPrompt && (
                <button type="button" onClick={installApp} className="t7-outline inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold"><Download className="h-4 w-4 text-[#D7AE62]" /> Install App</button>
              )}
            </div>
            {!pwaInstalled && !pwaPrompt && isIOS && (
              <p className="t7-sans mt-4 text-xs leading-6 text-[#B9B2A7]">
                Install on iPhone: tap the <strong className="text-[#E4DCCF]">Share</strong> button in Safari, then <strong className="text-[#E4DCCF]">Add to Home Screen</strong>.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* CONTACT / FOOTER */}
      <footer className="px-5 py-10 text-center"><div className="mx-auto max-w-4xl">
        {business.logo && <div className="relative mx-auto mb-4 h-14 w-14 overflow-hidden rounded-full border border-[#D7AE62]/70">{image(business.logo, business.businessName)}</div>}
        <p className="text-2xl italic text-[#D7AE62]">{business.businessName}</p>
        <p className="t7-sans mt-2 text-[10px] tracking-[.3em] text-[#B9B2A7]">CAPTURING MOMENTS. CREATING MEMORIES.</p>
        <div className="t7-sans mt-6 flex flex-wrap justify-center gap-3">
          {quickActions.map((a) => (
            <a key={a.label} href={a.href}
              {...(a.external ? { target: "_blank", rel: "noreferrer" } : {})}
              {...(a.download ? { download: true } : {})}
              onClick={() => track(a.track)}
              className="t7-outline rounded-full px-4 py-2 text-xs">
              <span className="mr-1 inline-block align-[-2px] text-[#D7AE62]">{a.icon}</span>{a.label}
            </a>
          ))}
        </div>
        {socials.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {socials.filter((s) => !["googlereview", "google", "review", "whatsapp"].includes(s.platform.toLowerCase())).map((s) => (
              <a key={s.platform} href={s.url} target="_blank" rel="noreferrer" aria-label={s.platform}
                onClick={() => track(`${s.platform.toLowerCase()}_click`)}
                className="t7-outline flex h-10 w-10 items-center justify-center rounded-full text-[#D7AE62]">
                {socialIcon(s.platform)}
              </a>
            ))}
          </div>
        )}
        <div className="mt-8 border-t border-white/10 pt-5"><p className="t7-sans text-[10px] text-white/40">Digital portfolio by <Link href="/" className="text-[#D7AE62]">GrowX Digital Card</Link></p></div>
      </div></footer>

      {/* STICKY MOBILE ACTION BAR */}
      <nav className="t7-sans fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[#D7AE62]/30 bg-[#141210]/95 backdrop-blur md:hidden" aria-label="Quick actions">
        {business.phone && <a href={`tel:${business.phone}`} onClick={() => track("call_click")} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"><Phone className="h-4 w-4 text-[#D7AE62]" />Call</a>}
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"><MessageCircle className="h-4 w-4 text-[#D7AE62]" />WhatsApp</a>}
        <a href="#enquiry" className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"><CalendarDays className="h-4 w-4 text-[#D7AE62]" />Enquiry</a>
        <a href={`/api/vcard/${business.slug}`} download onClick={() => track("save_contact_click")} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"><Download className="h-4 w-4 text-[#D7AE62]" />Save</a>
      </nav>

      {/* LIGHTBOX */}
      {lightbox !== null && gallery[lightbox] && (
        <div role="dialog" aria-modal="true" aria-label="Portfolio image" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 p-4" onClick={() => setLightbox(null)}>
          <button type="button" aria-label="Close" onClick={() => setLightbox(null)} className="absolute right-5 top-5 z-10 rounded-full border border-white/30 p-2.5"><X className="h-5 w-5" /></button>
          {gallery.length > 1 && <>
            <button type="button" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); setLightbox((lightbox - 1 + gallery.length) % gallery.length); }} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 p-2.5"><ChevronLeft className="h-5 w-5" /></button>
            <button type="button" aria-label="Next image" onClick={(e) => { e.stopPropagation(); setLightbox((lightbox + 1) % gallery.length); }} className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/30 p-2.5"><ChevronRight className="h-5 w-5" /></button>
          </>}
          <div className="relative h-[82vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {image(gallery[lightbox].url, gallery[lightbox].title || "Expanded photograph", "object-contain")}
          </div>
          <p className="t7-sans absolute bottom-5 left-1/2 -translate-x-1/2 text-xs tracking-[.2em] text-white/70">
            {lightbox + 1} / {gallery.length}{gallery[lightbox].title ? ` · ${gallery[lightbox].title}` : ""}
          </p>
        </div>
      )}
    </main>
  );
}
