"use client";

// Theme 7 — Wedding Photographer Portfolio
// Uses the same BusinessCard data contract and API routes as Theme 6.
// Design: cinematic charcoal, warm gold, editorial typography, large imagery.

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Camera, CalendarDays, Phone, MessageCircle, Download, Instagram,
  Youtube, Facebook, MapPin, Star, Play, ArrowUpRight, Send, Globe,
  Mail, ChevronRight,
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
  logo?: string | null;
  coverPhoto?: string | null;
  brandPalette?: string | null;
  about?: string | null;
  category?: string | null;
  yearEstd?: string | null;
  socialLinks?: unknown;
  services?: unknown;
  gallery?: unknown;
}

type Social = { platform: string; url: string };
type Service = { title?: string; name?: string; description?: string; price?: string; image?: string };

function parseList<T>(value: unknown): T[] {
  if (!value) return [];
  if (typeof value === "string") {
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
    catch { return []; }
  }
  return Array.isArray(value) ? value as T[] : [];
}

export default function Theme7Card({ business, viewCount: _viewCount }: { business: Theme7Business; viewCount: number }) {
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const services = parseList<Service>(business.services);
  const gallery = parseList<string | { url?: string; title?: string }>(business.gallery)
    .map((item) => typeof item === "string" ? { url: item, title: "Wedding story" } : item)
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
  const social = (name: string) => socials.find((x) => x.platform.toLowerCase() === name);
  const instagram = social("instagram");
  const youtube = social("youtube");
  const facebook = social("facebook");
  const review = social("googlereview") || social("google") || social("review");
  const whatsappNumber = (business.whatsapp || business.phone || "").replace(/\D/g, "");
  const whatsappUrl = whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello ${business.businessName}, I want to enquire about a photoshoot.`)}` : undefined;
  const reviewUrl = review?.url || (business.googlePlaceId ? `https://search.google.com/local/writereview?placeid=${business.googlePlaceId}` : undefined);
  const website = business.website ? (business.website.startsWith("http") ? business.website : `https://${business.website}`) : undefined;
  const track = (type: string) => {
    try { navigator.sendBeacon?.("/api/track", new Blob([JSON.stringify({ slug: business.slug, type })], { type: "application/json" })); }
    catch { /* analytics must never block the card */ }
  };
  const gold = "#D7AE62";
  const muted = "#B9B2A7";
  const image = (src: string, alt: string, className = "") => (
    <Image src={src} alt={alt} fill sizes="(max-width: 768px) 100vw, 700px" className={`object-cover ${className}`} />
  );

  return (
    <main className="t7-root min-h-screen overflow-x-hidden bg-[#11100F] text-[#F7F2E9]" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      <style>{`
        .t7-root { --t7-gold:${gold}; --t7-muted:${muted}; }
        .t7-sans { font-family: ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif; }
        .t7-outline { border:1px solid rgba(215,174,98,.35); }
        .t7-gold-button { background:linear-gradient(135deg,#F1D49A,#C18B3D); color:#17120B; }
        .t7-root a:focus-visible,.t7-root button:focus-visible,.t7-root input:focus-visible,.t7-root textarea:focus-visible { outline:2px solid #F1D49A; outline-offset:3px; }
        .t7-root ::selection { background:#D7AE62; color:#11100F; }
        @media(prefers-reduced-motion:no-preference){.t7-root .t7-hover{transition:transform .25s ease,border-color .25s ease}.t7-root .t7-hover:hover{transform:translateY(-3px);border-color:#D7AE62}}
      `}</style>

      {/* HERO */}
      <section className="relative isolate min-h-[590px] overflow-hidden md:min-h-[680px]">
        {business.coverPhoto ? image(business.coverPhoto, `${business.businessName} wedding photography cover`, "absolute inset-0 -z-20 opacity-65") : (
          <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_75%_30%,#59452D_0%,#211B15_35%,#11100F_72%)]" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#11100F] via-[#11100F]/75 to-[#11100F]/15" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#11100F] via-transparent to-black/25" />
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-10">
          <div className="flex items-center gap-3">
            {business.logo ? <div className="relative h-11 w-11 overflow-hidden rounded-full border border-[#D7AE62]/70">{image(business.logo, business.businessName)}</div> : <Camera className="h-9 w-9" style={{ color: gold }} />}
            <div><p className="t7-sans text-sm font-semibold tracking-[.16em] uppercase">{business.businessName}</p><p className="t7-sans text-[9px] tracking-[.32em] text-[#D7AE62]">WEDDING PHOTOGRAPHY</p></div>
          </div>
          <a href="#enquiry" className="t7-sans t7-outline rounded-full px-4 py-2 text-xs font-semibold tracking-wide">LET&apos;S TALK <ArrowUpRight className="ml-1 inline h-3.5 w-3.5" /></a>
        </header>
        <div className="mx-auto flex max-w-6xl items-center px-5 pb-24 pt-20 md:px-10 md:pt-28">
          <div className="max-w-2xl">
            <p className="t7-sans mb-4 text-xs font-semibold tracking-[.35em] text-[#D7AE62]">AUTHENTIC MOMENTS · TIMELESS STORIES</p>
            <h1 className="text-5xl leading-[1.02] tracking-[-.04em] md:text-7xl">Every love story<br /><em className="font-normal text-[#D7AE62]">deserves to be</em><br />remembered.</h1>
            <p className="t7-sans mt-6 max-w-lg text-sm leading-7 text-[#E4DCCF] md:text-base">{business.about || "We capture the real emotions, beautiful details and unforgettable moments of your wedding day."}</p>
            <div className="t7-sans mt-8 flex flex-wrap gap-3">
              <a href="#enquiry" className="t7-gold-button inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-bold"><CalendarDays className="h-4 w-4" /> Check Availability</a>
              {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")} className="t7-outline inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
            </div>
            <div className="t7-sans mt-12 flex flex-wrap gap-8 text-xs text-[#D8CDBD]"><span><strong className="block text-2xl text-[#D7AE62]">01</strong>YOUR STORY</span><span><strong className="block text-2xl text-[#D7AE62]">02</strong>OUR LENS</span><span><strong className="block text-2xl text-[#D7AE62]">∞</strong>FOREVER</span></div>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D7AE62]/70 to-transparent" />
      </section>

      {/* INTRO */}
      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-16 md:grid-cols-[.9fr_1.1fr] md:items-center md:px-10 md:py-24">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[2px] border border-[#D7AE62]/30 bg-[#27221C]">
          {gallery[0]?.url ? image(gallery[0].url, "Featured wedding photograph") : business.coverPhoto ? image(business.coverPhoto, "Featured wedding photograph") : <div className="flex h-full items-center justify-center"><Camera className="h-16 w-16 text-[#D7AE62]/40" /></div>}
          <div className="absolute bottom-4 left-4 border-l-2 border-[#D7AE62] bg-black/40 px-4 py-2"><p className="t7-sans text-[10px] tracking-[.25em]">THE ART OF</p><p className="text-xl italic">being together</p></div>
        </div>
        <div>
          <p className="t7-sans text-[11px] tracking-[.3em] text-[#D7AE62]">BEHIND THE CAMERA</p>
          <h2 className="mt-4 text-4xl leading-tight md:text-5xl">A little about<br /><em className="font-normal text-[#D7AE62]">the artist.</em></h2>
          <p className="t7-sans mt-6 text-sm leading-7 text-[#B9B2A7]">{business.about || `${business.ownerName || business.businessName} believes the best photographs are felt, not just seen. From quiet candid moments to grand celebrations, every frame is made with care.`}</p>
          <div className="t7-sans mt-8 grid grid-cols-2 gap-5 border-y border-white/10 py-6">
            <div><p className="text-2xl text-[#D7AE62]">{business.yearEstd ? `Since ${business.yearEstd}` : "Every season"}</p><p className="mt-1 text-[10px] tracking-[.2em] text-[#B9B2A7]">EXPERIENCE</p></div>
            <div><p className="text-2xl text-[#D7AE62]">Personal</p><p className="mt-1 text-[10px] tracking-[.2em] text-[#B9B2A7]">YOUR STORY, OUR FOCUS</p></div>
          </div>
          {business.address && <p className="t7-sans mt-5 flex items-center gap-2 text-xs text-[#B9B2A7]"><MapPin className="h-4 w-4 text-[#D7AE62]" />{business.address}</p>}
        </div>
      </section>

      {/* PORTFOLIO */}
      {gallery.length > 0 && <section className="border-y border-white/10 bg-[#181613] py-16 md:py-20">
        <div className="mx-auto max-w-6xl px-5 md:px-10"><div className="mb-8 flex items-end justify-between"><div><p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">SELECTED STORIES</p><h2 className="mt-2 text-4xl">The <em className="font-normal text-[#D7AE62]">Portfolio</em></h2></div><span className="t7-sans text-xs text-[#B9B2A7]">{gallery.length} MOMENTS</span></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5">{gallery.slice(0, 12).map((item, i) => <button key={`${item.url}-${i}`} type="button" onClick={() => setActiveImage(item.url)} className={`t7-hover group relative overflow-hidden bg-[#28231C] ${i === 0 ? "col-span-2 aspect-[1.65] md:col-span-1 md:row-span-2 md:aspect-[.72]" : "aspect-[.9]"}`} aria-label={`Open portfolio image ${i + 1}`}>{image(item.url, item.title || `Wedding portfolio ${i + 1}`, "transition duration-500 group-hover:scale-105") }<span className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent opacity-70" /><span className="absolute bottom-3 left-3 t7-sans text-[10px] tracking-[.18em] text-white">{item.title || `STORY 0${i + 1}`}</span></button>)}</div>
        </div>
      </section>}

      {/* SERVICES */}
      {services.length > 0 && <section className="mx-auto max-w-6xl px-5 py-16 md:px-10 md:py-20"><p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">WHAT WE CREATE</p><h2 className="mt-2 text-4xl">Our <em className="font-normal text-[#D7AE62]">Services</em></h2><div className="mt-8 grid gap-3 md:grid-cols-2">{services.map((service, i) => <article key={i} className="t7-hover t7-outline flex items-start gap-4 p-5"><span className="t7-sans text-sm text-[#D7AE62]">0{i + 1}</span><div className="min-w-0 flex-1"><h3 className="text-xl">{service.title || service.name || "Photography Service"}</h3>{service.description && <p className="t7-sans mt-2 text-xs leading-6 text-[#B9B2A7]">{service.description}</p>}{service.price && <p className="t7-sans mt-3 text-xs font-semibold text-[#D7AE62]">{service.price}</p>}</div><ChevronRight className="mt-1 h-4 w-4 text-[#D7AE62]" /></article>)}</div></section>}

      {/* FILMS + SOCIAL */}
      <section className="bg-[#181613] py-14"><div className="mx-auto grid max-w-6xl gap-8 px-5 md:grid-cols-2 md:items-center md:px-10">
        <div><p className="t7-sans text-[10px] tracking-[.3em] text-[#D7AE62]">MOVING MEMORIES</p><h2 className="mt-2 text-4xl">Relive the <em className="font-normal text-[#D7AE62]">feeling.</em></h2><p className="t7-sans mt-4 text-sm leading-7 text-[#B9B2A7]">Watch our wedding films and cinematic highlights.</p>{youtube && <a href={youtube.url} target="_blank" rel="noreferrer" onClick={() => track("youtube_click")} className="t7-gold-button t7-sans mt-6 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold"><Play className="h-4 w-4 fill-current" /> Watch Wedding Films</a>}</div>
        <div className="t7-outline flex min-h-48 flex-col justify-center p-7"><div className="flex flex-wrap gap-3">{instagram && <a href={instagram.url} target="_blank" rel="noreferrer" onClick={() => track("instagram_click")} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Instagram className="h-4 w-4 text-[#D7AE62]" /> Instagram</a>}{facebook && <a href={facebook.url} target="_blank" rel="noreferrer" onClick={() => track("facebook_click")} className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Facebook className="h-4 w-4 text-[#D7AE62]" /> Facebook</a>}{youtube && <a href={youtube.url} target="_blank" rel="noreferrer" className="t7-outline flex items-center gap-2 rounded-full px-4 py-3 text-sm"><Youtube className="h-4 w-4 text-[#D7AE62]" /> YouTube</a>}</div><p className="t7-sans mt-5 text-xs leading-6 text-[#B9B2A7]">Follow along for recent weddings, behind-the-scenes moments and new stories.</p></div>
      </div></section>

      {/* GOOGLE REVIEW */}
      {reviewUrl && <section className="mx-auto max-w-6xl px-5 py-14 md:px-10"><div className="t7-outline flex flex-col items-center justify-between gap-5 p-7 text-center md:flex-row md:px-10 md:text-left"><div><div className="flex justify-center gap-1 md:justify-start">{[0,1,2,3,4].map((n) => <Star key={n} className="h-4 w-4 fill-[#D7AE62] text-[#D7AE62]" />)}</div><h2 className="mt-3 text-2xl">Loved your photographs?</h2><p className="t7-sans mt-1 text-xs text-[#B9B2A7]">Your kind words help more couples find us.</p></div><a href={reviewUrl} target="_blank" rel="noreferrer" onClick={() => track("google_review_click")} className="t7-gold-button t7-sans inline-flex min-h-11 items-center gap-2 rounded-full px-6 text-sm font-bold"><Star className="h-4 w-4" /> Write a Google Review</a></div></section>}

      {/* ENQUIRY */}
      <section id="enquiry" className="bg-[#D7AE62] px-5 py-16 text-[#17120B] md:py-20"><div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[.85fr_1.15fr] md:items-center md:px-5"><div><p className="t7-sans text-[10px] font-bold tracking-[.3em]">LET&apos;S MAKE SOMETHING TIMELESS</p><h2 className="mt-3 text-4xl leading-tight md:text-5xl">Your date.<br /><em className="font-normal">Our next story.</em></h2><p className="t7-sans mt-5 max-w-sm text-sm leading-7 text-black/70">Tell us a little about your celebration. We&apos;ll get back to you to discuss availability and details.</p><div className="t7-sans mt-7 space-y-3 text-sm">{business.phone && <a href={`tel:${business.phone}`} onClick={() => track("call_click")} className="flex items-center gap-2"><Phone className="h-4 w-4" />{business.phone}</a>}{business.email && <a href={`mailto:${business.email}`} className="flex items-center gap-2"><Mail className="h-4 w-4" />{business.email}</a>}</div></div>
        <form className="space-y-3 rounded-sm bg-[#17120B] p-5 text-white md:p-7" onSubmit={(e) => { e.preventDefault(); track("enquiry_click"); const f = e.currentTarget; const name = (f.elements.namedItem("t7name") as HTMLInputElement).value; const phone = (f.elements.namedItem("t7phone") as HTMLInputElement).value; const date = (f.elements.namedItem("t7date") as HTMLInputElement).value; const type = (f.elements.namedItem("t7type") as HTMLSelectElement).value; const msg = (f.elements.namedItem("t7message") as HTMLTextAreaElement).value; const text = `Hello ${business.businessName}! I'm ${name}. Phone: ${phone}. Event date: ${date}. Event: ${type}. Details: ${msg}`; if (whatsappUrl) window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer"); else if (business.email) window.location.href = `mailto:${business.email}?subject=${encodeURIComponent("Wedding photography enquiry")}&body=${encodeURIComponent(text)}`; }}>
          <h3 className="text-2xl">Tell us about your day.</h3><div className="grid gap-3 sm:grid-cols-2"><input name="t7name" required placeholder="Your name" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm outline-none placeholder:text-white/50"/><input name="t7phone" required type="tel" placeholder="Phone number" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm outline-none placeholder:text-white/50"/><input name="t7date" type="date" aria-label="Event date" className="t7-sans min-h-12 w-full border border-white/20 bg-white/5 px-4 text-sm text-white [color-scheme:dark]"/><select name="t7type" defaultValue="Wedding" className="t7-sans min-h-12 w-full border border-white/20 bg-[#17120B] px-4 text-sm"><option>Wedding</option><option>Pre-wedding</option><option>Engagement</option><option>Other event</option></select></div><textarea name="t7message" rows={3} placeholder="Venue or anything else we should know?" className="t7-sans w-full border border-white/20 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-white/50"/><button type="submit" className="t7-gold-button t7-sans flex min-h-12 w-full items-center justify-center gap-2 px-5 text-sm font-bold">Send Enquiry <Send className="h-4 w-4" /></button><p className="t7-sans text-[10px] text-white/50">Your enquiry opens in WhatsApp or your email app.</p>
        </form>
      </div></section>

      {/* CONTACT / FOOTER */}
      <footer className="px-5 py-10 text-center"><div className="mx-auto max-w-4xl"><p className="text-2xl italic text-[#D7AE62]">{business.businessName}</p><p className="t7-sans mt-2 text-[10px] tracking-[.3em] text-[#B9B2A7]">CAPTURING MOMENTS. CREATING MEMORIES.</p><div className="t7-sans mt-6 flex flex-wrap justify-center gap-3">{whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")} className="t7-outline rounded-full px-4 py-2 text-xs"><MessageCircle className="mr-1 inline h-3.5 w-3.5" /> WhatsApp</a>}{business.phone && <a href={`tel:${business.phone}`} className="t7-outline rounded-full px-4 py-2 text-xs"><Phone className="mr-1 inline h-3.5 w-3.5" /> Call</a>}{website && <a href={website} target="_blank" rel="noreferrer" className="t7-outline rounded-full px-4 py-2 text-xs"><Globe className="mr-1 inline h-3.5 w-3.5" /> Website</a>}{business.googleMapsUrl && <a href={business.googleMapsUrl} target="_blank" rel="noreferrer" className="t7-outline rounded-full px-4 py-2 text-xs"><MapPin className="mr-1 inline h-3.5 w-3.5" /> Location</a>}<a href={`/api/vcard/${business.slug}`} download onClick={() => track("save_contact_click")} className="t7-outline rounded-full px-4 py-2 text-xs"><Download className="mr-1 inline h-3.5 w-3.5" /> Save Contact</a></div><div className="mt-8 border-t border-white/10 pt-5"><p className="t7-sans text-[10px] text-white/40">Digital portfolio by <Link href="/" className="text-[#D7AE62]">GrowX Digital Card</Link></p></div></div></footer>

      {activeImage && <div role="dialog" aria-modal="true" aria-label="Portfolio image" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 p-4" onClick={() => setActiveImage(null)}><button type="button" onClick={() => setActiveImage(null)} className="absolute right-5 top-5 rounded-full border border-white/30 px-4 py-2 text-sm">Close ✕</button><div className="relative h-[82vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>{image(activeImage, "Expanded wedding photograph", "object-contain")}</div></div>}
    </main>
  );
}
