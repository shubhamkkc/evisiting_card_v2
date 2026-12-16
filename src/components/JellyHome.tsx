"use client";

/**
 * JellyHome — full-page jelly redesign of the GrowX Digital Card homepage.
 * ONE persistent canvas character lives across the whole scroll: it moves,
 * rescales, recolours and morphs shape per section with spring physics.
 * Original implementation; no external assets. Homepage only.
 */
import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight, QrCode, Share2, Smartphone, CheckCircle2, Palette,
  MessageCircle, Star, BadgePercent, ChevronLeft, ChevronRight,
} from "lucide-react";
import AutoScrollingIframe from "@/components/AutoScrollingIframe";

type Accessory = "lens" | "blades" | "tooth" | "ring" | "phone" | "note" | "leaf" | "check" | "clock" | "coin" | "question";
type Shape = {
  id: string; label: string; word: string; body: string; bg: string; ink: string;
  profile: (t: number) => number; accessory?: Accessory; desc?: string;
};

const TAU = Math.PI * 2;
const blob = (a: number, b: number, n: number) => (t: number) => 1 + a * Math.sin(n * t + b);

const ROLES: Shape[] = [
  { id: "sphere", label: "your business", word: "GROWX", body: "#FF7A00", bg: "#FFF1E6", ink: "#3B1D08", profile: blob(0.02, 0, 3), desc: "One jelly buddy for your whole business." },
  { id: "camera", label: "photographer", word: "PHOTO", body: "#7C5CFF", bg: "#EFEBFF", ink: "#241254", profile: (t) => 1 + 0.16 * Math.cos(2 * t) ** 3 - 0.05 * Math.sin(t), accessory: "lens", desc: "Packages, gallery and booking on WhatsApp — one link in your bio." },
  { id: "salon", label: "salon", word: "SALON", body: "#FF4D8D", bg: "#FFEAF3", ink: "#4A0E28", profile: (t) => 1 + 0.22 * Math.sin(2 * t + 0.6) ** 3, accessory: "blades", desc: "Services, prices and offers — customers book straight from your card." },
  { id: "dental", label: "dentist", word: "SMILE", body: "#22B8CF", bg: "#E6F8FB", ink: "#083B44", profile: (t) => 1 + 0.18 * Math.cos(t) - 0.22 * Math.max(0, Math.sin(t)) ** 2, accessory: "tooth", desc: "Clinic timings, treatments and Google Reviews in one tap." },
  { id: "banquet", label: "banquet hall", word: "SHADI", body: "#F5B301", bg: "#FFF6DE", ink: "#4A3400", profile: (t) => 0.92 + 0.1 * Math.sin(6 * t), accessory: "ring", desc: "Hall photos, capacity and enquiry form — shaadi season ready." },
  { id: "dj", label: "DJ", word: "MUSIC", body: "#2FBF71", bg: "#E7F8EF", ink: "#0B3D22", profile: (t) => 1 + 0.14 * Math.sin(4 * t + 1), accessory: "note", desc: "Videos, packages and call button — gigs book themselves." },
  { id: "mehndi", label: "mehndi artist", word: "MEHNDI", body: "#E4572E", bg: "#FDEEE7", ink: "#471806", profile: (t) => 1 + 0.2 * Math.sin(t + 0.4) ** 3, accessory: "leaf", desc: "Designs gallery and home-service booking on WhatsApp." },
  { id: "card", label: "digital card", word: "CARD", body: "#FF7A00", bg: "#FFF1E6", ink: "#3B1D08", profile: (t) => 1 + 0.28 * Math.cos(2 * t) ** 5 - 0.12 * Math.abs(Math.sin(t)), accessory: "phone", desc: "Your whole business. One link. ₹499/year." },
];

const SPECIAL: Record<string, Shape> = {
  check: { id: "check", label: "done", word: "DONE!", body: "#2FBF71", bg: "#E7F8EF", ink: "#0B3D22", profile: blob(0.03, 1, 3), accessory: "check" },
  clock: { id: "clock", label: "later", word: "LATER", body: "#5B8DEF", bg: "#EAF0FE", ink: "#12294D", profile: () => 1, accessory: "clock" },
  coin: { id: "coin", label: "pricing", word: "₹499", body: "#F5B301", bg: "#FFF6DE", ink: "#4A3400", profile: () => 1, accessory: "coin" },
  question: { id: "question", label: "faq", word: "Hmm", body: "#FF7A00", bg: "#FFF1E6", ink: "#3B1D08", profile: blob(0.04, 2, 4), accessory: "question" },
};

const KEYWORDS: Record<string, string> = {
  photo: "camera", photographer: "camera", camera: "camera", studio: "camera", wedding: "banquet",
  salon: "salon", beauty: "salon", hair: "salon", makeup: "salon", spa: "salon",
  dentist: "dental", dental: "dental", clinic: "dental", doctor: "dental", hospital: "dental",
  banquet: "banquet", hall: "banquet", shadi: "banquet", marriage: "banquet", party: "banquet",
  dj: "dj", music: "dj", sound: "dj", singer: "dj", band: "dj",
  mehndi: "mehndi", henna: "mehndi", artist: "mehndi",
  card: "card", shop: "card", store: "card", restaurant: "banquet", cafe: "banquet",
  gym: "dj", fitness: "dj", lawyer: "card", ca: "card", teacher: "card", tutor: "card",
};
const SUGGESTIONS = ["photographer", "salon", "dentist", "banquet hall", "DJ", "mehndi artist", "restaurant", "clinic"];

const DAY = [
  { time: "9 AM", word: "ENQUIRY", role: "camera", title: "Subah ki pehli enquiry", body: "Customer ne Instagram bio se tumhara card khola. Gallery dekhi, package pasand aaya — seedha WhatsApp par message.", prompt: "“Bhaiya, wedding shoot ka price?”" },
  { time: "1 PM", word: "BOOKING", role: "banquet", title: "Dopahar ki booking", body: "Hall ki photos aur capacity card par hi hai. Enquiry form bhara, date lock — bina das phone call ke.", prompt: "“25 Nov ke liye hall available hai?”" },
  { time: "6 PM", word: "REVIEW", role: "dental", title: "Shaam ka Google Review", body: "Kaam khatam, counter par QR scan — customer seedha tumhare Google Review page par. Ek aur 5-star.", prompt: "⭐⭐⭐⭐⭐ “Best service!”" },
  { time: "10 PM", word: "ORDER", role: "dj", title: "Raat ka order", body: "Dukaan band, card jaag raha hai. Raat ko aaya WhatsApp order subah tumhare phone par ready milega.", prompt: "“Kal ke liye DJ book karna hai”" },
];

const POWERS = ["Call", "WhatsApp", "Gallery", "Reviews", "Maps", "Enquiry"];

const APPROVALS = [
  "New lead aaya hai — use demo card ka link bhejun?",
  "Ek customer ne price poochha — ₹499/year wala plan bhejun?",
  "Google par naya review aaya — thank-you reply karun?",
  "Shaadi season aa raha hai — banquet demo share karun?",
];

const FAQS = [
  { q: "Digital Card hai kya, asal me?", a: "Ek link — card.growxdigitech.com/your-business — jisme tumhara number, WhatsApp, services, gallery, Google Review link, sab kuch hai. Instagram bio, WhatsApp ya QR code se share karo." },
  { q: "Free aur Paid me kya farak hai?", a: "Free me Theme 1, 1 service, 2 gallery photo aur 2 social link milte hain. Paid ₹499/year me saare 7+ themes, 10 services, 30 photos, unlimited links, cover photo, Google Review widget aur enquiry form." },
  { q: "Card banane me kitna time lagega?", a: "Free card khud minutes me bana sakte ho. Paid card hum tumhare liye ready karke dete hain — logo bhejo, colours logo se khud ban jayenge, WhatsApp button aur links hum set kar denge." },
  { q: "Payment kaise karna hai?", a: "WhatsApp par baat karo, card ka preview dekho, pasand aaye tab ₹499/year pay karo. India ke bahar $9/year — wahi card, wahi features." },
  { q: "Paper card ki jagah ye chalega?", a: "Paper card kho jata hai, ye link kabhi nahi khota. QR code counter par lagao ya printed card par chhapwao — scan karte hi poora business khul jata hai." },
];

type Piece = { x: number; y: number; vx: number; vy: number; role: number; born: number; happy: number };
type Target = { x: number; y: number; r: number; shape: Shape; word: string };

export default function JellyHome({ whatsappUrl }: { whatsappUrl: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [roleIdx, setRoleIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [typed, setTyped] = useState("");
  const [placeholder, setPlaceholder] = useState("photographer");
  const [pieces, setPieces] = useState(0);
  const [theme, setTheme] = useState({ bg: ROLES[0].bg, ink: ROLES[0].ink });
  const [approval, setApproval] = useState(0);
  const [approvalMsg, setApprovalMsg] = useState("");
  const [faqOpen, setFaqOpen] = useState(0);
  const [carousel, setCarousel] = useState(1);

  const S = useRef({
    shape: ROLES[0] as Shape, from: ROLES[0] as Shape, morph: 1,
    x: 0.5, y: 0.52, r: 0.30, tx: 0.5, ty: 0.52, tr: 0.30,
    word: "GROWX", squash: 0, squashV: 0, blink: 0, nextBlink: 2, happy: 0,
    dragX: 0, dragY: 0, dragging: false, downAt: 0, downX: 0, downY: 0, moved: 0,
    pieces: [] as Piece[], selected: -1, letter: "", t: 0, section: "hero",
    powers: 0, tilt: 0, role: 0, carousel: 1, approvalShape: "" as string,
    reduced: false, heroVisible: true,
  });

  const setShape = useCallback((shape: Shape, word?: string) => {
    const s = S.current;
    if (s.shape.id === shape.id && !word) return;
    s.from = s.shape; s.shape = shape; s.morph = 0; s.squashV += 2.4;
    s.word = word ?? shape.word;
    setTheme({ bg: shape.bg, ink: shape.ink });
  }, []);

  const setRole = useCallback((i: number) => {
    const idx = ((i % ROLES.length) + ROLES.length) % ROLES.length;
    S.current.role = idx; setRoleIdx(idx); setShape(ROLES[idx]);
  }, [setShape]);

  /* idle placeholder typing */
  useEffect(() => {
    if (typed) return;
    let word = 0, ch = 0, del = false, timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const w = SUGGESTIONS[word % SUGGESTIONS.length];
      if (!del) { ch++; if (ch >= w.length + 6) del = true; }
      else { ch--; if (ch <= 0) { del = false; word++; } }
      setPlaceholder(w.slice(0, Math.max(0, Math.min(ch, w.length))));
      timer = setTimeout(tick, del ? 45 : 95);
    };
    timer = setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [typed]);

  /* hero auto-cycle */
  useEffect(() => {
    if (paused || typed) return;
    const id = setInterval(() => {
      if (S.current.section === "hero" && S.current.heroVisible) setRole(S.current.role + 1);
    }, 2800);
    return () => clearInterval(id);
  }, [paused, typed, setRole]);

  /* scroll choreography targets */
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const s = S.current;
    const targets: Record<string, () => Target> = {
      hero: () => ({ x: 0.5, y: 0.54, r: 0.30, shape: ROLES[s.role], word: s.letter ? s.letter.toUpperCase() : ROLES[s.role].word }),
      carousel: () => ({ x: 0.5, y: 0.46, r: 0.27, shape: ROLES[s.carousel], word: ROLES[s.carousel].word }),
      powers: () => ({ x: 0.5, y: 0.42, r: 0.20, shape: ROLES[0], word: "POWERS" }),
      demos: () => ({ x: 0.86, y: 0.30, r: 0.13, shape: ROLES[7], word: "LIVE" }),
      steps: () => ({ x: 0.12, y: 0.34, r: 0.12, shape: ROLES[1], word: "STEPS" }),
      features: () => ({ x: 0.88, y: 0.36, r: 0.12, shape: ROLES[5], word: "SMART" }),
      why: () => ({ x: 0.12, y: 0.36, r: 0.12, shape: ROLES[2], word: "WHY?" }),
      approval: () => s.approvalShape
        ? { x: 0.5, y: 0.66, r: 0.24, shape: SPECIAL[s.approvalShape], word: SPECIAL[s.approvalShape].word }
        : { x: 0.5, y: 0.66, r: 0.20, shape: ROLES[0], word: "BOSS" },
      pricing: () => ({ x: 0.5, y: 0.30, r: 0.17, shape: SPECIAL.coin, word: "₹499" }),
      faq: () => ({ x: 0.5, y: 0.34, r: 0.20, shape: SPECIAL.question, word: "Hmm" }),
      footer: () => ({ x: 0.5, y: 0.44, r: 0.32, shape: ROLES[0], word: "GROWX" }),
    };
    const apply = (id: string) => {
      s.section = id;
      const t = (targets[id] ?? targets.hero)();
      s.tx = t.x; s.ty = t.y; s.tr = t.r;
      if (id !== "hero" || !s.letter) setShape(t.shape, t.word);
      if (id === "demos" || id === "footer") s.happy = 1;
    };
    const triggers: ScrollTrigger[] = [];
    Object.keys(targets).forEach((id) => {
      const el = document.getElementById(`jelly-${id}`);
      if (!el) return;
      triggers.push(ScrollTrigger.create({
        trigger: el, start: "top 55%", end: "bottom 45%",
        onEnter: () => apply(id), onEnterBack: () => apply(id),
      }));
    });
    /* day cards */
    DAY.forEach((d, i) => {
      const el = document.getElementById(`jelly-day-${i}`);
      if (!el) return;
      triggers.push(ScrollTrigger.create({
        trigger: el, start: "top 60%", end: "bottom 40%",
        onEnter: () => dayApply(d), onEnterBack: () => dayApply(d),
      }));
    });
    const dayApply = (d: (typeof DAY)[number]) => {
      s.section = "day"; s.tx = 0.5; s.ty = 0.94; s.tr = 0.34; s.tilt = 0.12;
      const role = ROLES.find((r) => r.id === d.role) ?? ROLES[0];
      setShape(role, d.word);
    };
    /* powers bud scrub */
    const powersEl = document.getElementById("jelly-powers");
    if (powersEl) {
      triggers.push(ScrollTrigger.create({
        trigger: powersEl, start: "top 80%", end: "bottom 20%", scrub: 0.6,
        onUpdate: (self) => { s.powers = Math.sin(self.progress * Math.PI); },
      }));
    }
    /* hero visibility */
    const heroEl = document.getElementById("jelly-hero");
    if (heroEl) {
      triggers.push(ScrollTrigger.create({
        trigger: heroEl, start: "top bottom", end: "bottom top",
        onToggle: (self) => { s.heroVisible = self.isActive; },
      }));
    }
    /* entrance */
    const ctx = gsap.context(() => {
      gsap.fromTo(".jelly-rise", { y: 46, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 1.1, ease: "elastic.out(1, 0.55)", stagger: 0.09, delay: 0.15 });
    }, rootRef);
    return () => { triggers.forEach((t) => t.kill()); ctx.revert(); };
  }, [setShape]);

  /* canvas engine — one persistent character */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = S.current;
    s.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), running = true;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const onVis = () => { running = !document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);

    const hexLerp = (a: string, b: string, k: number) => {
      const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
      const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
      return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",")})`;
    };

    const drawAccessory = (cx: number, cy: number, R: number, shape: Shape, t: number) => {
      ctx.save();
      ctx.strokeStyle = "rgba(36,18,7,0.85)"; ctx.fillStyle = "rgba(36,18,7,0.85)";
      ctx.lineWidth = Math.max(3, R * 0.05); ctx.lineCap = "round"; ctx.lineJoin = "round";
      switch (shape.accessory) {
        case "lens":
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.34, R * 0.26, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.34, R * 0.12, 0, TAU); ctx.fillStyle = "rgba(36,18,7,0.8)"; ctx.fill();
          break;
        case "blades":
          ctx.beginPath(); ctx.moveTo(cx - R * 0.3, cy + R * 0.55); ctx.lineTo(cx + R * 0.3, cy + R * 0.18);
          ctx.moveTo(cx + R * 0.3, cy + R * 0.55); ctx.lineTo(cx - R * 0.3, cy + R * 0.18); ctx.stroke();
          break;
        case "tooth":
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.22, cy + R * 0.3);
          ctx.quadraticCurveTo(cx, cy + R * 0.16, cx + R * 0.22, cy + R * 0.3);
          ctx.quadraticCurveTo(cx + R * 0.26, cy + R * 0.62, cx + R * 0.1, cy + R * 0.62);
          ctx.quadraticCurveTo(cx, cy + R * 0.44, cx - R * 0.1, cy + R * 0.62);
          ctx.quadraticCurveTo(cx - R * 0.26, cy + R * 0.62, cx - R * 0.22, cy + R * 0.3);
          ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fill();
          break;
        case "ring":
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.42, R * 0.2, 0, TAU);
          ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = R * 0.09; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx, cy + R * 0.08); ctx.lineTo(cx + R * 0.12, cy + R * 0.24); ctx.lineTo(cx - R * 0.12, cy + R * 0.24); ctx.closePath();
          ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
          break;
        case "note":
          ctx.font = `${R * 0.62}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fillText("♪", cx, cy + R * 0.42);
          break;
        case "leaf":
          ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.42, R * 0.13, R * 0.26, 0.5, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fill();
          break;
        case "phone":
          ctx.beginPath(); ctx.roundRect(cx - R * 0.2, cy + R * 0.14, R * 0.4, R * 0.56, R * 0.08);
          ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.6, R * 0.045, 0, TAU); ctx.fillStyle = shape.body; ctx.fill();
          break;
        case "check":
          ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = R * 0.17;
          ctx.beginPath(); ctx.moveTo(cx - R * 0.42, cy + R * 0.05); ctx.lineTo(cx - R * 0.12, cy + R * 0.38); ctx.lineTo(cx + R * 0.46, cy - R * 0.34); ctx.stroke();
          break;
        case "clock": {
          const a = t * 0.8;
          ctx.beginPath(); ctx.arc(cx - R * 0.62, cy - R * 0.78, R * 0.2, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(cx + R * 0.62, cy - R * 0.78, R * 0.2, 0, TAU); ctx.fill();
          ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = R * 0.09;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R * 0.5, cy + Math.sin(a) * R * 0.5);
          ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a * 12) * R * 0.34, cy + Math.sin(a * 12) * R * 0.34); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(cx - R * 0.4, cy + R * 0.95); ctx.lineTo(cx - R * 0.55, cy + R * 1.18);
          ctx.moveTo(cx + R * 0.4, cy + R * 0.95); ctx.lineTo(cx + R * 0.55, cy + R * 1.18);
          ctx.strokeStyle = "rgba(36,18,7,0.85)"; ctx.stroke();
          break;
        }
        case "coin":
          ctx.font = `${R * 0.95}px "Bagel Fat One", system-ui, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fillText("₹", cx, cy + R * 0.06);
          ctx.beginPath(); ctx.arc(cx, cy, R * 0.78, 0, TAU);
          ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = R * 0.05; ctx.stroke();
          break;
        case "question":
          ctx.font = `${R * 1.05}px "Bagel Fat One", system-ui, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fillText("?", cx, cy + R * 0.08);
          break;
      }
      ctx.restore();
    };

    const drawBlob = (
      cx: number, cy: number, R: number, from: Shape, to: Shape, morph: number,
      squash: number, t: number, happy: number, blink: number, letter: string, tilt = 0,
    ) => {
      const breathe = s.reduced ? 0 : Math.sin(t * 1.7) * 0.03;
      const sx = 1 + squash * 0.16 + breathe, sy = 1 - squash * 0.14 - breathe;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(tilt); ctx.translate(-cx, -cy);
      ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.94, R * 0.72, R * 0.14, 0, 0, TAU);
      ctx.fillStyle = "rgba(59,29,8,0.14)"; ctx.fill();
      const pts: [number, number][] = [];
      const N = 110;
      for (let i = 0; i < N; i++) {
        const th = (i / N) * TAU;
        const wob = s.reduced ? 0 : Math.sin(th * 5 + t * 2.6) * 0.012;
        const r = R * ((from.profile(th) * (1 - morph) + to.profile(th) * morph) + wob);
        pts.push([cx + Math.cos(th) * r * sx, cy + Math.sin(th) * r * sy]);
      }
      const path = new Path2D();
      pts.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
      path.closePath();
      const grad = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R * 1.25);
      grad.addColorStop(0, hexLerp(to.body, "#FFFFFF", 0.45));
      grad.addColorStop(0.55, to.body);
      grad.addColorStop(1, hexLerp(to.body, "#000000", 0.18));
      ctx.save(); ctx.globalAlpha = 0.94; ctx.fillStyle = grad; ctx.fill(path); ctx.restore();
      ctx.save(); ctx.clip(path);
      for (let i = 0; i < 7; i++) {
        const bx = cx + Math.sin(t * 0.5 + i * 2.4) * R * 0.55;
        const by = cy + ((t * 14 + i * 47) % (R * 1.7)) - R * 0.85;
        ctx.beginPath(); ctx.arc(bx, by, 3 + (i % 3) * 2.4, 0, TAU);
        ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(cx - R * 0.34, cy - R * 0.52, R * 0.34, R * 0.15, -0.6, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill();
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const a = t * (0.5 + i * 0.17) + i * 2.1;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * 1.22, cy + Math.sin(a) * R * 0.92, R * (0.055 + i * 0.018), 0, TAU);
        ctx.fillStyle = to.body; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
      }
      if (letter) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.font = `${R * 0.9}px "Bagel Fat One", system-ui, sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(letter.toUpperCase(), cx, cy + R * 0.42);
      } else if (to.accessory) {
        drawAccessory(cx, cy, R, to, t);
      }
      /* eyes — skip when accessory occupies face centre */
      if (!["check", "coin", "question", "clock"].includes(to.accessory ?? "")) {
        const eyeY = cy - R * 0.14, eyeDX = R * 0.3;
        const squeeze = morph < 1 ? Math.sin(morph * Math.PI) : 0;
        const open = Math.max(0.06, (1 - blink) * (1 - squeeze * 0.92));
        ctx.strokeStyle = "#241207"; ctx.fillStyle = "#241207";
        ctx.lineWidth = Math.max(3, R * 0.045); ctx.lineCap = "round";
        [-1, 1].forEach((side) => {
          const ex = cx + side * eyeDX;
          if (happy > 0.4) {
            ctx.beginPath(); ctx.arc(ex, eyeY + R * 0.05, R * 0.13, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.ellipse(ex, eyeY, R * 0.085, R * 0.14 * open, 0, 0, TAU); ctx.fill();
            if (open > 0.4) { ctx.beginPath(); ctx.arc(ex + R * 0.03, eyeY - R * 0.05, R * 0.028, 0, TAU); ctx.fillStyle = "#fff"; ctx.fill(); ctx.fillStyle = "#241207"; }
          }
        });
        if (!to.accessory) {
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.1, R * 0.16, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        }
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      s.t += dt;
      const w = window.innerWidth, h = window.innerHeight;
      s.morph = Math.min(1, s.morph + dt * 1.9);
      s.squashV += (-90 * s.squash - 7.5 * s.squashV) * dt;
      s.squash += s.squashV * dt;
      s.happy = Math.max(0, s.happy - dt * 0.7);
      s.nextBlink -= dt;
      if (s.nextBlink <= 0) { s.blink = 1; s.nextBlink = 2.2 + Math.random() * 2.4; }
      s.blink = Math.max(0, s.blink - dt * 7);
      if (!s.dragging) { s.dragX *= Math.pow(0.001, dt); s.dragY *= Math.pow(0.001, dt); }
      /* lerp toward section target — lag sells mass */
      const k = s.reduced ? 1 : 1 - Math.pow(0.0015, dt);
      s.x += (s.tx - s.x) * k; s.y += (s.ty - s.y) * k; s.r += (s.tr - s.r) * k;
      s.tilt *= Math.pow(0.05, dt);

      ctx.clearRect(0, 0, w, h);
      const R = Math.min(w, h) * s.r;
      const cx = w * s.x + s.dragX;
      const cy = h * s.y + s.dragY + (s.reduced ? 0 : Math.sin(s.t * 1.4) * 6);

      /* giant blurred word behind blob */
      ctx.save();
      ctx.font = `${Math.min(w * 0.26, 210)}px "Bagel Fat One", system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.globalAlpha = 0.15 + s.morph * 0.09;
      ctx.fillStyle = s.shape.ink;
      ctx.filter = "blur(2px)";
      ctx.fillText(s.word, cx, cy - R * 0.1);
      ctx.restore();

      /* powers minis budding */
      if (s.powers > 0.02 && s.section === "powers") {
        POWERS.forEach((label, i) => {
          const a = (i / POWERS.length) * TAU - Math.PI / 2;
          const dist = R * 2.1 * s.powers;
          const mx = cx + Math.cos(a) * dist, my = cy + Math.sin(a) * dist * 0.82;
          const mini = ROLES[(i + 1) % ROLES.length];
          drawBlob(mx, my, R * 0.42 * s.powers, mini, mini, 1, Math.sin(s.t * 3 + i) * 0.2, s.t + i, s.powers, s.blink, "");
          ctx.save();
          ctx.font = `700 ${Math.max(12, R * 0.17)}px Figtree, system-ui, sans-serif`;
          ctx.textAlign = "center"; ctx.fillStyle = s.shape.ink;
          ctx.globalAlpha = s.powers;
          ctx.fillText(label, mx, my + R * 0.62 * s.powers);
          ctx.restore();
        });
      }

      drawBlob(cx, cy, R, s.from, s.shape, easeOutBack(s.morph), s.squash, s.t, s.happy, s.blink,
        s.section === "hero" ? s.letter : "", s.tilt);

      /* torn pieces (hero) */
      s.pieces.forEach((p, i) => {
        const slotX = w * (0.16 + (i % 4) * 0.22), slotY = h * 0.86;
        p.vx += (slotX - p.x) * 26 * dt; p.vy += (slotY - p.y) * 26 * dt;
        p.vx *= Math.pow(0.002, dt); p.vy *= Math.pow(0.002, dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        const pr = ROLES[p.role];
        drawBlob(p.x, p.y, Math.min(w, h) * 0.30 * 0.42, pr, pr, 1, Math.sin(s.t * 3 + p.born) * 0.25, s.t + p.born, p.happy, s.blink, "");
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  /* hero pointer interactions */
  const onPointerDown = (e: React.PointerEvent) => {
    const s = S.current;
    s.dragging = true; s.downAt = performance.now(); s.downX = e.clientX; s.downY = e.clientY; s.moved = 0;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = S.current;
    if (!s.dragging) return;
    const dx = e.clientX - s.downX, dy = e.clientY - s.downY;
    s.moved = Math.max(s.moved, Math.hypot(dx, dy));
    s.dragX = dx * 0.45; s.dragY = dy * 0.45;
    if (s.moved > window.innerWidth * 0.34 && s.pieces.length < 4) {
      s.pieces.push({
        x: window.innerWidth / 2 + dx * 0.5, y: window.innerHeight * 0.54 + dy * 0.5,
        vx: dx * 2, vy: dy * 2, role: s.role, born: s.t, happy: 1,
      });
      s.happy = 1; s.squashV += 3;
      setPieces(s.pieces.length); s.selected = s.pieces.length - 1;
      s.dragging = false; s.dragX = 0; s.dragY = 0;
    }
  };
  const onPointerUp = () => {
    const s = S.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (s.moved < 8 && performance.now() - s.downAt < 350) { s.happy = 1; setRole(s.role + 1); }
    else s.squashV += 2.6;
  };

  const onType = (v: string) => {
    setTyped(v);
    const s = S.current;
    const word = v.trim().toLowerCase();
    if (!word) { s.letter = ""; setShape(ROLES[s.role]); return; }
    const hit = Object.keys(KEYWORDS).find((k) => word.startsWith(k) || k.startsWith(word));
    if (hit) {
      s.letter = "";
      const idx = ROLES.findIndex((r) => r.id === KEYWORDS[hit]);
      if (s.selected >= 0 && s.pieces[s.selected]) { s.pieces[s.selected].role = idx; s.pieces[s.selected].happy = 1; }
      else setRole(idx);
    } else {
      s.letter = word[0]; s.squashV += 0.8;
      setShape(ROLES[s.role], word[0].toUpperCase());
    }
  };

  const merge = () => {
    const s = S.current;
    s.pieces = []; s.selected = -1; s.happy = 1; s.squashV += 3;
    setPieces(0);
  };

  const moveCarousel = (dir: number) => {
    const next = ((S.current.carousel + dir) % ROLES.length + ROLES.length) % ROLES.length;
    S.current.carousel = next; setCarousel(next);
    S.current.squashV += 2.6;
    setShape(ROLES[next]);
  };

  const answerApproval = (yes: boolean) => {
    const s = S.current;
    s.approvalShape = yes ? "check" : "clock";
    s.happy = yes ? 1 : 0;
    setApprovalMsg(yes ? "Done! Jelly ne bhej diya. 🎉" : "Theek hai, baad me phir poochhunga. ⏰");
    setShape(SPECIAL[s.approvalShape]);
  };
  const nextApproval = () => {
    S.current.approvalShape = "";
    setApprovalMsg("");
    setApproval((a) => (a + 1) % APPROVALS.length);
    setShape(ROLES[0], "BOSS");
  };

  const role = ROLES[roleIdx];
  const ink = theme.ink;

  const pill = "jelly-pill inline-block font-black uppercase tracking-wide shadow-xl transition hover:brightness-110";
  const sectionHead = (eyebrow: string, title: string, sub?: string) => (
    <div className="relative z-10 mx-auto max-w-2xl px-4 text-center">
      <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] shadow-inner" style={{ color: ink }}>
        <span className="size-2 rounded-full bg-[#FF7A00]" /> {eyebrow}
      </p>
      <h2 className="jelly-display mb-4 text-4xl leading-[1.05] md:text-6xl" style={{ color: ink }}>{title}</h2>
      {sub && <p className="text-lg font-medium opacity-70" style={{ color: ink }}>{sub}</p>}
    </div>
  );

  return (
    <div ref={rootRef} className="jelly-home relative overflow-x-clip transition-colors duration-[900ms]" style={{ backgroundColor: theme.bg }}>
      {/* persistent jelly canvas */}
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[25]" aria-hidden="true" />

      {/* frosted pill nav */}
      <nav className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-full bg-white/60 py-2 pr-2 pl-5 shadow-lg backdrop-blur-xl transition-colors duration-700 sm:inset-x-6">
        <div className="flex flex-col leading-none">
          <span className="jelly-display text-lg sm:text-xl" style={{ color: ink }}>
            Grow<span className="text-[#FF7A00]">X</span> Digital Card
          </span>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.25em] opacity-50" style={{ color: ink }}>By GrowX Digitech</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href="#pricing" className="hidden text-sm font-bold opacity-70 transition hover:opacity-100 sm:block" style={{ color: ink }}>Pricing</Link>
          <Link href="/signup" className={`${pill} bg-[#2A1503] px-4 py-2.5 text-xs text-white sm:px-5 sm:text-sm`}>Create Free Card</Link>
        </div>
      </nav>

      <main className="relative">
        {/* 1 — HERO */}
        <section id="jelly-hero" className="relative flex min-h-svh flex-col items-center justify-start px-4 pt-28 pb-14 text-center">
          <div className="relative z-10 max-w-4xl">
            <p className="jelly-rise mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] shadow-inner" style={{ color: ink }}>
              <span className="size-2 rounded-full bg-[#FF7A00]" /> Digital Visiting Card · By GrowX Digitech
            </p>
            <h1 className="jelly-rise jelly-display mb-4 text-5xl leading-[1.02] md:text-7xl" style={{ color: ink }}>
              One link. Your business.
              <span className="block text-[#FF7A00]">Your whole world.</span>
            </h1>
            <p className="jelly-rise mx-auto max-w-2xl text-lg font-medium opacity-70" style={{ color: ink }}>
              Meet your card buddy — tap him, drag him, type your profession.
              He turns into whatever your business needs.
            </p>
          </div>

          <div
            className="relative z-10 h-[42svh] w-full max-w-3xl cursor-pointer touch-pan-y select-none"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
            role="img" aria-label={`Jelly character as ${role.label}. Tap to change, drag far to tear off a piece.`}
          >
            <button
              onClick={(e) => { e.stopPropagation(); setPaused((p) => !p); }}
              onPointerDown={(e) => e.stopPropagation()}
              className="jelly-pill absolute bottom-2 left-1 z-10 bg-white/80 px-4 py-2 text-sm font-bold shadow"
              style={{ color: ink }} aria-label={paused ? "Play auto-change" : "Pause auto-change"}
            >
              {paused ? "▶ Play" : "⏸ Pause"}
            </button>
            <p className="absolute right-1 bottom-3 hidden text-xs font-semibold opacity-50 sm:block" style={{ color: ink }}>
              tap = next · drag far = tear a piece
            </p>
            {pieces > 0 && (
              <div className="absolute top-1 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
                <span className="rounded-full bg-[#2A1503] px-3 py-1 text-xs font-bold text-white">{pieces} of 4 pieces out</span>
                <button onClick={merge} onPointerDown={(e) => e.stopPropagation()} className="jelly-pill bg-[#FF7A00] px-4 py-1.5 text-xs font-bold text-white shadow">Merge</button>
              </div>
            )}
          </div>

          <div className="relative z-10 w-full max-w-xl">
            <div className="jelly-rise flex items-center gap-2 rounded-full bg-[#2A1503] p-2 pl-6 shadow-2xl">
              <label htmlFor="jelly-type" className="shrink-0 font-bold whitespace-nowrap text-white/85">Make my card for a</label>
              <input
                id="jelly-type" value={typed} onChange={(e) => onType(e.target.value)}
                placeholder={placeholder} autoComplete="off"
                className="min-w-0 flex-1 bg-transparent font-bold text-white outline-none placeholder:text-white/40"
              />
              <button
                onClick={() => { setTyped(""); S.current.letter = ""; setRole(S.current.role + 1); }}
                className="jelly-pill shrink-0 bg-white px-5 py-2.5 font-bold text-[#2A1503] shadow"
              >Swap</button>
            </div>
            <div className="jelly-rise mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/signup" className={`${pill} bg-[#FF7A00] px-8 py-4 text-base text-white`}>Create Free Card →</Link>
              <Link href="#demos" className={`${pill} bg-white/85 px-8 py-4 text-base`} ><span style={{ color: ink }}>View Demos</span></Link>
            </div>
            <p className="jelly-rise mt-5 text-sm font-medium opacity-70" style={{ color: ink }}>
              card.growxdigitech.com/<span className="font-black">your-business</span>
              {" · "}Prefer help?{" "}
              <Link href={whatsappUrl} target="_blank" rel="noreferrer" className="font-bold text-[#C85A00] underline">Chat on WhatsApp</Link>
            </p>
          </div>
        </section>

        {/* 2 — PROFESSIONS CAROUSEL */}
        <section id="jelly-carousel" className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden py-24">
          {sectionHead("Har business ke liye", "Jelly ban jata hai, jo tum ho", "Swipe karo ya side wale jelly ko tap karo.")}
          <div className="relative z-10 mt-6 flex h-[46svh] w-full items-center justify-between">
            {[carousel - 1, carousel + 1].map((idx, side) => {
              const r = ROLES[((idx % ROLES.length) + ROLES.length) % ROLES.length];
              return (
                <button
                  key={side} onClick={() => moveCarousel(side === 0 ? -1 : 1)}
                  aria-label={`Show ${r.label}`}
                  className={`relative h-40 w-40 shrink-0 rounded-[46%] shadow-2xl transition-transform duration-500 hover:scale-105 sm:h-56 sm:w-56 ${side === 0 ? "-translate-x-1/2" : "translate-x-1/2"}`}
                  style={{ background: `radial-gradient(circle at 35% 30%, #ffffff88, ${r.body} 55%, ${r.body})` }}
                >
                  <span className="absolute top-[38%] left-[30%] h-4 w-3 rounded-full bg-[#241207]" />
                  <span className="absolute top-[38%] right-[30%] h-4 w-3 rounded-full bg-[#241207]" />
                </button>
              );
            })}
          </div>
          <div className="relative z-10 -mt-4 flex items-center gap-4 px-4 text-center">
            <button onClick={() => moveCarousel(-1)} aria-label="Previous profession" className="jelly-pill bg-white/85 p-3 shadow" style={{ color: ink }}><ChevronLeft /></button>
            <div className="max-w-md">
              <h3 className="jelly-display text-3xl capitalize" style={{ color: ink }}>{ROLES[carousel].label}</h3>
              <p className="mt-1 font-medium opacity-70" style={{ color: ink }}>{ROLES[carousel].desc}</p>
            </div>
            <button onClick={() => moveCarousel(1)} aria-label="Next profession" className="jelly-pill bg-white/85 p-3 shadow" style={{ color: ink }}><ChevronRight /></button>
          </div>
        </section>

        {/* 3 — BUSINESS DAY TIMELINE */}
        <div className="relative">
          <div className="px-4 pt-24 pb-4">
            {sectionHead("Ek din, ek card", "Tumhara business day, jelly ke saath", "Scroll karo — jelly har ghante badalta hai.")}
          </div>
          {DAY.map((d, i) => (
            <section key={d.time} id={`jelly-day-${i}`} className="relative flex min-h-svh flex-col items-center px-4 pt-20 text-center">
              <div className="relative z-10 max-w-xl">
                <p className="mx-auto mb-6 w-fit max-w-full rounded-full bg-[#2A1503] px-6 py-3 font-bold text-white shadow-2xl">{d.prompt}</p>
                <h3 className="jelly-display mb-3 text-4xl md:text-5xl" style={{ color: ink }}>{d.title}</h3>
                <p className="text-lg font-medium opacity-70" style={{ color: ink }}>{d.body}</p>
              </div>
              <div className="jelly-display pointer-events-none absolute bottom-[16svh] left-1/2 z-0 -translate-x-1/2 text-[26svh] leading-none whitespace-nowrap text-white/50 blur-[2px] select-none" aria-hidden="true">
                {d.time}
              </div>
            </section>
          ))}
        </div>

        {/* 4 — ONE CARD, MANY POWERS (split) */}
        <section id="jelly-powers" className="relative flex min-h-svh flex-col items-center px-4 py-24 text-center">
          {sectionHead("One card, many powers", "Ek jelly, chhe superpower", "Scroll karte raho — jelly apni powers me bant jayega, phir jud jayega.")}
          <div className="h-[52svh] w-full" aria-hidden="true" />
          <p className="relative z-10 max-w-xl text-lg font-medium opacity-70" style={{ color: ink }}>
            Call, WhatsApp, gallery, Google Reviews, Maps aur enquiry form —
            sab ek hi link ke andar. Customer ko app download nahi karna padta.
          </p>
        </section>

        {/* 5 — LIVE CARD PREVIEWS (blob behind cards) */}
        <section id="jelly-demos" className="relative px-4 py-24">
          <div id="demos" className="scroll-mt-24">
            {sectionHead("Live Examples", "Asli card, asli business", "Ye teeno card abhi live hain — tap karke kholo.")}
          </div>
          <div className="relative z-30 mx-auto mt-14 flex max-w-5xl flex-col items-center justify-center gap-12 md:flex-row md:items-end md:gap-8">
            {[
              { slug: "first-beat-studio", title: "First Beat Studio Preview", h: "h-[580px] max-w-[280px] md:w-[280px] md:translate-y-10 md:rotate-[5deg]" },
              { slug: "snehaa-mehndi-art", title: "Snehaa Mehndi Art Preview", h: "h-[580px] max-w-[280px] md:w-[280px] md:translate-y-10 md:rotate-[-5deg]" },
              { slug: "kanhaiya-lal-sons", title: "Kanhaiya Lal & Sons Preview", h: "h-[640px] max-w-[320px] md:w-[320px]" },
            ].map((c) => (
              <Link
                key={c.slug} href={`/${c.slug}`}
                className={`block w-full ${c.h} rounded-[3rem] bg-white/70 p-2.5 shadow-2xl backdrop-blur transition-all duration-500 hover:z-40 hover:scale-[1.03] hover:rotate-0`}
                style={{ boxShadow: "inset 0 2px 4px rgba(255,255,255,.8), inset 0 -4px 8px rgba(59,29,8,.15), 0 30px 60px rgba(59,29,8,.25)" }}
              >
                <div className="relative h-full w-full overflow-hidden rounded-[2.6rem] bg-white shadow-inner">
                  <AutoScrollingIframe src={`/${c.slug}`} title={c.title} />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 6 — STEPS */}
        <section id="jelly-steps" className="relative px-4 py-24">
          {sectionHead("Link in Bio & Digital Profile", "One Single Link to Share Your Entire Business", "Turn your Instagram bio into a digital visiting card & storefront. Connect, share, and grow your audience — from one link.")}
          <div className="relative z-10 mx-auto mt-14 grid max-w-6xl gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              { step: "01", title: "Create & Personalize Your Card", desc: "Pick a theme — 7+ on Paid, Theme 1 free. Add your logo and your card's colours come from it, plus your bio and contact, in minutes." },
              { step: "02", title: "Add Links, Services & Photos", desc: "Phone, WhatsApp, Instagram, YouTube, services, gallery and your Google Review link — everything a customer needs, in one place." },
              { step: "03", title: "Share Anywhere via Link & QR", desc: "Put your link in your Instagram bio, WhatsApp or email signature, or share it instantly with a QR code — on your shop counter or a printed card." },
              { step: "04", title: "Track & Convert Visitors", desc: "See card views and link clicks, and let customers call, WhatsApp or leave a Google Review straight from your card." },
            ].map((s) => (
              <div key={s.step} className="rounded-[2.5rem] bg-white/70 p-8 shadow-xl backdrop-blur transition-transform duration-500 hover:-translate-y-2 hover:rotate-[-1deg]">
                <div className="jelly-display mb-5 text-3xl text-[#FF7A00]">{s.step}</div>
                <h3 className="jelly-display mb-3 text-xl" style={{ color: ink }}>{s.title}</h3>
                <p className="text-[15px] leading-relaxed font-medium opacity-70" style={{ color: ink }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7 — FEATURES */}
        <section id="jelly-features" className="relative px-4 py-24">
          {sectionHead("Features", "Everything you need to network smartly", "Your digital card is a mini-website that stores your entire professional identity.")}
          <div className="relative z-10 mx-auto mt-14 grid max-w-6xl gap-6 md:grid-cols-3">
            {[
              { icon: <Smartphone className="h-8 w-8 text-[#FF7A00]" />, title: "Mobile Optimized", desc: "Designed to look and feel exactly like a native app on any smartphone screen." },
              { icon: <QrCode className="h-8 w-8 text-[#7C5CFF]" />, title: "Custom QR Code", desc: "Instantly share your card physically with an auto-generated high-resolution QR." },
              { icon: <Share2 className="h-8 w-8 text-[#2FBF71]" />, title: "One-Click Share", desc: "Send your card directly to WhatsApp, SMS, Email, or let them save your vCard." },
            ].map((f) => (
              <div key={f.title} className="rounded-[2.5rem] bg-white/70 p-8 shadow-xl backdrop-blur transition-transform duration-500 hover:-translate-y-2 hover:rotate-[1deg]">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-inner">{f.icon}</div>
                <h3 className="jelly-display mb-3 text-xl" style={{ color: ink }}>{f.title}</h3>
                <p className="text-[15px] leading-relaxed font-medium opacity-70" style={{ color: ink }}>{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 8 — WHY GROWX */}
        <section id="jelly-why" className="relative px-4 py-24">
          {sectionHead("Why GrowX Digital Card", "Not another template. A card built around your business.", "Big card apps give you a form to fill. We give you a finished card — and four things they don't.")}
          <div className="relative z-10 mx-auto mt-14 grid max-w-6xl gap-6 md:grid-cols-2">
            {[
              { icon: <Palette className="h-8 w-8 text-[#FF7A00]" />, title: "Your logo sets the theme", desc: "Upload your logo and your card's colours are generated from it automatically. No template that looks like everyone else's — your card looks like your brand." },
              { icon: <MessageCircle className="h-8 w-8 text-[#2FBF71]" />, title: "WhatsApp, done for you", desc: "We set up your WhatsApp button, enquiry form and contact links for you. You don't touch a single setting — message us and it's ready in 24 hours." },
              { icon: <Star className="h-8 w-8 text-[#F5B301]" />, title: "Google Review machine", desc: "Your QR code takes customers straight to your Google Review page. Every scan is a chance at another 5-star review — more reviews, more calls, no extra app." },
              { icon: <BadgePercent className="h-8 w-8 text-[#FF4D8D]" />, title: "₹499/year. That's it.", desc: "Big apps charge $6–8 every single month. One GrowX card costs ₹499 a year in India — about $9 a year anywhere else — with everything included. No monthly bill, ever." },
            ].map((f) => (
              <div key={f.title} className="rounded-[2.5rem] bg-white/70 p-8 shadow-xl backdrop-blur transition-transform duration-500 hover:-translate-y-2">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-inner">{f.icon}</div>
                <h3 className="jelly-display mb-3 text-xl" style={{ color: ink }}>{f.title}</h3>
                <p className="text-[15px] leading-relaxed font-medium opacity-70" style={{ color: ink }}>{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 9 — APPROVAL DEMO */}
        <section id="jelly-approval" className="relative flex min-h-svh flex-col items-center px-4 py-24 text-center">
          {sectionHead("You stay the boss", "Jelly kaam karega, faisla tumhara", "Har kaam se pehle jelly tumse poochhega. Try karke dekho:")}
          <div className="relative z-30 mt-12 w-full max-w-md rounded-[2.5rem] bg-white/80 p-8 shadow-2xl backdrop-blur">
            <p className="text-lg font-bold" style={{ color: ink }}>{APPROVALS[approval]}</p>
            {approvalMsg ? (
              <>
                <p className="mt-4 font-bold text-[#1E7A4C]">{approvalMsg}</p>
                <button onClick={nextApproval} className={`${pill} mt-6 bg-[#2A1503] px-6 py-3 text-sm text-white`}>Aur kuch?</button>
              </>
            ) : (
              <div className="mt-6 flex justify-center gap-3">
                <button onClick={() => answerApproval(true)} className={`${pill} bg-[#2FBF71] px-8 py-3.5 text-white`}>Yes, go</button>
                <button onClick={() => answerApproval(false)} className={`${pill} bg-white px-8 py-3.5`}><span style={{ color: ink }}>Not yet</span></button>
              </div>
            )}
          </div>
          <div className="h-[38svh] w-full" aria-hidden="true" />
        </section>

        {/* 10 — PRICING */}
        <section id="jelly-pricing" className="relative px-4 py-24">
          <div id="pricing" className="scroll-mt-24">
            {sectionHead("Pricing", "Simple, transparent pricing", "Upgrade your networking game forever.")}
          </div>
          <div className="h-[30svh] w-full" aria-hidden="true" />
          <div className="relative z-30 mx-auto grid max-w-4xl gap-8 md:grid-cols-2">
            <div className="relative flex flex-col rounded-[3rem] bg-white/80 p-9 shadow-2xl backdrop-blur transition-transform duration-500 hover:-translate-y-2">
              <h3 className="jelly-display mb-2 text-3xl" style={{ color: ink }}>Free</h3>
              <p className="mb-6 font-medium opacity-70" style={{ color: ink }}>Try your card before you pay</p>
              <div className="jelly-display mb-8 text-5xl" style={{ color: ink }}>₹0<span className="text-lg opacity-60"> — free forever</span></div>
              <ul className="mb-8 flex-1 space-y-4">
                {["1 Custom Digital Card Link", "Theme 1 only", "All Contact Fields", "1 Service", "Image Gallery (up to 2 images)", "Social Media Links (up to 2)", "vCard Download", "Dynamic QR Code"].map((c) => (
                  <li key={c} className="flex items-start gap-3 font-medium" style={{ color: ink }}>
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2FBF71]" /><span>{c}</span>
                  </li>
                ))}
              </ul>
              <p className="mb-8 -mt-4 text-sm opacity-60" style={{ color: ink }}>No cover photo, no Google Review widget, no other themes — those are Paid.</p>
              <Link href="/signup" className={`${pill} bg-white px-6 py-4 text-center`}><span style={{ color: ink }}>Create Free Card</span></Link>
            </div>
            <div className="relative flex flex-col rounded-[3rem] bg-[#2A1503] p-9 shadow-2xl transition-transform duration-500 hover:-translate-y-2 md:scale-[1.03]">
              <div className="jelly-pill absolute top-0 right-8 -translate-y-1/2 bg-[#FF7A00] px-4 py-1.5 text-xs font-black tracking-wider text-white uppercase">Most Popular</div>
              <h3 className="jelly-display mb-2 text-3xl text-white">Paid</h3>
              <p className="mb-6 font-medium text-white/70">Everything in Free, plus the full card</p>
              <div className="jelly-display mb-8 text-5xl text-white">₹499<span className="text-lg text-white/60">/year</span></div>
              <p className="mb-8 -mt-4 text-sm text-white/60">Outside India: <span className="font-bold text-white">$9/year</span> — same card, same features.</p>
              <ul className="mb-8 flex-1 space-y-4">
                {["All themes (7+) — including any new theme we launch in future", "Product & Services Catalog (up to 10 services)", "Image Gallery (up to 30 images)", "Social Media Links (unlimited)", "Cover Photo", "Google Review Widget", "Customer Enquiry Form", "NFC Card Integration"].map((c) => (
                  <li key={c} className="flex items-start gap-3 font-medium text-white/90">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C2EF4E]" /><span>{c}</span>
                  </li>
                ))}
              </ul>
              <Link href={whatsappUrl} target="_blank" rel="noreferrer" className={`${pill} bg-[#FF7A00] px-6 py-4 text-center text-white`}>Contact on WhatsApp</Link>
            </div>
          </div>
        </section>

        {/* 11 — FAQ */}
        <section id="jelly-faq" className="relative px-4 py-24">
          {sectionHead("FAQ", "Sawaal? Jelly ke paas jawab hai")}
          <div className="h-[26svh] w-full" aria-hidden="true" />
          <div className="relative z-30 mx-auto max-w-2xl space-y-4">
            {FAQS.map((f, i) => (
              <div key={f.q} className="overflow-hidden rounded-[2rem] bg-white/80 shadow-xl backdrop-blur">
                <button
                  onClick={() => setFaqOpen(faqOpen === i ? -1 : i)}
                  className="flex w-full items-center justify-between gap-4 px-7 py-5 text-left"
                  aria-expanded={faqOpen === i}
                >
                  <span className="jelly-display text-lg" style={{ color: ink }}>{f.q}</span>
                  <span className="jelly-pill shrink-0 bg-[#FF7A00] px-3.5 py-1 font-black text-white">{faqOpen === i ? "−" : "+"}</span>
                </button>
                <div className={`grid transition-all duration-500 ${faqOpen === i ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <div className="overflow-hidden">
                    <p className="px-7 pb-6 leading-relaxed font-medium opacity-75" style={{ color: ink }}>{f.a}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 12 — FOOTER BOOKEND */}
        <section id="jelly-footer" className="relative flex min-h-svh flex-col items-center justify-end px-4 pt-24 pb-10 text-center">
          <div className="relative z-10 max-w-3xl">
            <h2 className="jelly-display mb-4 text-5xl leading-[1.02] md:text-7xl" style={{ color: ink }}>
              Ready ho?
              <span className="block text-[#FF7A00]">Jelly tumhara intezaar kar raha hai.</span>
            </h2>
          </div>
          <div className="h-[44svh] w-full" aria-hidden="true" />
          <div className="relative z-30 flex w-full max-w-xl flex-col justify-center gap-3 sm:flex-row">
            <Link href="/signup" className={`${pill} flex-1 bg-[#FF7A00] px-8 py-4 text-base text-white`}>Create Free Card →</Link>
            <Link href={whatsappUrl} target="_blank" rel="noreferrer" className={`${pill} flex-1 bg-[#2A1503] px-8 py-4 text-base text-white`}>
              <span className="inline-flex items-center gap-2">WhatsApp <ArrowRight className="h-4 w-4" /></span>
            </Link>
          </div>
          <footer className="relative z-10 mt-14">
            <p className="font-medium opacity-60" style={{ color: ink }}>© {new Date().getFullYear()} GrowX Digital Card. All rights reserved.</p>
            <p className="mt-2 text-sm opacity-60" style={{ color: ink }}>
              A product of{" "}
              <Link href="https://growxdigitech.com" target="_blank" rel="noreferrer" className="font-bold text-[#C85A00] hover:underline">GrowX Digitech</Link>
            </p>
          </footer>
        </section>
      </main>
    </div>
  );
}

function easeOutBack(x: number) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
}
