"use client";

// Theme 8 — Jelly
// Full-feature card theme matching the jelly homepage: Bagel Fat One +
// Figtree, pastel profession-tinted background, bubbly rounded cards and
// buttons, and an interactive WebGL jelly with an animated Canvas fallback.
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
import styles from "./Theme8Card.module.css";
import { JellyGL, type GLEntity } from "@/components/jelly-gl";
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

/** A brand-coloured, shader-rendered jelly with inertial drag and shape morphing. */
function JellyMascot({ color, category }: { color: string; category?: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const split = useRef({at:-100,dir:1});
  const [changed, setChanged] = useState(false);
  const gesture = useRef({ id: -1, x: 0, y: 0, dx: 0, dy: 0, moved: false });
  const motion = useRef({ x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, squish: 0, vs: 0, pulse: 0, object: 0, previous: 0, mix: 1 });
  const role = category?.toLowerCase() || "";
  const shape = /dent|tooth/.test(role) ? 4
    : /photo|video|studio/.test(role) ? 2
    : /salon|barber/.test(role) ? 3
    : /gym|fitness/.test(role) ? 9
    : /school|educat|coach/.test(role) ? 10
    : /cafe|restaurant|food|bakery/.test(role) ? 11
    : /real estate|property|builder/.test(role) ? 14
    : /medical|health|clinic/.test(role) ? 15
    : /shop|retail|store/.test(role) ? 24
    : /dj|audio|music/.test(role) ? 6 : 8;
  const word = (category?.trim() || "HELLO").slice(0, 22).toUpperCase();

  useEffect(() => {
    const canvas = canvasRef.current, fallback = fallbackRef.current, stage = stageRef.current;
    if (!canvas || !fallback || !stage) return;
    let renderer: JellyGL | null = null;
    try { renderer = new JellyGL(canvas); } catch { /* Canvas 2D works without WebGL. */ }
    const ctx = fallback.getContext("2d");
    if (!renderer && !ctx) return;
    const rgb: [number, number, number] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
    const tint: [number, number, number] = rgb.map(v => Math.round(v * .24 + 255 * .76)) as [number, number, number];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const radii = new Float32Array(72).fill(1);
    let width = 0, height = 0, raf = 0, visible = true, disposed = false, last = 0;
    let didDraw = false;
    const state = motion.current;

    // Software renderer: the same spring physics with a deformable contour,
    // directional highlights, body caustic and shape interpolation.
    const paintFallback = (e: GLEntity, t: number, mini=false) => {
      if (!ctx) return false;
      const dpr = fallback.width / width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!mini) ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.font = "900 " + Math.min(64, width / Math.max(3, word.length * .51)) + "px Figtree, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(" + rgb.join(",") + ",.16)";
      if (!mini) ctx.fillText(word, width / 2, height * .43, width * .92);
      ctx.save(); ctx.translate(e.cx, e.cy + e.r); ctx.scale(1, .19);
      const ground = ctx.createRadialGradient(0, 0, 0, 0, 0, e.r * 1.3);
      ground.addColorStop(0, "rgba(" + rgb.join(",") + ",.35)"); ground.addColorStop(1, "transparent");
      ctx.fillStyle = ground; ctx.fillRect(-e.r * 1.4, -e.r * 1.4, e.r * 2.8, e.r * 2.8); ctx.restore();
      ctx.translate(e.cx, e.cy); ctx.rotate(e.rot); ctx.scale(e.sx, e.sy);
      const r = e.r;
      const profile = (object: number, a: number) => {
        const x = Math.cos(a), y = Math.sin(a);
        if (object === 0) return 1 + .035 * Math.sin(a * 3);
        if (object === 4) return 1 + .15 * Math.cos(a * 2) - .26 * Math.exp(-((a - Math.PI / 2) ** 2) / .16);
        const ax = object === 2 ? 1.08 : object === 8 ? .79 : .98;
        const ay = object === 2 ? .78 : 1.01;
        return Math.pow(Math.pow(Math.abs(x) / ax, 4) + Math.pow(Math.abs(y) / ay, 4), -.25);
      };
      const shapeMix = e.objectMix * e.objectMix * (3 - 2 * e.objectMix);
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = -Math.PI + i / 96 * Math.PI * 2;
        const dist = r * (profile(e.prevObject, a) * (1 - shapeMix) + profile(e.object, a) * shapeMix + .018 * Math.sin(a * 5 + t * 2.4));
        const x = Math.cos(a) * dist, y = Math.sin(a) * dist;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const body = ctx.createRadialGradient(-r * .38, -r * .46, r * .08, r * .06, r * .08, r * 1.18);
      body.addColorStop(0, "rgba(255,255,255,.94)"); body.addColorStop(.30, "rgba(" + rgb.join(",") + ",.49)");
      body.addColorStop(.77, "rgba(" + rgb.join(",") + ",.87)"); body.addColorStop(1, "rgba(" + rgb.map(v=>Math.round(v*.58)).join(",") + ",.97)");
      ctx.fillStyle = body; ctx.fill();
      ctx.lineWidth = Math.max(1, r * .023); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.stroke(); ctx.clip();
      const sheen = ctx.createLinearGradient(0, -r, 0, r);
      sheen.addColorStop(0, "rgba(255,255,255,.75)"); sheen.addColorStop(.33, "transparent"); sheen.addColorStop(.73, "transparent"); sheen.addColorStop(1, "rgba(255,255,255,.65)");
      ctx.fillStyle = sheen; ctx.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.beginPath(); ctx.ellipse(-r * .42, -r * .63, r * .24, r * .08, -.54, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-r * .67, -r * .37, r * .07, r * .11, .15, 0, Math.PI * 2); ctx.fill();
      if (e.object === 2 && shapeMix > .7) {
        ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = r * .07;
        ctx.beginPath(); ctx.arc(0, r * .08, r * .40, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#25151c";
      for (const x of [-.24, .24]) {
        ctx.beginPath(); ctx.ellipse(x * r, -r * .10, r * .053, r * .085 * Math.max(.13, 1 - e.blink), 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "#25151c"; ctx.lineWidth = r * .024; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-r * .09, r * .14); ctx.quadraticCurveTo(0, r * .23, r * .09, r * .14); ctx.stroke();
      ctx.restore();
      return true;
    };
    const render = (now: number) => {
      if (disposed || !visible || !width || !height) { raf = 0; return; }
      const t = now / 1000;
      const dt = last ? Math.min(.035, (now - last) / 1000) : 1 / 60;
      last = now;
      const still = reduced.matches;
      if (still) {
        state.x = state.y = state.vx = state.vy = state.squish = 0;
        state.mix = 1;
      } else {
        // Underdamped springs: position and squash settle independently.
        state.vx += ((state.tx - state.x) * 105 - state.vx * 12) * dt;
        state.vy += ((state.ty - state.y) * 105 - state.vy * 12) * dt;
        state.x += state.vx * dt;
        state.y += state.vy * dt;
        const stretch = Math.min(.35, Math.hypot(state.tx, state.ty) / 150) + state.pulse;
        state.vs += ((stretch - state.squish) * 95 - state.vs * 9) * dt;
        state.squish += state.vs * dt;
        state.pulse *= Math.exp(-dt * 7);
        state.mix = Math.min(1, state.mix + dt * 2.3);
      }
      const r = Math.min(width * .27, height * .32, 108);
      const bob = still ? 0 : Math.sin(t * 2.1) * 3;
      const squash = Math.max(-.16, Math.min(.4, state.squish));
      const entity: GLEntity = {
        cx: width / 2 + state.x, cy: height * .46 + state.y + bob, r, alpha: 1,
        color: rgb, sx: 1 + squash, sy: 1 / (1 + squash), rot: state.x * .003,
        feature: 0, featureScale: 1, eyeY: -.12,
        happy: gesture.current.id >= 0 ? 1 : .65,
        blink: still ? 0 : Math.max(0, 1 - Math.abs((t % 5.7) - 5.3) * 12),
        eyeSqueeze: Math.min(.5, Math.abs(squash)), glyph: "", droplets: 0, seed: 1,
        object: state.object, prevObject: state.previous, objectMix: state.mix, faceScale: 1, radii,
      };
      const age=t-split.current.at;
      const bodies=[entity];
      if (!still && age>=0 && age<2.2) {
        const f=Math.min(1,age*4,(2.2-age)*2.5);
        const spread=1-(1-f)**3;
        entity.r*=1-.14*spread;
        for(let j=0;j<3;j++){
          const a=j*2.094+age*split.current.dir*2.6;
          bodies.push({...entity,cx:entity.cx+(width*.39*Math.cos(a)-state.x)*spread,
            cy:entity.cy+(height*.33*Math.sin(a)-state.y)*spread,
            r:r*(.21+.045*j)*spread,sx:1,sy:1,rot:.25*Math.sin(a),object:0,prevObject:0,seed:j+2});
        }
      }
      if (renderer) {
        try {
          if (!renderer.render(bodies, { text: word, x: width / 2, y: height * .43,
            size: Math.min(66, width / Math.max(3, word.length * .49)), rot: -.045,
            color: tint, font: "Figtree, system-ui, sans-serif" }, still ? 0 : t, width, height, "Figtree, sans-serif")) renderer = null;
        } catch { renderer = null; }
      }
      if (!renderer && !paintFallback(entity, still ? 0 : t)) { setReady(false); raf = 0; return; }
      if (!renderer) for(const b of bodies.slice(1)) paintFallback(b,t,true);
      canvas.style.visibility = renderer ? "visible" : "hidden";
      fallback.style.visibility = renderer ? "hidden" : "visible";
      if (!didDraw) { didDraw = true; setReady(true); }
      raf = requestAnimationFrame(render);
    };
    const wake = () => { if (!raf && !disposed && visible ) { last = 0; raf = requestAnimationFrame(render); } };
    const resize = () => {
      const rect = stage.getBoundingClientRect();
      width = Math.round(rect.width); height = Math.round(rect.height);
      if (width && height) {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.15);
        renderer?.resize(width, height, dpr);
        fallback.width = Math.round(width * dpr); fallback.height = Math.round(height * dpr);
        fallback.style.width = width + "px"; fallback.style.height = height + "px";
      }
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(stage); resize();
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }, { rootMargin: "50px" });
    observer.observe(stage);
    document.addEventListener("visibilitychange", wake);
    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect(); observer.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [color, word]);

  const release = () => {
    gesture.current.id = -1;
    motion.current.tx = motion.current.ty = 0;
  };
  return (
    <button ref={stageRef} type="button"
      aria-label="Play with the glass jelly. Pull sideways to split or tap to change its shape."
      aria-pressed={changed}
      className="relative block w-full overflow-hidden rounded-[32px] cursor-grab active:cursor-grabbing select-none"
      style={{ height: "clamp(265px, 78vw, 390px)", touchAction: "pan-y",
        background: "radial-gradient(ellipse at 90% 0%, #ffdfac, transparent 52%),radial-gradient(ellipse at 5% 92%, #c7f6ed, transparent 48%),linear-gradient(145deg,color-mix(in srgb,var(--t8-accent) 50%,white),#fff5ed 56%,#e2ccff)" }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
      }}
      onPointerMove={e => {
        const g = gesture.current;
        if (g.id !== e.pointerId) return;
        g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
        if (!g.moved && (Math.abs(g.dx) < 6 || (e.pointerType === "touch" && Math.abs(g.dy) > Math.abs(g.dx)))) return;
        g.moved = true;
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
        motion.current.tx = Math.max(-62, Math.min(62, g.dx * .78));
        motion.current.ty = Math.max(-24, Math.min(24, g.dy * .48));
      }}
      onPointerUp={e=>{
        const g=gesture.current;
        if(g.id===e.pointerId && Math.abs(g.dx)> 60){
          split.current={at:performance.now()/1000,dir:Math.sign(g.dx)};
          motion.current.pulse=.4;
          motion.current.vx=-Math.sign(g.dx)*420;
        }
        release();
      }} onPointerCancel={release} onLostPointerCapture={release}
      onPointerLeave={() => { if (!gesture.current.moved) release(); }}
      onClick={e => {
        if (e.detail !== 0 && gesture.current.moved) { gesture.current.moved = false; return; }
        const state = motion.current;
        state.previous = state.object;
        state.object = state.object === 0 ? shape : 0;
        state.mix = 0; state.pulse = .26;
        setChanged(state.object !== 0);
      }}>
      {!ready && <div aria-hidden="true" className="absolute inset-0 grid place-items-center">
        <div className="grid h-36 w-40 place-items-center rounded-[45%_48%_42%_45%] shadow-xl"
          style={{ background: "radial-gradient(circle at 30% 22%, #fff, " + color + " 53%, color-mix(in srgb, " + color + " 60%, #25151c))" }}>
          <span className="text-2xl tracking-[.22em] text-[#25151c]">● ●</span>
        </div>
      </div>}
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ opacity: ready ? 1 : 0 }} />
      <canvas ref={fallbackRef} aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ opacity: ready ? 1 : 0 }} />
      <span className="absolute bottom-4 inset-x-0 text-center text-xs font-bold pointer-events-none" style={{ color: "var(--t8-strong)" }}>
        {ready ? "Pull sideways to split · Tap to transform" : "Brand jelly"}
      </span>
    </button>
  );
}

export default function Theme8Card({ business, viewCount }: { business: Theme8Business; viewCount: number }) {
  const [spot,setSpot]=useState(0);
  const startX=useRef(0);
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
  const featured=services[spot];
  const spotName=featured?.title || featured?.name || "Service";
  const step=(n:number)=>setSpot(i=>(i+n+services.length)%services.length);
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
    const url = new URL(`/${business.slug}`, window.location.origin);
    const currentSearch = new URLSearchParams(window.location.search);
    if (business.slug.startsWith("demo-") && currentSearch.get("theme") === "theme8") {
      url.searchParams.set("theme", "theme8");
    }
    const href = url.href;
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
    <div
      className={`${styles.card} min-h-screen overflow-x-clip`}
      style={{ ["--t8-accent" as string]: accent }}
    >
      <style>{`
        .t8-card {animation:t8Reveal linear both;animation-timeline:view();animation-range:entry 0% entry 24%}
        @keyframes t8Reveal{from{transform:translateY(26px) rotate(-1deg);opacity:.35}to{transform:none;opacity:1}}
        @keyframes t8Slide{from{transform:translateX(14px);opacity:.3}to{transform:none;opacity:1}}
        @supports not (animation-timeline:view()){.t8-card{animation:none}}
        @media(prefers-reduced-motion:reduce){.t8-card,.t8-feature{animation:none!important}}
      `}</style>
      <section className={styles.hero} aria-labelledby="t8-business-name">
        <JellyMascot color={accent} category={business.category} />
        {featured && <div className="relative mx-auto -mt-2 flex items-center gap-1 rounded-[28px] bg-[#27182d] p-2 text-white shadow-xl" style={{width:"96%",touchAction:"pan-y"}}
          onTouchStart={e=>{startX.current=e.touches[0].clientX}}
          onTouchEnd={e=>{const d=startX.current-e.changedTouches[0].clientX;if(Math.abs(d)>45)step(Math.sign(d))}}>
          {services.length>1 && <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10" aria-label="Previous service" onClick={()=>step(-1)}><ChevronLeft size={20}/></button>}
          <a key={spot} className="t8-feature flex min-w-0 flex-1 items-center justify-center gap-2 py-2 text-center" style={{animation:"t8Slide .32s ease-out",color:"white"}} href={`#t8service-${spot}`}>
            {featured.image && <span className="relative block size-12 shrink-0 overflow-hidden rounded-2xl">{image(featured.image,spotName)}</span>}
            <span aria-live="polite" className="min-w-0 break-words"><span className="block text-[10px] font-bold uppercase tracking-widest text-[#eed1ff]">Explore services · {spot+1}/{services.length}</span><strong className="block text-base leading-tight">{spotName}</strong></span>
          </a>
          {services.length>1 && <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10" aria-label="Next service" onClick={()=>step(1)}><ChevronRight size={20}/></button>}
        </div>}
        <div className={styles.identity} style={{ marginTop: 14 }}>
          <div className={styles.identityTop} style={{ minHeight: 0, justifyContent: "center" }}>
            {business.logo ? (
              <div className={styles.logo}>{image(business.logo, business.businessName, "object-contain")}</div>
            ) : (
              <div className={styles.logo} aria-hidden="true">{business.businessName.trim().charAt(0).toUpperCase()}</div>
            )}

          </div>
          {(business.category || business.showCardViews) && (
            <div className={styles.metadata} style={{ justifyContent: "center" }}>
              {business.category && <span>{business.category}</span>}
              {business.showCardViews && <span><Eye size={13} aria-hidden="true" /> {viewCount} views</span>}
            </div>
          )}
          <h1 id="t8-business-name" className="text-center">{business.businessName}</h1>
          {(business.ownerName || business.designation) && (
            <p className={`${styles.byline} text-center`}>{[business.ownerName, business.designation].filter(Boolean).join(" · ")}</p>
          )}
          {(business.address || business.businessHours) && (
            <div className={styles.details}>
              {business.address && <p><MapPin size={16} aria-hidden="true" />{business.address}</p>}
              {business.businessHours && <p><Clock size={16} aria-hidden="true" />{business.businessHours}{business.closingDay ? ` · Closed ${business.closingDay}` : ""}</p>}
            </div>
          )}
          {(whatsappUrl || business.phone) && (
            <div className={styles.actions}>
              {whatsappUrl && (
                <a className={styles.primary} href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => track("whatsapp_click")}>
                  <MessageCircle size={18} aria-hidden="true" /> WhatsApp
                </a>
              )}
              {business.phone && (
                <a className={styles.secondary} href={`tel:${business.phone}`} onClick={() => track("call_click")}>
                  <Phone size={17} aria-hidden="true" /> Call now
                </a>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="space-y-8 px-4 py-7 sm:px-6">
        {business.coverPhoto && <div className={styles.cover}>{image(business.coverPhoto, `${business.businessName} cover`)}</div>}
        {/* QUICK ACTIONS */}
        <section className="flex flex-wrap justify-center gap-2.5" aria-label="Quick actions">
          {quickActions.filter((a) => !["Call", "WhatsApp"].includes(a.label)).map((a) => (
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
            <h2 className="t8-display mt-1.5 text-[26px] leading-tight">Get to know us</h2>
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
                  <article key={i} id={`t8service-${i}`} className="t8-card t8-hover scroll-mt-6 overflow-hidden">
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
            <input name="t8name" autoComplete="name" aria-label="Your name" required placeholder="Your name" className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-base font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
            <input name="t8phone" autoComplete="tel" aria-label="Phone number" required type="tel" placeholder="Phone number" className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-base font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
            <select name="t8service" aria-label="Service" defaultValue={services[0]?.title || services[0]?.name || "General enquiry"} className="min-h-12 w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 text-base font-semibold outline-none">
              {services.length > 0
                ? services.map((s, i) => <option key={i}>{s.title || s.name || `Service ${i + 1}`}</option>)
                : <><option>General enquiry</option><option>Price enquiry</option><option>Booking</option></>}
            </select>
            <textarea name="t8message" aria-label="Message" rows={3} placeholder="Anything else we should know?" className="w-full rounded-[18px] border-2 border-[#2B1608]/10 bg-[#FFF8F1] px-4 py-3 text-base font-semibold outline-none placeholder:text-[#6B4A2F]/70" />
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
      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-[560px] auto-cols-fr grid-flow-col gap-1 border-t-2 border-white/70 bg-white/90 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur" aria-label="Quick actions">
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
    </div>
  );
}
