"use client";

/**
 * JellyHome — faithful port of the HTML concept page's jelly engine into
 * Next.js. ONE persistent fixed-canvas character lives across the whole
 * homepage: per-vertex spring shape morphing, under-damped position/radius/
 * rotation springs, liquid-lag colour theming, giant blurred word behind a
 * translucent body, tear-off pieces, type-to-morph, scroll-stop blending.
 * Original GrowX content. Homepage only; themes/admin/cards untouched.
 */
import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight, QrCode, Share2, Smartphone, CheckCircle2, Palette,
  MessageCircle, Star, BadgePercent, ChevronLeft, ChevronRight, Volume2, VolumeX, Pause, Play, Merge,
  Phone, Images, MapPin, ClipboardList, ContactRound, Wifi, Menu, X,
} from "lucide-react";
import AutoScrollingIframe from "@/components/AutoScrollingIframe";
import { JellyGL, type GLEntity } from "@/components/jelly-gl";

const TAU = Math.PI * 2;
const N = 72; // radial profile vertices

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const bump = (t: number, at: number, width: number, amp: number) => amp * Math.exp(-(angDiff(t, at) ** 2) / (2 * width * width));
const easeOutBack = (x: number, c = 1.9) => 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/* OKLCH colour interpolation — perceptually even morph colour travel. */
type LCH = [number, number, number];
const rgbToLch = (c: RGB): LCH => {
  const lin = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]);
  const m = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]);
  const s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
};
const lchToRgb = ([L, C, H]: LCH): RGB => {
  const A = C * Math.cos(H), B = C * Math.sin(H);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
    return Math.min(255, Math.max(0, v * 255));
  }) as RGB;
};
const mixLch = (a: RGB, b: RGB, k: number): RGB => {
  const A = rgbToLch(a), B = rgbToLch(b);
  let dh = B[2] - A[2];
  if (dh > Math.PI) dh -= TAU; if (dh < -Math.PI) dh += TAU;
  return lchToRgb([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + dh * k]);
};

type Feature = "hardhat" | "lens" | "blades" | "tooth" | "ring" | "note" | "leaf" | "phone"
  | "check" | "clock" | "coin" | "question" | "letter" | "none"
  | "dumbbell" | "book" | "cloche" | "hanger" | "gem" | "house" | "cross"
  | "bulb" | "lipstick" | "plane" | "lotus"
  | "browser" | "chat" | "calendar" | "star" | "bag";

type Shape = {
  id: string; label: string; word: string;
  body: RGB; bg: RGB; ink: string; deep: string; accent: string;
  profile: (t: number) => number; feature: Feature; eyeY: number; glyph?: string; desc?: string; faceScale?: number;
};

const SHRINK = 0.46; // check/question/coin/letter: small blob + huge glyph
const superellipse = (a: number, b: number, e: number) => (t: number) =>
  Math.pow(Math.pow(Math.abs(Math.cos(t)) / a, e) + Math.pow(Math.abs(Math.sin(t)) / b, e), -1 / e);

const ROLES: Shape[] = [
  { id: "sphere", label: "digital card", word: "GROWX", body: rgb("#FF7A00"), bg: rgb("#FFB673"), ink: "#3B1D08", deep: "#2A1503", accent: "#FF7A00",
    profile: (t) => 1 + 0.02 * Math.sin(3 * t), feature: "none", eyeY: -0.14,
    desc: "One link for your whole business — ready to share anywhere." },
  { id: "builder", label: "website builder", word: "BUILD", body: rgb("#FF9E2C"), bg: rgb("#FFCA8B"), ink: "#3D2200", deep: "#2A1503", accent: "#FF7A00",
    profile: superellipse(1.06, 0.86, 4), feature: "browser", eyeY: -0.10,
    desc: "Your card, built for you in 24 hours. Send your logo — the colours come from it." },
  { id: "camera", label: "photographer", word: "PHOTO", body: rgb("#7C5CFF"), bg: rgb("#B7A5FF"), ink: "#241254", deep: "#170B38", accent: "#7C5CFF",
    profile: (t) => superellipse(1.10, 0.84, 4)(t) + bump(t, -Math.PI / 2 - 0.4, 0.32, 0.22), feature: "lens", eyeY: -0.50,
    desc: "Packages, gallery and WhatsApp booking — one link in your bio." },
  { id: "salon", label: "salon", word: "SALON", body: rgb("#E91E63"), bg: rgb("#FF8FB5"), ink: "#4A0E28", deep: "#33081B", accent: "#FF4D8D",
    profile: (t) => 0.42 + bump(t, -Math.PI / 2 - 0.55, 0.30, 0.72) + bump(t, -Math.PI / 2 + 0.55, 0.30, 0.72) + bump(t, Math.PI / 2 - 0.65, 0.34, 0.55) + bump(t, Math.PI / 2 + 0.65, 0.34, 0.55), feature: "blades", eyeY: -0.20, faceScale: 0.8,
    desc: "Services, prices and offers, with booking straight from your card." },
  { id: "dental", label: "dentist", word: "SMILE", body: rgb("#22B8CF"), bg: rgb("#85D8E5"), ink: "#083B44", deep: "#05262C", accent: "#0E93A8",
    profile: (t) => 0.92 + bump(t, Math.PI / 2 - 0.55, 0.36, 0.34) + bump(t, Math.PI / 2 + 0.55, 0.36, 0.34) - bump(t, Math.PI / 2, 0.30, 0.30), feature: "tooth", eyeY: -0.46,
    desc: "Clinic hours, treatments and Google Reviews, one tap away." },
  { id: "banquet", label: "banquet hall", word: "WEDDING", body: rgb("#F5B301"), bg: rgb("#FAD573"), ink: "#4A3400", deep: "#332400", accent: "#D99A00",
    profile: (t) => superellipse(0.88, 1.0, 3.4)(t) + bump(t, -Math.PI / 2, 0.4, 0.08), feature: "ring", eyeY: -0.80, faceScale: 0.85,
    desc: "Hall photos, capacity and an enquiry form, ready for wedding season." },
  { id: "dj", label: "DJ", word: "MUSIC", body: rgb("#2FBF71"), bg: rgb("#8DDCB1"), ink: "#0B3D22", deep: "#062716", accent: "#1E9E57",
    profile: () => 1.0, feature: "note", eyeY: -0.38,
    desc: "Performance videos, packages and a call button that books gigs." },
  { id: "mehndi", label: "mehndi artist", word: "MEHNDI", body: rgb("#E4572E"), bg: rgb("#F0A38C"), ink: "#471806", deep: "#301004", accent: "#E4572E",
    profile: (t) => 0.82 + bump(t, Math.PI / 2, 0.34, 0.55) + bump(t, -Math.PI / 2, 0.8, 0.16), feature: "leaf", eyeY: -0.53,
    desc: "A design gallery with home-service booking on WhatsApp." },
  { id: "card", label: "digital card", word: "CARD", body: rgb("#FF7A00"), bg: rgb("#FFB673"), ink: "#3B1D08", deep: "#2A1503", accent: "#FF7A00",
    profile: superellipse(0.76, 1.04, 4), feature: "phone", eyeY: -0.66,
    desc: "Your entire business in one link. ₹499 a year." },
  { id: "gym", label: "gym & fitness", word: "GYM", body: rgb("#E63E21"), bg: rgb("#FF9A86"), ink: "#4A1408", deep: "#330D04", accent: "#E63E21",
    profile: (t) => 0.52 + bump(t, 0, 0.46, 0.78) + bump(t, Math.PI, 0.46, 0.78) + bump(t, -Math.PI / 2, 0.5, 0.10) + bump(t, Math.PI / 2, 0.5, 0.10), feature: "dumbbell", eyeY: -0.26, faceScale: 0.9,
    desc: "Membership plans, trainer profiles and a free-trial booking button." },
  { id: "tuition", label: "tuition & coaching", word: "LEARN", body: rgb("#2563EB"), bg: rgb("#8FB4FF"), ink: "#0E2650", deep: "#081A38", accent: "#2B5FD9",
    profile: superellipse(1.08, 0.82, 3.4), feature: "book", eyeY: -0.43,
    desc: "Batches, subjects, results and fees — parents enquire on WhatsApp." },
  { id: "restaurant", label: "restaurant & cafe", word: "TASTY", body: rgb("#D81F4E"), bg: rgb("#F5A3B8"), ink: "#4A0E20", deep: "#330816", accent: "#D11F4B",
    profile: (t) => Math.sin(t) > 0.25 ? 1.12 : 0.98 + bump(t, -Math.PI / 2, 0.35, 0.20), feature: "cloche", eyeY: -0.33,
    desc: "Menu, table booking and directions — hungry customers, one tap away." },
  { id: "boutique", label: "boutique & fashion", word: "STYLE", body: rgb("#B04DFF"), bg: rgb("#D3A6FF"), ink: "#34104F", deep: "#220A36", accent: "#9333E8",
    profile: (t) => 0.78 + 0.42 * Math.max(0, Math.sin(t)) - 0.18 * Math.max(0, -Math.sin(t)) + bump(t, Math.PI / 2 - 0.7, 0.4, 0.18) + bump(t, Math.PI / 2 + 0.7, 0.4, 0.18), feature: "hanger", eyeY: -0.70, faceScale: 0.8,
    desc: "New-collection photos, sizes and prices, with orders on WhatsApp." },
  { id: "jewellery", label: "jewellery", word: "SHINE", body: rgb("#F2A007"), bg: rgb("#FAD573"), ink: "#4A3400", deep: "#332400", accent: "#C98200",
    profile: (t) => 0.72 + bump(t, 0, 0.5, 0.42) + bump(t, Math.PI, 0.5, 0.42) + bump(t, Math.PI / 2, 0.36, 0.48) + bump(t, -Math.PI / 2, 0.7, 0.10), feature: "gem", eyeY: -0.40,
    desc: "Designs, daily gold rate enquiries and store directions in one link." },
  { id: "realestate", label: "real estate", word: "HOME", body: rgb("#0EA5A4"), bg: rgb("#7ED3D2"), ink: "#063B3B", deep: "#042828", accent: "#0B8584",
    profile: (t) => superellipse(0.95, 0.92, 3.2)(t) + bump(t, -Math.PI / 2, 0.42, 0.34), feature: "house", eyeY: -0.06,
    desc: "Property photos, prices and site-visit booking from one link." },
  { id: "doctor", label: "doctor & clinic", word: "CARE", body: rgb("#2FBF9B"), bg: rgb("#93E0CB"), ink: "#0B3D30", deep: "#062A21", accent: "#1E9E7C",
    profile: (t) => 0.58 + bump(t, 0, 0.42, 0.52) + bump(t, Math.PI, 0.42, 0.52) + bump(t, -Math.PI / 2, 0.42, 0.52) + bump(t, Math.PI / 2, 0.42, 0.52), feature: "cross", eyeY: -0.28,
    desc: "Clinic timings, specialities and appointment booking on WhatsApp." },
  { id: "electrician", label: "electrician", word: "POWER", body: rgb("#FFB800"), bg: rgb("#FFD873"), ink: "#4A3400", deep: "#332400", accent: "#E09E00",
    profile: (t) => 0.90 + bump(t, -Math.PI / 2, 0.8, 0.14) + bump(t, Math.PI / 2, 0.30, 0.30) - bump(t, Math.PI / 2 - 0.75, 0.35, 0.22) - bump(t, Math.PI / 2 + 0.75, 0.35, 0.22), feature: "bulb", eyeY: -0.46,
    desc: "Services, service area and a call button for urgent repairs." },
  { id: "makeup", label: "makeup artist", word: "BEAUTY", body: rgb("#FF6FA5"), bg: rgb("#FFB3CD"), ink: "#4F1230", deep: "#360C21", accent: "#F04C8C",
    profile: (t) => superellipse(0.50, 1.08, 3.6)(t) + bump(t, -Math.PI / 2 + 0.35, 0.35, 0.14), feature: "lipstick", eyeY: 0.20, faceScale: 0.85,
    desc: "Bridal packages, before-after gallery and date booking in one link." },
  { id: "travel", label: "travel & tours", word: "TRAVEL", body: rgb("#1E9BE0"), bg: rgb("#8FD2F5"), ink: "#08344A", deep: "#052433", accent: "#1483C4",
    profile: (t) => 0.88 + bump(t, Math.PI / 2, 0.32, 0.52) + bump(t, -Math.PI / 2, 0.85, 0.14), feature: "plane", eyeY: -0.56,
    desc: "Tour packages, photos and itinerary enquiries straight to WhatsApp." },
  { id: "yoga", label: "yoga & wellness", word: "YOGA", body: rgb("#7FBF3F"), bg: rgb("#BCDD93"), ink: "#29400E", deep: "#1C2E09", accent: "#5FA32A",
    profile: (t) => 0.72 + bump(t, -Math.PI / 2, 0.42, 0.55) + bump(t, -Math.PI / 2 - 0.85, 0.42, 0.48) + bump(t, -Math.PI / 2 + 0.85, 0.42, 0.48) + bump(t, Math.PI / 2, 0.8, 0.22), feature: "lotus", eyeY: -0.43,
    desc: "Class timings, batches and a trial-class booking button." },
];

/* Hero auto-cycle rotates a curated subset; the carousel browses all. */
const HERO_CYCLE = ["camera", "salon", "gym", "tuition", "restaurant", "banquet", "dj", "mehndi"];

const SPECIAL: Record<string, Shape> = {
  check: { id: "check", label: "done", word: "DONE!", body: rgb("#2FBF71"), bg: rgb("#8DDCB1"), ink: "#0B3D22", deep: "#062716", accent: "#1E9E57",
    profile: () => SHRINK, feature: "check", eyeY: -0.62 },
  clock: { id: "clock", label: "later", word: "LATER", body: rgb("#F5A623"), bg: rgb("#FAD573"), ink: "#4A3400", deep: "#332400", accent: "#D99A00",
    profile: () => SHRINK, feature: "clock", eyeY: -0.62 },
  coin: { id: "coin", label: "pricing", word: "₹499", body: rgb("#F5B301"), bg: rgb("#FAD573"), ink: "#4A3400", deep: "#332400", accent: "#D99A00",
    profile: () => SHRINK, feature: "coin", eyeY: -0.62, glyph: "₹" },
  question: { id: "question", label: "questions", word: "Hmm", body: rgb("#FF7A00"), bg: rgb("#FFB673"), ink: "#3B1D08", deep: "#2A1503", accent: "#FF7A00",
    profile: () => SHRINK, feature: "question", eyeY: -0.62, glyph: "?" },
};

/* Business-day objects: chat bubble, calendar, star, shopping bag. */
const DAY_SHAPES: Shape[] = [
  { id: "day-enquiry", label: "enquiry", word: "ENQUIRY", body: rgb("#7C5CFF"), bg: rgb("#B7A5FF"), ink: "#241254", deep: "#170B38", accent: "#7C5CFF",
    profile: (t) => superellipse(1.02, 0.86, 3.6)(t) + bump(t, Math.PI * 0.78, 0.34, 0.42), feature: "chat", eyeY: -0.30 },
  { id: "day-booking", label: "booking", word: "BOOKING", body: rgb("#F5A301"), bg: rgb("#FAD573"), ink: "#4A3400", deep: "#332400", accent: "#D99A00",
    profile: (t) => superellipse(0.94, 0.96, 3.6)(t) + bump(t, -Math.PI / 2 - 0.55, 0.24, 0.18) + bump(t, -Math.PI / 2 + 0.55, 0.24, 0.18), feature: "calendar", eyeY: 0.02 },
  { id: "day-review", label: "review", word: "REVIEW", body: rgb("#FFB800"), bg: rgb("#FFE29A"), ink: "#4A3400", deep: "#332400", accent: "#E09E00",
    profile: (t) => 0.80 + 0.34 * Math.pow(Math.max(0, Math.cos(5 * (t + Math.PI / 2))), 1.4), feature: "star", eyeY: -0.28, faceScale: 0.9 },
  { id: "day-order", label: "order", word: "ORDER", body: rgb("#1E9E57"), bg: rgb("#8DDCB1"), ink: "#0B3D22", deep: "#062716", accent: "#1E9E57",
    profile: (t) => superellipse(0.86, 0.98, 3.4)(t) + bump(t, -Math.PI / 2, 0.42, 0.30), feature: "bag", eyeY: 0.10 },
];

const KEYWORDS: Record<string, string> = {
  photo: "camera", photographer: "camera", camera: "camera", studio: "camera", videographer: "camera", weddingphotographer: "camera",
  website: "builder", builder: "builder", web: "builder", developer: "builder", seo: "builder", google: "builder", logo: "builder", agency: "builder", marketing: "builder",
  salon: "salon", beautyparlour: "salon", parlour: "salon", hair: "salon", spa: "salon", barber: "salon", nails: "salon",
  dentist: "dental", dental: "dental", teeth: "dental", orthodontist: "dental",
  banquet: "banquet", hall: "banquet", wedding: "banquet", marriage: "banquet", party: "banquet", lawn: "banquet", venue: "banquet", hotel: "banquet", resort: "banquet",
  dj: "dj", music: "dj", sound: "dj", singer: "dj", band: "dj", decoration: "dj", event: "dj", anchor: "dj",
  mehndi: "mehndi", henna: "mehndi", mehandi: "mehndi",
  gym: "gym", fitness: "gym", trainer: "gym", workout: "gym", crossfit: "gym", zumba: "gym", bodybuilding: "gym",
  tuition: "tuition", coaching: "tuition", teacher: "tuition", tutor: "tuition", classes: "tuition", school: "tuition", institute: "tuition", academy: "tuition", education: "tuition", study: "tuition",
  restaurant: "restaurant", cafe: "restaurant", food: "restaurant", dhaba: "restaurant", bakery: "restaurant", cake: "restaurant", kitchen: "restaurant", catering: "restaurant", tiffin: "restaurant", cloudkitchen: "restaurant",
  boutique: "boutique", fashion: "boutique", clothes: "boutique", clothing: "boutique", tailor: "boutique", saree: "boutique", dress: "boutique", garment: "boutique",
  jewellery: "jewellery", jewelry: "jewellery", gold: "jewellery", jeweller: "jewellery", diamond: "jewellery",
  realestate: "realestate", property: "realestate", flat: "realestate", plot: "realestate", broker: "realestate", construction: "realestate", architect: "realestate", interior: "realestate",
  doctor: "doctor", clinic: "doctor", hospital: "doctor", physician: "doctor", ayurveda: "doctor", physio: "doctor", pharmacy: "doctor", medical: "doctor",
  electrician: "electrician", electrical: "electrician", plumber: "electrician", repair: "electrician", acservice: "electrician", mechanic: "electrician", carpenter: "electrician", painter: "electrician",
  makeup: "makeup", mua: "makeup", bridal: "makeup", beautician: "makeup", artist: "makeup",
  travel: "travel", tour: "travel", tours: "travel", trip: "travel", taxi: "travel", cab: "travel", holiday: "travel",
  yoga: "yoga", meditation: "yoga", wellness: "yoga", ayurvedic: "yoga",
  card: "card", shop: "card", store: "card", business: "card", kirana: "card", grocery: "card", mobile: "card", electronics: "card", lawyer: "card", leads: "card", pet: "card", car: "card", bike: "card",
};
const SUGGESTIONS = ["photographer", "salon", "gym", "tuition", "restaurant", "banquet hall", "DJ", "mehndi artist", "doctor", "travel"];

const DAY = [
  { time: "9 AM", word: "ENQUIRY", role: "day-enquiry", title: "The first enquiry of the day", body: "A customer opens your card from your Instagram bio, browses the gallery, and messages you on WhatsApp — no searching for your number.", prompt: "\u201cWhat is your price for a wedding shoot?\u201d" },
  { time: "1 PM", word: "BOOKING", role: "day-booking", title: "A booking, without the phone tag", body: "Photos, capacity and packages are already on your card. The enquiry form captures the date, so the booking is confirmed in one conversation.", prompt: "\u201cIs the hall available on 25 November?\u201d" },
  { time: "6 PM", word: "REVIEW", role: "day-review", title: "A five-star review at the counter", body: "The job is done. Your customer scans the QR code and lands directly on your Google Review page. One more five-star rating.", prompt: "\u2605\u2605\u2605\u2605\u2605 \u201cExcellent service.\u201d" },
  { time: "10 PM", word: "ORDER", role: "day-order", title: "Orders while you sleep", body: "Your shop is closed, but your card is not. Enquiries that arrive at night are waiting on your phone in the morning.", prompt: "\u201cI would like to book a DJ for tomorrow.\u201d" },
];

const TABS = [
  { id: "electrician", label: "Electrician", name: "Sample Electrician Card", cat: "Home services", color: "#FFB800", lines: ["Fan, wiring & inverter repair", "Service area: your city", "Call · WhatsApp · Directions"], href: "/signup", cta: "Create yours free" },
  { id: "photographer", label: "Photographer", name: "Shutter Stories Photography", cat: "Wedding photography · Demo", color: "#7C5CFF", lines: ["Wedding packages", "Photo gallery", "WhatsApp booking"], href: "/demo-photographer", cta: "Open demo card" },
  { id: "ca", label: "CA", name: "Sample CA Firm Card", cat: "Tax & accounting", color: "#2563EB", lines: ["GST, ITR & audit services", "Office hours & location", "Enquiry form"], href: "/signup", cta: "Create yours free" },
  { id: "shop", label: "Shop", name: "Kanhaiya Lal & Sons", cat: "DJ sound store · Live card", color: "#E4572E", lines: ["Products & prices", "Store gallery", "Call · Maps · Reviews"], href: "/kanhaiya-lal-sons", cta: "Open live card" },
  { id: "hall", label: "Event / Hall", name: "Shubh Vivah Banquet Hall", cat: "Banquet hall · Demo", color: "#F5B301", lines: ["Hall photos & capacity", "Packages", "Date enquiry form"], href: "/demo-banquet-hall", cta: "Open demo card" },
];
const POWERS = ["Call", "WhatsApp", "Gallery", "Reviews", "Maps", "Enquiry"];
const APPROVALS = [
  { from: "New enquiry · Wedding shoot", msg: "\u201cWhat is your price for a wedding shoot on 25 November?\u201d",
    reply: "\u201cHello! Thank you for your enquiry. Our wedding packages start at \u20b930,000 \u2014 I can share the full price list and sample gallery here. Would you like a quick call to discuss your date?\u201d" },
  { from: "New enquiry · Banquet hall", msg: "\u201cIs the hall available this Sunday? We need space for 300 guests.\u201d",
    reply: "\u201cHello! Yes, the hall is available this Sunday and seats 300 guests comfortably. I can share photos, capacity details and packages here \u2014 shall I hold the date for you?\u201d" },
  { from: "New enquiry · Salon", msg: "\u201cDo you have a bridal makeup slot tomorrow morning?\u201d",
    reply: "\u201cHello! We have a bridal makeup slot tomorrow at 10 AM. I can share our packages and recent work here \u2014 shall I confirm the slot for you?\u201d" },
  { from: "New enquiry · Gym", msg: "\u201cWhat are your monthly membership plans and timings?\u201d",
    reply: "\u201cHello! Monthly plans start at \u20b9999, open 5 AM\u201310 PM every day. I can share the full plan list here \u2014 would you like a free trial session?\u201d" },
];
const FAQS = [
  { q: "What exactly is a GrowX Digital Card?", a: "A single link — card.growxdigitech.com/your-business — that holds your phone number, WhatsApp, services, photo gallery and Google Review link. Share it in your Instagram bio, on WhatsApp, or as a QR code at your counter." },
  { q: "What is the difference between Free and Paid?", a: "Free includes Theme 1, one service, two gallery photos and two social links. Paid, at \u20b9499/year, unlocks all 8+ themes, up to 10 services, 30 gallery photos, unlimited links, a cover photo, the Google Review widget and a customer enquiry form." },
  { q: "How long does it take to set up?", a: "A free card takes minutes to create yourself. With Paid, we build it for you: send us your logo, your card colours are generated from it, and we set up your WhatsApp button and links — ready within 24 hours." },
  { q: "How do I pay?", a: "Message us on WhatsApp and review your card preview first. If you like it, pay \u20b9499 for the year. Outside India it is $9/year — the same card, the same features." },
  { q: "Can it replace my paper business card?", a: "Paper cards get lost; a link never does. Place the QR code at your counter or print it on a physical card — one scan opens your entire business." },
];

type Piece = {
  id: number; shape: Shape; prevShape: Shape; radii: Float32Array; vel: Float32Array;
  x: number; y: number; vx: number; vy: number; happy: number; born: number; morph: number;
};
type Particle = { x: number; y: number; vx: number; vy: number; life: number; r: number; color: RGB };
type Stop = {
  id: string; anchorOff: number; stage?: boolean; x: number; y: number; xDesk?: number; yDesk?: number; rVw: number; rot: number;
  shape: () => Shape; word: () => string; wordY: number; wordYDesk?: number; wordSize: number; wordOp: number;
  side: number; split: number;
};

export default function JellyHome({ whatsappUrl }: { whatsappUrl: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const wipeRef = useRef<HTMLDivElement>(null);
  const hitRef = useRef<HTMLButtonElement>(null);
  const pieceHitRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [phase, setPhase] = useState(0);
  const [roleIdx, setRoleIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [typed, setTyped] = useState("");
  const [pieceInfo, setPieceInfo] = useState<{ id: number; label: string }[]>([]);
  const [selected, setSelected] = useState(-1);
  const [approval, setApproval] = useState(0);
  const [approvalMsg, setApprovalMsg] = useState("");
  const [faqOpen, setFaqOpen] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [tab, setTab] = useState(1);
  const [grabbing, setGrabbing] = useState(false);
  const roleTextTimer = useRef<ReturnType<typeof setTimeout> | 0>(0);
  useEffect(() => {
    const loc = (navigator.language || "").toLowerCase();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (!(loc.includes("-in") || tz === "Asia/Kolkata" || tz === "Asia/Calcutta")) setCurrency("USD");
  }, []);

  const S = useRef({
    t: 0, reduced: false,
    shape: ROLES[0] as Shape, prevShape: ROLES[0] as Shape, shapeKey: "sphere",
    radii: new Float32Array(N).fill(1), vel: new Float32Array(N),
    featureT: 0, featureV: 0,
    x: 0, y: 0, vx: 0, vy: 0, r: 120, vr: 0, rot: 0, vrot: 0,
    body: [...ROLES[0].body] as RGB, bg: [...ROLES[0].bg] as RGB,
    wordX: 0, wordY: 0, wordSize: 120, wordOp: 1, wordText: "GROWX", wordRot: 0,
    squash: 0, squashV: 0, blink: 0, blinkT: 9, nextBlink: 2.4, doubleBlink: false, happy: 0,
    morph: 1, morphDir: 1,
    /* ONE transition timeline for Swap / autoplay / typing / carousel:
       a single progress value drives squash, silhouette, body colour,
       background disc, giant word and CSS vars together (~580ms), so the
       background can never run ahead of the mascot, label or controls.
       Rapid taps retarget from the CURRENT interpolated colours. */
    trans: null as null | {
      start: number; dur: number; progress: number; settled: boolean;
      fromBody: RGB; toBody: RGB; fromBg: RGB; toBg: RGB;
      fromWord: string; toWord: string; fromRadii: Float32Array;
      fromVars: Record<string, RGB>; toVars: Record<string, RGB>;
    },
    pointerX: 0.5, pointerY: 0.5,
    dragging: false, downX: 0, downY: 0, downAt: 0, moved: 0, dragDX: 0, dragDY: 0,
    pieces: [] as Piece[], merging: false, particles: [] as Particle[],
    role: 0, approvalShape: "" as string, letterShape: null as Shape | null, manualUntil: 0,
    paused: false, sound: false, audio: null as AudioContext | null,
    displayFont: "sans-serif", bodyFont: "sans-serif", started: false,
  });

  const pop = useCallback((freq = 520) => {
    const s = S.current;
    if (!s.sound) return;
    try {
      s.audio ??= new AudioContext();
      const ctx = s.audio, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(freq * 0.45, ctx.currentTime + 0.16);
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.2);
    } catch { /* sound is optional */ }
  }, []);

  const burst = useCallback((x: number, y: number, color: RGB, count = 14) => {
    const s = S.current;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + Math.random() * 0.5, sp = 60 + Math.random() * 160;
      s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 1, r: 3 + Math.random() * 6, color });
    }
  }, []);

  const shapeVars = (shape: Shape): Record<string, RGB> => ({
    "--ink": rgb(shape.ink), "--deep": rgb(shape.deep), "--accent": rgb(shape.accent),
    "--glow": rgb(shape.accent), "--glass": [...shape.bg] as RGB,
  });
  const applyVars = useCallback((vars: Record<string, RGB>) => {
    const root = rootRef.current;
    if (!root) return;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, css(v)));
  }, []);

  /** Switch morph target. With `transition`, one 580ms timeline drives
   *  squash -> silhouette/colour/background/word/vars -> damped settle.
   *  Without it (scroll sections), colours snap vars and springs morph. */
  const setShape = useCallback((shape: Shape, key?: string, transition = false) => {
    const s = S.current;
    const k = key ?? shape.id;
    if (s.shapeKey === k && !transition) { s.shape = shape; return; }
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    s.reduced = reduced;
    s.prevShape = s.shape;
    s.shape = shape; s.shapeKey = k;
    s.featureT = 0; s.featureV = 0;
    s.morph = 0; s.morphDir = -s.morphDir; // stretched, rotated intermediate
    if (transition && !reduced) {
      /* Capture CURRENT interpolated colours: rapid taps retarget cleanly,
         no stacked timers, no stale palette. */
      const root = rootRef.current;
      const curVar = (name: string, fallback: RGB): RGB => {
        const v = root ? getComputedStyle(root).getPropertyValue(name).trim() : "";
        const m = v.match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] as RGB : fallback;
      };
      const toVars = shapeVars(shape);
      s.trans = {
        start: performance.now(), dur: 580, progress: 0, settled: false,
        fromBody: [...s.body] as RGB, toBody: [...shape.body] as RGB,
        fromBg: [...s.bg] as RGB, toBg: [...shape.bg] as RGB,
        fromWord: s.wordText, toWord: shape.word, fromRadii: new Float32Array(s.radii),
        fromVars: Object.fromEntries(Object.entries(toVars).map(([name, v]) => [name, curVar(name, v)])),
        toVars,
      };
      s.squashV += 1.5; // opening squash; settle bounce fires at 82%
    } else {
      s.trans = null;
      s.squashV += reduced ? 0 : 1.2;
      applyVars(shapeVars(shape));
      if (reduced) { s.morph = 1; s.body = [...shape.body] as RGB; s.bg = [...shape.bg] as RGB; }
    }
  }, [applyVars]);

  const setRole = useCallback((i: number, clearTyped = false) => {
    const idx = ((i % ROLES.length) + ROLES.length) % ROLES.length;
    if (clearTyped) setTyped("");
    S.current.role = idx; S.current.letterShape = null;
    setShape(ROLES[idx], undefined, true);
    /* Profession text (caption / placeholder / aria-live) switches at the
       transition midpoint, on the same clock as word + palette. Rapid
       taps clear the pending switch: only the final profession lands. */
    if (roleTextTimer.current) clearTimeout(roleTextTimer.current);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) setRoleIdx(idx);
    else roleTextTimer.current = setTimeout(() => setRoleIdx(idx), 290);
    pop(480 + idx * 40);
  }, [setShape, pop]);

  /* Hero tap / Swap / auto-cycle rotate the curated subset only. */
  const advanceHero = useCallback(() => {
    const cur = ROLES[S.current.role]?.id;
    const at = HERO_CYCLE.indexOf(cur);
    const nextId = HERO_CYCLE[(at + 1) % HERO_CYCLE.length];
    setRole(ROLES.findIndex((r) => r.id === nextId), true);
  }, [setRole]);

  /* Opening sequence: blob alone → veil flood → headline → nav shell → nav → input */
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPhase(5); return; }
    const times = [260, 430, 580, 720, 880];
    const timers = times.map((ms, i) => setTimeout(() => setPhase(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  /* Hero auto-cycle */
  useEffect(() => { S.current.paused = paused; }, [paused]);
  useEffect(() => { S.current.sound = sound; }, [sound]);
  useEffect(() => {
    /* Pause only stops scheduling the NEXT change; it never freezes a
       transition already running (the frame loop is not gated by paused).
       Timeout chain (not interval): the 3.8s hold starts after the
       previous 580ms transition has settled, and never fires mid-drag. */
    if (paused || typed) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const st = S.current;
      if (st.dragging || st.trans || Date.now() < st.manualUntil) { id = setTimeout(tick, 500); return; }
      if (window.scrollY < window.innerHeight * 0.55) advanceHero();
      id = setTimeout(tick, 3800);
    };
    id = setTimeout(tick, 3800);
    return () => clearTimeout(id);
  }, [paused, typed, advanceHero]);

  /* ==================== THE ENGINE ==================== */
  useEffect(() => {
    const canvas = canvasRef.current, root = rootRef.current;
    if (!canvas || !root) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    /* WebGL SDF renderer; Canvas2D engine below stays as automatic
       fallback for old phones / no WebGL / context loss. */
    let gl: JellyGL | null = null;
    try { if (glCanvasRef.current) gl = new JellyGL(glCanvasRef.current); } catch { gl = null; }
    const glEntities: GLEntity[] = [];
    /* Detail overlays only — the object silhouette itself is the shape. */
    const FEATURE_ID: Record<Feature, number> = {
      none: 0, hardhat: 25, lens: 2, blades: 25, tooth: 25, ring: 25, note: 6,
      leaf: 7, phone: 8, check: 9, clock: 10, coin: 11, question: 12, letter: 13,
      dumbbell: 25, book: 25, cloche: 25, hanger: 25, gem: 25, house: 25, cross: 25,
      bulb: 25, lipstick: 25, plane: 23, lotus: 25,
      browser: 25, chat: 25, calendar: 25, star: 25, bag: 25,
    };
    const OBJECT_ID: Record<string, number> = {
      sphere: 0, builder: 1, camera: 2, salon: 3, dental: 4, banquet: 5, dj: 6,
      mehndi: 7, card: 8, gym: 9, tuition: 10, restaurant: 11, boutique: 12,
      jewellery: 13, realestate: 14, doctor: 15, electrician: 16, makeup: 17,
      travel: 18, yoga: 19, check: 20, clock: 20, coin: 20, question: 20, letter: 20,
      "day-enquiry": 21, "day-booking": 22, "day-review": 23, "day-order": 24,
    };
    const s = S.current;
    s.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cs = getComputedStyle(root);
    s.displayFont = cs.getPropertyValue("--font-jelly-display").trim() || "sans-serif";
    s.bodyFont = cs.getPropertyValue("--font-jelly-body").trim() || "sans-serif";
    if (document.fonts?.load) {
      document.fonts.load(`40px ${s.displayFont}`).catch(() => {});
      document.fonts.load(`700 16px ${s.bodyFont}`).catch(() => {});
    }

    const roleById = (id: string) => ROLES.find((r) => r.id === id) ?? DAY_SHAPES.find((r) => r.id === id) ?? ROLES[0];
    const heroShape = () => s.letterShape ?? ROLES[s.role];
    const stops: Stop[] = [
      { id: "jelly-stage-hero", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.0875, rot: 0, shape: heroShape, word: () => heroShape().word, wordY: 0.55, wordSize: 0.0925, wordOp: 0.82, side: 0, split: 0 },
      { id: "jelly-stage-carousel", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.0825, rot: 0, shape: () => ROLES[s.role], word: () => ROLES[s.role].word, wordY: 0.55, wordSize: 0.0825, wordOp: 0.72, side: 1, split: 0 },
      { id: "jelly-stage-day-intro", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.09, rot: -0.06, shape: () => ROLES[0], word: () => "ONE DAY", wordY: 0.55, wordSize: 0.085, wordOp: 1, side: 0, split: 0 },
      /* Day stops anchor to the TEXT block centre: jelly sits beside the text
         (desktop, opposite side, same height) / below it in its stage band
         (phone) — never sunk to the bottom edge. */
      ...DAY.map((d, i): Stop => ({
        id: `jelly-day-text-${i}`, anchorOff: 0, stage: true, x: 0.5, xDesk: i % 2 ? 0.26 : 0.74, y: 0.70, yDesk: 0.50, rVw: 0.125, rot: i % 2 ? 0.1 : -0.1,
        shape: () => roleById(d.role), word: () => d.word, wordY: 0.70, wordYDesk: 0.50, wordSize: 0.085, wordOp: 0.85, side: 0, split: 0,
      })),
      { id: "jelly-stage-features", anchorOff: 0.02, x: 0.5, y: 0.55, rVw: 0.08, rot: 0, shape: () => ROLES[0], word: () => "POWERS", wordY: 0.55, wordSize: 0.095, wordOp: 1, side: 0, split: 0 },
      { id: "jelly-stage-features", anchorOff: 0.18, x: 0.5, y: 0.55, rVw: 0.0675, rot: 0.05, shape: () => ROLES[0], word: () => "POWERS", wordY: 0.55, wordSize: 0.095, wordOp: 1, side: 0, split: 1 },
      { id: "jelly-stage-features", anchorOff: 0.34, x: 0.5, y: 0.55, rVw: 0.0875, rot: 0, shape: () => ROLES[0], word: () => "ONE CARD", wordY: 0.55, wordSize: 0.0875, wordOp: 1, side: 0, split: 0 },
      { id: "jelly-stage-demos", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.08, rot: 0.06, shape: () => ROLES[8], word: () => "LIVE", wordY: 0.55, wordSize: 0.085, wordOp: 1, side: 0, split: 0 },
      { id: "jelly-stage-why", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.08, rot: -0.06, shape: () => ROLES[3], word: () => "WHY?", wordY: 0.55, wordSize: 0.085, wordOp: 0.8, side: 0, split: 0 },
      { id: "jelly-stage-approval", anchorOff: 0, stage: true, x: 0.5, xDesk: 0.74, y: 0.55, rVw: 0.105, rot: 0,
        shape: () => (s.approvalShape ? SPECIAL[s.approvalShape] : ROLES[0]),
        word: () => (s.approvalShape ? SPECIAL[s.approvalShape].word : "LEADS"), wordY: 0.55, wordSize: 0.105, wordOp: 1, side: 0, split: 0 },
      { id: "jelly-approval", anchorOff: 0.85, x: 0.87, y: 0.32, rVw: 0.0475, rot: 0.08,
        shape: () => (s.approvalShape ? SPECIAL[s.approvalShape] : ROLES[0]),
        word: () => (s.approvalShape ? SPECIAL[s.approvalShape].word : "LEADS"), wordY: 0.32, wordSize: 0.065, wordOp: 0.22, side: 0, split: 0 },
      { id: "jelly-stage-pricing", anchorOff: 0, stage: true, x: 0.5, xDesk: 0.76, y: 0.55, rVw: 0.11, rot: 0, shape: () => SPECIAL.coin, word: () => "₹499", wordY: 0.55, wordSize: 0.105, wordOp: 0.85, side: 0, split: 0 },
      /* Pricing cards: decoration hidden (shrunk + word off) so nothing
         sits partly obscured behind the step/pricing cards. */
      { id: "jelly-pricing", anchorOff: 1.05, x: 0.5, y: 0.55, rVw: 0.001, rot: 0, shape: () => SPECIAL.coin, word: () => "₹499", wordY: 0.55, wordSize: 0.065, wordOp: 0, side: 0, split: 0 },
      { id: "jelly-pricing", anchorOff: 1.95, x: 0.5, y: 0.55, rVw: 0.001, rot: 0, shape: () => SPECIAL.coin, word: () => "₹499", wordY: 0.55, wordSize: 0.065, wordOp: 0, side: 0, split: 0 },
      { id: "jelly-stage-faq", anchorOff: 0, stage: true, x: 0.5, xDesk: 0.24, y: 0.55, rVw: 0.11, rot: -0.05, shape: () => SPECIAL.question, word: () => "Hmm", wordY: 0.55, wordSize: 0.11, wordOp: 1, side: 0, split: 0 },
      { id: "jelly-faq", anchorOff: 0.95, x: 0.87, y: 0.32, rVw: 0.05, rot: 0.1, shape: () => SPECIAL.question, word: () => "Hmm", wordY: 0.32, wordSize: 0.07, wordOp: 0.3, side: 0, split: 0 },
      { id: "jelly-faq", anchorOff: 1.75, x: 0.13, y: 0.32, rVw: 0.05, rot: -0.1, shape: () => SPECIAL.question, word: () => "Hmm", wordY: 0.32, wordSize: 0.07, wordOp: 0.12, side: 0, split: 0 },
      /* FAQ mascot + "Hmm" fully fade/shrink before the footer heading. */
      { id: "jelly-footer", anchorOff: 0.02, x: 0.5, y: 0.55, rVw: 0.001, rot: 0, shape: () => SPECIAL.question, word: () => "Hmm", wordY: 0.55, wordSize: 0.07, wordOp: 0, side: 0, split: 0 },
      { id: "jelly-stage-footer", anchorOff: 0, stage: true, x: 0.5, y: 0.55, rVw: 0.11, rot: 0, shape: () => ROLES[0], word: () => "GROWX", wordY: 0.55, wordSize: 0.11, wordOp: 1, side: 0, split: 0 },
    ];

    let raf = 0, last = performance.now(), running = true;
    let anchorCache: number[] = [], anchorDocH = 0, anchorTick = 0;
    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1); // soft edges enhance jelly, keeps 60fps
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gl?.resize(window.innerWidth, window.innerHeight, dpr);
      anchorCache = []; // recompute stop anchors for new viewport
      if (!s.started) { s.x = window.innerWidth / 2; s.y = window.innerHeight / 2; s.started = true; }
    };
    resize();
    window.addEventListener("resize", resize);
    const onVis = () => { running = !document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);
    const onPointer = (e: PointerEvent) => {
      s.pointerX = e.clientX / window.innerWidth;
      s.pointerY = e.clientY / window.innerHeight;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    /* Semi-implicit Euler spring, damping ratio zeta ~0.4-0.5:
       10-20% overshoot, settles in ~0.6-0.9s. omega = natural freq. */
    const spring = (pos: number, vel: number, target: number, omega: number, zeta: number, dt: number) => {
      const acc = omega * omega * (target - pos) - 2 * zeta * omega * vel;
      vel += acc * dt;
      return [pos + vel * dt, vel] as const;
    };

    const drawFeature = (cx: number, cy: number, R: number, shape: Shape, scale: number) => {
      if (scale <= 0.01) return;
      if (!["lens", "note", "leaf", "phone", "check", "clock", "coin", "question", "letter", "plane", "browser", "chat", "calendar", "star", "bag"].includes(shape.feature)) return;
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-cx, -cy);
      ctx.globalAlpha = Math.min(1, Math.max(0.75, scale));
      ctx.strokeStyle = "rgba(36,18,7,0.88)"; ctx.fillStyle = "rgba(36,18,7,0.88)";
      ctx.lineWidth = Math.max(3, R * 0.05); ctx.lineCap = "round"; ctx.lineJoin = "round";
      const white = "rgba(255,255,255,0.94)";
      switch (shape.feature) {
        case "hardhat":
          ctx.beginPath(); ctx.arc(cx, cy - R * 0.52, R * 0.52, Math.PI, 0); ctx.closePath();
          ctx.fillStyle = "#FFC400"; ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx - R * 0.68, cy - R * 0.58, R * 1.36, R * 0.16, R * 0.08);
          ctx.fillStyle = "#FFB300"; ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx - R * 0.13, cy - R * 1.12, R * 0.26, R * 0.3, R * 0.1);
          ctx.fillStyle = "#FFD54F"; ctx.fill();
          break;
        case "lens":
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.36, R * 0.27, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,0.38)"; ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.36, R * 0.13, 0, TAU); ctx.fillStyle = "rgba(36,18,7,0.85)"; ctx.fill();
          ctx.beginPath(); ctx.arc(cx - R * 0.05, cy + R * 0.3, R * 0.04, 0, TAU); ctx.fillStyle = "#fff"; ctx.fill();
          break;
        case "blades":
          ctx.lineWidth = Math.max(4, R * 0.06);
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.32, cy + R * 0.6); ctx.lineTo(cx + R * 0.32, cy + R * 0.16);
          ctx.moveTo(cx + R * 0.32, cy + R * 0.6); ctx.lineTo(cx - R * 0.32, cy + R * 0.16); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx - R * 0.36, cy + R * 0.66, R * 0.1, 0, TAU); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx + R * 0.36, cy + R * 0.66, R * 0.1, 0, TAU); ctx.stroke();
          break;
        case "tooth":
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.24, cy + R * 0.3);
          ctx.quadraticCurveTo(cx, cy + R * 0.14, cx + R * 0.24, cy + R * 0.3);
          ctx.quadraticCurveTo(cx + R * 0.28, cy + R * 0.66, cx + R * 0.11, cy + R * 0.66);
          ctx.quadraticCurveTo(cx, cy + R * 0.46, cx - R * 0.11, cy + R * 0.66);
          ctx.quadraticCurveTo(cx - R * 0.28, cy + R * 0.66, cx - R * 0.24, cy + R * 0.3);
          ctx.fillStyle = white; ctx.fill();
          break;
        case "ring":
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.44, R * 0.21, 0, TAU);
          ctx.strokeStyle = white; ctx.lineWidth = R * 0.09; ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx, cy + R * 0.06); ctx.lineTo(cx + R * 0.14, cy + R * 0.24); ctx.lineTo(cx - R * 0.14, cy + R * 0.24);
          ctx.closePath(); ctx.fillStyle = white; ctx.fill();
          break;
        case "note":
          ctx.font = `${R * 0.66}px ${s.bodyFont}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = white; ctx.fillText("♪", cx, cy + R * 0.44);
          break;
        case "leaf":
          ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.44, R * 0.14, R * 0.28, 0.5, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.fill();
          ctx.beginPath(); ctx.moveTo(cx - R * 0.12, cy + R * 0.66); ctx.quadraticCurveTo(cx, cy + R * 0.44, cx + R * 0.13, cy + R * 0.2);
          ctx.strokeStyle = "rgba(71,24,6,0.5)"; ctx.lineWidth = Math.max(2, R * 0.03); ctx.stroke();
          break;
        case "phone":
          ctx.beginPath(); ctx.roundRect(cx - R * 0.21, cy + R * 0.1, R * 0.42, R * 0.6, R * 0.09);
          ctx.fillStyle = white; ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.34, R * 0.11, 0, TAU); ctx.fillStyle = css(shape.body); ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx - R * 0.12, cy + R * 0.52, R * 0.24, R * 0.07, R * 0.035);
          ctx.fillStyle = "rgba(36,18,7,0.35)"; ctx.fill();
          break;
        case "check":
          ctx.strokeStyle = "#1E9E57"; ctx.lineWidth = R * 0.34;
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.85, cy + R * 0.05); ctx.lineTo(cx - R * 0.28, cy + R * 0.72); ctx.lineTo(cx + R * 0.95, cy - R * 0.78);
          ctx.stroke();
          break;
        case "clock": {
          const a = s.t * 0.9;
          ctx.fillStyle = css(shape.body);
          ctx.beginPath(); ctx.arc(cx - R * 0.72, cy - R * 0.82, R * 0.3, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(cx + R * 0.72, cy - R * 0.82, R * 0.3, 0, TAU); ctx.fill();
          ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = R * 0.16;
          ctx.beginPath();
          ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * R * 0.85, cy + Math.sin(a - Math.PI / 2) * R * 0.85);
          ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a * 12 - Math.PI / 2) * R * 0.58, cy + Math.sin(a * 12 - Math.PI / 2) * R * 0.58);
          ctx.stroke();
          ctx.strokeStyle = "rgba(36,18,7,0.88)"; ctx.lineWidth = R * 0.1;
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.5, cy + R * 1.0); ctx.lineTo(cx - R * 0.72, cy + R * 1.34);
          ctx.moveTo(cx + R * 0.5, cy + R * 1.0); ctx.lineTo(cx + R * 0.72, cy + R * 1.34);
          ctx.stroke();
          break;
        }
        case "dumbbell":
          ctx.strokeStyle = "rgba(36,18,7,0.88)"; ctx.lineWidth = R * 0.07;
          ctx.beginPath(); ctx.moveTo(cx - R * 0.42, cy + R * 0.44); ctx.lineTo(cx + R * 0.42, cy + R * 0.44); ctx.stroke();
          ctx.fillStyle = white;
          [-1, 1].forEach((sd) => {
            ctx.beginPath(); ctx.roundRect(cx + sd * R * 0.30 - R * 0.055, cy + R * 0.44 - R * 0.20, R * 0.11, R * 0.40, R * 0.05); ctx.fill();
            ctx.beginPath(); ctx.roundRect(cx + sd * R * 0.43 - R * 0.045, cy + R * 0.44 - R * 0.14, R * 0.09, R * 0.28, R * 0.04); ctx.fill();
          });
          break;
        case "book":
          ctx.fillStyle = white;
          ctx.beginPath(); ctx.roundRect(cx - R * 0.34, cy + R * 0.24, R * 0.68, R * 0.42, R * 0.06); ctx.fill();
          ctx.strokeStyle = "rgba(36,18,7,0.55)"; ctx.lineWidth = Math.max(2, R * 0.03);
          ctx.beginPath(); ctx.moveTo(cx, cy + R * 0.24); ctx.lineTo(cx, cy + R * 0.66); ctx.stroke();
          [-0.22, -0.10, 0.10, 0.22].forEach((dx) => {
            ctx.beginPath(); ctx.moveTo(cx + dx * R - R * 0.05, cy + R * 0.38); ctx.lineTo(cx + dx * R + R * 0.05, cy + R * 0.38); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(cx + dx * R - R * 0.05, cy + R * 0.50); ctx.lineTo(cx + dx * R + R * 0.05, cy + R * 0.50); ctx.stroke();
          });
          break;
        case "cloche":
          ctx.fillStyle = white;
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.58, R * 0.34, Math.PI, 0); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.20, R * 0.06, 0, TAU); ctx.fill();
          ctx.strokeStyle = white; ctx.lineWidth = R * 0.06;
          ctx.beginPath(); ctx.moveTo(cx - R * 0.42, cy + R * 0.66); ctx.lineTo(cx + R * 0.42, cy + R * 0.66); ctx.stroke();
          break;
        case "hanger":
          ctx.strokeStyle = white; ctx.lineWidth = R * 0.055;
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.22, R * 0.09, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx, cy + R * 0.31); ctx.lineTo(cx - R * 0.38, cy + R * 0.62);
          ctx.lineTo(cx + R * 0.38, cy + R * 0.62); ctx.closePath(); ctx.stroke();
          break;
        case "gem":
          ctx.fillStyle = white;
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.30, cy + R * 0.26); ctx.lineTo(cx + R * 0.30, cy + R * 0.26);
          ctx.lineTo(cx, cy + R * 0.68); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "rgba(36,18,7,0.35)"; ctx.lineWidth = Math.max(2, R * 0.028);
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.30, cy + R * 0.26); ctx.lineTo(cx - R * 0.12, cy + R * 0.26); ctx.lineTo(cx, cy + R * 0.68);
          ctx.moveTo(cx + R * 0.12, cy + R * 0.26); ctx.lineTo(cx, cy + R * 0.68);
          ctx.moveTo(cx - R * 0.12, cy + R * 0.26); ctx.lineTo(cx + R * 0.12, cy + R * 0.26); ctx.stroke();
          break;
        case "house":
          ctx.fillStyle = white;
          ctx.beginPath(); ctx.roundRect(cx - R * 0.24, cy + R * 0.40, R * 0.48, R * 0.32, R * 0.04); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.34, cy + R * 0.42); ctx.lineTo(cx, cy + R * 0.14); ctx.lineTo(cx + R * 0.34, cy + R * 0.42);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = css(shape.body);
          ctx.beginPath(); ctx.roundRect(cx - R * 0.08, cy + R * 0.52, R * 0.16, R * 0.20, R * 0.07); ctx.fill();
          break;
        case "cross":
          ctx.fillStyle = white;
          ctx.beginPath(); ctx.roundRect(cx - R * 0.11, cy + R * 0.20, R * 0.22, R * 0.50, R * 0.08); ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx - R * 0.25, cy + R * 0.34, R * 0.50, R * 0.22, R * 0.08); ctx.fill();
          break;
        case "bulb":
          ctx.fillStyle = "#FFF3C4";
          ctx.beginPath(); ctx.arc(cx, cy + R * 0.40, R * 0.24, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(36,18,7,0.75)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.10, cy + R * 0.62, R * 0.20, R * 0.12, R * 0.04); ctx.fill();
          ctx.strokeStyle = "#FFF3C4"; ctx.lineWidth = R * 0.045;
          [-0.7, -0.35, 0, 0.35, 0.7].forEach((a) => {
            ctx.beginPath();
            ctx.moveTo(cx + Math.sin(a) * R * 0.34, cy + R * 0.40 - Math.cos(a) * R * 0.34);
            ctx.lineTo(cx + Math.sin(a) * R * 0.44, cy + R * 0.40 - Math.cos(a) * R * 0.44);
            ctx.stroke();
          });
          break;
        case "lipstick":
          ctx.fillStyle = "rgba(36,18,7,0.9)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.13, cy + R * 0.42, R * 0.26, R * 0.32, R * 0.05); ctx.fill();
          ctx.fillStyle = "#FF3D71";
          ctx.beginPath();
          ctx.moveTo(cx - R * 0.10, cy + R * 0.44); ctx.lineTo(cx - R * 0.10, cy + R * 0.24);
          ctx.quadraticCurveTo(cx + R * 0.10, cy + R * 0.12, cx + R * 0.10, cy + R * 0.30);
          ctx.lineTo(cx + R * 0.10, cy + R * 0.44); ctx.closePath(); ctx.fill();
          break;
        case "plane":
          ctx.fillStyle = white;
          ctx.save(); ctx.translate(cx, cy + R * 0.44); ctx.rotate(-0.35);
          ctx.beginPath(); ctx.ellipse(0, 0, R * 0.38, R * 0.11, 0, 0, TAU); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-R * 0.02, 0); ctx.lineTo(-R * 0.20, R * 0.26); ctx.lineTo(R * 0.10, R * 0.04); ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-R * 0.34, 0); ctx.lineTo(-R * 0.46, -R * 0.20); ctx.lineTo(-R * 0.22, -R * 0.04); ctx.closePath(); ctx.fill();
          ctx.restore();
          break;
        case "lotus":
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          [-0.55, 0, 0.55].forEach((a) => {
            ctx.save(); ctx.translate(cx, cy + R * 0.62); ctx.rotate(a);
            ctx.beginPath(); ctx.ellipse(0, -R * 0.20, R * 0.13, R * 0.24, 0, 0, TAU); ctx.fill();
            ctx.restore();
          });
          break;
        case "browser":
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.78, cy - R * 0.68, R * 1.56, R * 0.30, R * 0.14); ctx.fill();
          ["#FF5A5A", "#FFC400", "#2FBF71"].forEach((c, i) => {
            ctx.beginPath(); ctx.arc(cx - R * 0.58 + i * R * 0.24, cy - R * 0.53, R * 0.065, 0, TAU);
            ctx.fillStyle = c; ctx.fill();
          });
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.70, cy + R * 0.34, R * 0.62, R * 0.16, R * 0.08); ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx + R * 0.08, cy + R * 0.34, R * 0.62, R * 0.16, R * 0.08); ctx.fill();
          ctx.beginPath(); ctx.roundRect(cx - R * 0.70, cy + R * 0.58, R * 1.40, R * 0.14, R * 0.07); ctx.fill();
          break;
        case "chat":
          ctx.fillStyle = white;
          [-0.34, 0, 0.34].forEach((dx) => {
            ctx.beginPath(); ctx.arc(cx + dx * R, cy + R * 0.42, R * 0.09, 0, TAU); ctx.fill();
          });
          break;
        case "calendar":
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.72, cy - R * 0.72, R * 1.44, R * 0.34, R * 0.14); ctx.fill();
          ctx.fillStyle = "rgba(36,18,7,0.80)";
          [-0.42, 0.42].forEach((dx) => {
            ctx.beginPath(); ctx.roundRect(cx + dx * R - R * 0.07, cy - R * 0.96, R * 0.14, R * 0.34, R * 0.07); ctx.fill();
          });
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          [-0.44, 0, 0.44].forEach((dx) => [0.48, 0.72].forEach((dy) => {
            ctx.beginPath(); ctx.arc(cx + dx * R, cy + dy * R, R * 0.075, 0, TAU); ctx.fill();
          }));
          break;
        case "star":
          ctx.fillStyle = "rgba(255,255,255,0.55)";
          ctx.beginPath(); ctx.arc(cx - R * 0.30, cy - R * 0.42, R * 0.10, 0, TAU); ctx.fill();
          break;
        case "bag":
          ctx.strokeStyle = white; ctx.lineWidth = R * 0.09;
          ctx.beginPath(); ctx.arc(cx, cy - R * 0.62, R * 0.34, Math.PI, 0); ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.88)";
          ctx.beginPath(); ctx.roundRect(cx - R * 0.46, cy + R * 0.42, R * 0.92, R * 0.16, R * 0.08); ctx.fill();
          break;
        case "coin": case "question": case "letter":
          ctx.font = `800 ${R * 1.9}px ${shape.feature === "coin" ? s.bodyFont : s.displayFont}`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = css(shape.body);
          ctx.fillText(shape.glyph ?? "?", cx, cy + R * 0.12);
          break;
      }
      ctx.restore();
    };

    const drawBlob2d = (
      cx: number, cy: number, R: number, shape: Shape, radii: Float32Array,
      opts: { squash?: number; stretchA?: number; stretch?: number; happy?: number; blink?: number;
        featureScale?: number; eyeSqueeze?: number; alpha?: number; rot?: number; morphEnv?: number;
        word?: { text: string; dx: number; dy: number; size: number; rot: number } } = {},
    ) => {
      const t = s.t;
      /* Idle: breath 1.5% scale, 3.5s period; wobble handled by caller rot. */
      const breathe = s.reduced ? 1 : 1 + Math.sin(t * (TAU / 3.5)) * 0.015;
      const env = s.reduced ? 0 : (opts.morphEnv ?? 0); // morph stretch envelope 0..1
      const sq = opts.squash ?? 0;
      /* Volume-preserving squash: sy from squash+morph stretch, sx = 1/sqrt(sy). */
      let sy = (1 - sq) * (1 + env * 0.25) * breathe;
      let sx = breathe / Math.sqrt(Math.max(0.35, sy / breathe));
      sx *= 1.08; sy *= 0.93; // chubby mochi resting proportions
      const stretch = opts.stretch ?? 0;
      ctx.save();
      ctx.globalAlpha = opts.alpha ?? 1;
      ctx.translate(cx, cy);
      ctx.rotate((opts.rot ?? 0) + env * 0.18 * s.morphDir);
      if (stretch > 0.01) {
        ctx.rotate(opts.stretchA ?? 0);
        sx *= 1 + stretch; sy *= 1 / Math.sqrt(1 + stretch); // volume preserved
        ctx.rotate(-(opts.stretchA ?? 0));
      }
      /* Soft halo only — no drop/contact shadow; the body floats. */
      const halo = ctx.createRadialGradient(0, 0, R * 0.4, 0, 0, R * 1.55);
      halo.addColorStop(0, css(shape.body, 0.20)); halo.addColorStop(1, css(shape.body, 0));
      ctx.beginPath(); ctx.arc(0, 0, R * 1.55, 0, TAU); ctx.fillStyle = halo; ctx.fill();

      const blobPath = (scale: number) => {
        const path = new Path2D();
        for (let i = 0; i <= N; i++) {
          const th = ((i % N) / N) * TAU;
          const wob = s.reduced ? 0 : Math.sin(3 * th + t * 1.9) * 0.012 + Math.sin(5 * th - t * 1.5) * 0.009;
          const r = R * scale * (radii[i % N] + wob);
          const px = Math.cos(th) * r * sx;
          let py = Math.sin(th) * r * sy;
          if (py > R * 0.82 * sy) py = R * 0.82 * sy + (py - R * 0.82 * sy) * 0.55; // soft seat
          if (i === 0) path.moveTo(px, py); else path.lineTo(px, py);
        }
        path.closePath();
        return path;
      };
      const path = blobPath(1);

      /* Fake thickness: thin top-left nearly clear pale, thick centre
         saturated, dark bottom rim grounds the body. */
      const grad = ctx.createLinearGradient(-R * 0.5, -R, R * 0.25, R);
      grad.addColorStop(0, css(mix(shape.body, [255, 255, 255], 0.14), 0.99));
      grad.addColorStop(0.38, css(mix(shape.body, [255, 255, 255], 0.03), 1));
      grad.addColorStop(0.72, css(shape.body, 0.99));
      grad.addColorStop(1, css(mix(shape.body, [0, 0, 0], 0.30), 0.97));
      ctx.fillStyle = grad; ctx.fill(path);

      ctx.save(); ctx.clip(path);
      /* Fake refraction: giant word inverted/distorted through the body,
         stronger near thin edges, occluded by the thick centre. */
      if (opts.word && opts.word.text) {
        ctx.save();
        try { ctx.filter = "blur(2px)"; } catch { /* filter optional */ }
        ctx.translate(-opts.word.dx * 1.1, -opts.word.dy * 1.1);
        ctx.scale(-1.1, 1.1); ctx.rotate(-opts.word.rot);
        ctx.font = `${opts.word.size}px ${s.displayFont}`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = css(mix(shape.body, [0, 0, 0], 0.55), 0.07);
        ctx.fillText(opts.word.text, 0, 0);
        ctx.restore();
        const thick = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.05);
        thick.addColorStop(0, css(shape.body, 0.96));
        thick.addColorStop(0.62, css(shape.body, 0.72));
        thick.addColorStop(1, css(shape.body, 0.04));
        ctx.fillStyle = thick; ctx.fillRect(-R * 1.4, -R * 1.4, R * 2.8, R * 2.8);
      }
      /* Inner lighter core (~0.72) for fake thickness depth. */
      const core = ctx.createRadialGradient(-R * 0.22, -R * 0.3, R * 0.05, 0, 0, R * 0.78);
      core.addColorStop(0, "rgba(255,255,255,0.16)");
      core.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = core; ctx.fill(blobPath(0.72));
      /* Tiny internal bubbles, lower/thinner regions. */
      for (let i = 0; i < 9; i++) {
        const bx = Math.sin(t * 0.4 + i * 2.4) * R * 0.6;
        const by = R * 0.15 + ((t * 11 + i * 47) % (R * 0.85));
        ctx.beginPath(); ctx.arc(bx, by, 1.4 + (i % 3) * 1.5, 0, TAU);
        ctx.fillStyle = "rgba(255,255,255,0.42)"; ctx.fill();
      }
      /* Hard-edged white window specular, top-left. */
      ctx.save();
      ctx.translate(-R * 0.36, -R * 0.52); ctx.rotate(-0.5);
      ctx.beginPath(); ctx.roundRect(-R * 0.21, -R * 0.075, R * 0.42, R * 0.15, R * 0.07);
      ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.roundRect(-R * 0.09, -R * 0.88, R * 0.18, R * 0.045, R * 0.02);
      ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fill(); // top dash
      /* Fresnel rim: thin streak right, bright caustic along bottom edge. */
      ctx.beginPath(); ctx.arc(0, 0, R * 0.965, -Math.PI * 0.32, Math.PI * 0.18);
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = R * 0.035; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R * 0.94, Math.PI * 0.18, Math.PI * 0.82);
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = R * 0.07; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R * 0.9, Math.PI * 0.3, Math.PI * 0.7);
      ctx.strokeStyle = css(mix(shape.body, [255, 255, 255], 0.55), 0.8); ctx.lineWidth = R * 0.1; ctx.stroke();
      ctx.restore();

      for (let i = 0; i < 4; i++) { // external droplets, elongating into drips
        const a = t * (0.4 + i * 0.14) + i * 1.7;
        const dx = Math.cos(a) * R * 1.24, dy = Math.sin(a) * R * 0.96;
        ctx.save(); ctx.translate(dx, dy); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.ellipse(0, 0, R * (0.035 + i * 0.012), R * (0.06 + i * 0.02), 0, 0, TAU);
        ctx.fillStyle = css(shape.body, 0.85); ctx.fill(); ctx.restore();
      }

      drawFeature(0, 0, R, shape, opts.featureScale ?? 1);

      /* Cute face — big glossy eyes low-centre, blush, tiny mouth. */
      const glyphy = ["check", "clock", "coin", "question", "letter"].includes(shape.feature);
      const fsc = shape.faceScale ?? 1;
      const eyeY = (shape.eyeY + (glyphy ? 0 : 0.08)) * R;
      if (!glyphy) {
        const blushA = 0.30 + (opts.happy ?? 0) * 0.35;
        [-1, 1].forEach((side) => {
          const bx = side * R * 0.47 * fsc, by = eyeY + R * 0.30 * fsc;
          const bg = ctx.createRadialGradient(bx, by, 0, bx, by, R * 0.17);
          bg.addColorStop(0, `rgba(255,110,140,${blushA})`);
          bg.addColorStop(1, "rgba(255,110,140,0)");
          ctx.save(); ctx.translate(bx, by); ctx.scale(1, 0.62); ctx.translate(-bx, -by);
          ctx.beginPath(); ctx.arc(bx, by, R * 0.17, 0, TAU); ctx.fillStyle = bg; ctx.fill();
          ctx.restore();
        });
      }
      const lookX = (s.pointerX - 0.5) * R * 0.14, lookY = (s.pointerY - 0.5) * R * 0.08;
      const open = Math.max(0.1, (1 - (opts.blink ?? 0) * 0.9) * (1 - (opts.eyeSqueeze ?? 0) * 0.9));
      ctx.strokeStyle = "#241207"; ctx.fillStyle = "#241207";
      ctx.lineWidth = Math.max(3, R * 0.045); ctx.lineCap = "round";
      [-1, 1].forEach((side) => {
        const ex = side * R * 0.26 * fsc + lookX, ey = eyeY + lookY;
        if ((opts.happy ?? 0) > 0.4) {
          ctx.beginPath(); ctx.arc(ex, ey + R * 0.07, R * 0.15, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        } else if (open < 0.32) { // squint slit
          ctx.beginPath(); ctx.moveTo(ex - R * 0.11, ey); ctx.lineTo(ex + R * 0.11, ey); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.105 * fsc, R * 0.17 * fsc * open, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.95)";
          ctx.fillRect(ex - R * 0.045, ey - R * 0.11 * open, R * 0.065, R * 0.065); // window highlight
          ctx.beginPath(); ctx.arc(ex + R * 0.04, ey + R * 0.06 * open, R * 0.022, 0, TAU); ctx.fill(); // sparkle
          ctx.fillStyle = "#241207";
        }
      });
      if (!glyphy) {
        const mx = lookX * 0.5, my = eyeY + R * 0.34 * fsc;
        if ((opts.happy ?? 0) > 0.65) { // open happy smile with tongue
          ctx.beginPath(); ctx.arc(mx, my, R * 0.11, 0, Math.PI); ctx.closePath();
          ctx.fillStyle = "#5B2410"; ctx.fill();
          ctx.beginPath(); ctx.ellipse(mx, my + R * 0.07, R * 0.06, R * 0.04, 0, 0, TAU);
          ctx.fillStyle = "#FF8FA8"; ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(mx, my - R * 0.05, R * 0.11, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
        }
        if (shape.feature === "none") { // tiny sprout on top
          ctx.strokeStyle = "#2E7D32"; ctx.lineWidth = Math.max(2.5, R * 0.035);
          ctx.beginPath(); ctx.moveTo(0, -R * 0.90); ctx.quadraticCurveTo(R * 0.03, -R * 1.02, R * 0.02, -R * 1.10); ctx.stroke();
          ctx.fillStyle = "#43A047";
          [-1, 1].forEach((sd) => {
            ctx.save(); ctx.translate(sd * R * 0.10, -R * 1.12); ctx.rotate(sd * 0.7);
            ctx.beginPath(); ctx.ellipse(0, 0, R * 0.11, R * 0.055, 0, 0, TAU); ctx.fill();
            ctx.restore();
          });
        }
        if ((opts.happy ?? 0) > 0.35 && !s.reduced) { // sparkles when happy
          ctx.fillStyle = `rgba(255,255,255,${Math.min(0.95, opts.happy ?? 0)})`;
          [[-0.88, -0.55], [0.92, -0.35], [0.78, 0.58]].forEach(([fx, fy], i) => {
            const px2 = fx * R, py2 = fy * R, sr = R * (0.07 + 0.03 * Math.sin(t * 6 + i * 2.1));
            ctx.beginPath();
            ctx.moveTo(px2, py2 - sr); ctx.quadraticCurveTo(px2, py2, px2 + sr, py2);
            ctx.quadraticCurveTo(px2, py2, px2, py2 + sr); ctx.quadraticCurveTo(px2, py2, px2 - sr, py2);
            ctx.quadraticCurveTo(px2, py2, px2, py2 - sr); ctx.fill();
          });
        }
      }
      ctx.restore();
    };

    type BlobOpts = { squash?: number; stretchA?: number; stretch?: number; happy?: number; blink?: number;
      featureScale?: number; eyeSqueeze?: number; alpha?: number; rot?: number; morphEnv?: number;
      prevShape?: Shape; objectMix?: number;
      word?: { text: string; dx: number; dy: number; size: number; rot: number } };
    /* Short/thin silhouettes (cloche, arch, book, scissors) are scaled up
       so every settled profession matches the initial hero mascot height;
       settled envelope itself is exactly 1.0 (transScale/transAlpha). */
    const OBJECT_SCALE: Record<string, number> = {
      restaurant: 1.24, banquet: 1.06, tuition: 1.10, salon: 1.12,
      gym: 1.06, mehndi: 1.04, dj: 1.02, camera: 1.04,
    };
    const drawBlob = (cx: number, cy: number, R0: number, shape: Shape, radii: Float32Array, opts: BlobOpts = {}) => {
      const R = R0 * (OBJECT_SCALE[shape.id] ?? 1);
      if (!gl) { drawBlob2d(cx, cy, R, shape, radii, opts); return; }
      const breathe = s.reduced ? 1 : 1 + Math.sin(s.t * (TAU / 3.5)) * 0.015;
      const env = s.reduced ? 0 : (opts.morphEnv ?? 0);
      let sy = (1 - (opts.squash ?? 0)) * (1 + env * 0.25) * breathe;
      let sx = breathe / Math.sqrt(Math.max(0.35, sy / breathe));
      sx *= 1.08; sy *= 0.93; // chubby mochi resting proportions
      const stretch = opts.stretch ?? 0;
      if (stretch > 0.01) { sx *= 1 + stretch; sy *= 1 / Math.sqrt(1 + stretch); }
      glEntities.push({
        cx, cy, r: R, alpha: opts.alpha ?? 1, color: shape.body, sx, sy,
        rot: (opts.rot ?? 0) + env * 0.18 * s.morphDir,
        feature: FEATURE_ID[shape.feature], featureScale: opts.featureScale ?? 1,
        eyeY: shape.eyeY, happy: opts.happy ?? 0, blink: opts.blink ?? 0,
        eyeSqueeze: opts.eyeSqueeze ?? 0,
        glyph: shape.glyph ?? (shape.feature === "note" ? "\u266a" : ""),
        object: OBJECT_ID[shape.id] ?? 0,
        prevObject: OBJECT_ID[(opts.prevShape ?? shape).id] ?? 0,
        objectMix: opts.objectMix ?? 1,
        faceScale: shape.faceScale ?? 1,
        droplets: opts.word ? 1 : 0,
        seed: (cx * 0.01 + cy * 0.013) % 10,
        radii,
      });
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      s.t += dt;
      const w = window.innerWidth, h = window.innerHeight;
      const p = window.scrollY + h * 0.55;

      /* --- scroll-stop blending (anchors cached; stage stops anchor to stage centre) --- */
      anchorTick++;
      const docH = document.documentElement.scrollHeight;
      if (!anchorCache.length || docH !== anchorDocH || anchorTick % 45 === 0) {
        anchorDocH = docH;
        anchorCache = stops.map((st) => {
          const el = document.getElementById(st.id);
          if (!el) return Number.MAX_SAFE_INTEGER;
          const rect = el.getBoundingClientRect();
          return rect.top + window.scrollY + (st.stage ? rect.height / 2 : st.anchorOff * h);
        });
      }
      const anchors = anchorCache;
      let i = 0;
      while (i < stops.length - 2 && p > anchors[i + 1]) i++;
      const span = Math.max(1, anchors[i + 1] - anchors[i]);
      const bt = smooth((p - anchors[i]) / span);
      const A = stops[i], B = stops[i + 1];
      const L = (a: number, b: number) => a + (b - a) * bt;
      const near = bt < 0.5 ? A : B;
      const targetShape = near.shape();
      if (s.shapeKey !== (s.letterShape && near.id === "jelly-stage-hero" ? "letter" : targetShape.id)) {
        setShape(targetShape, s.letterShape && near.id === "jelly-stage-hero" ? "letter" : undefined);
      }
      const desk = w >= 1024;
      const scrollY = window.scrollY;
      /* Phone jelly +50% (owner: laptop size right, phone too small); smooth 768-1024 */
      const phoneScale = w < 768 ? 1.5 : w >= 1024 ? 1 : 1.5 - 0.5 * ((w - 768) / 256);
      /* Hero/carousel: renderer + hit area anchor to the STAGE element
         itself (rect centre, recomputed every frame on resize/scroll), so
         the mascot sits in the reserved space between subtitle and form
         and its lower half never slides behind the dark form. */
      /* Document-space targets: the mascot belongs to its section stage,
         exits with the hero as it scrolls away, then travels to the next
         stage — it does not stay fixed in the viewport overlapping the
         incoming heading/copy. Position travel is delayed (posT) so it
         leaves with section A before arriving at section B; same-section
         stops (split scrub) keep continuous blending. */
      const stopDocTarget = (st: Stop, anchor: number): [number, number] => {
        let x = (desk ? (st.xDesk ?? st.x) : st.x) * w;
        if (st.id === "jelly-stage-hero" || st.id === "jelly-stage-carousel") {
          const el = document.getElementById(st.id);
          if (el) { const r = el.getBoundingClientRect(); x = r.left + r.width / 2; }
        }
        const docY = anchor + ((desk ? (st.yDesk ?? st.y) : st.y) - 0.55) * h;
        return [x, docY];
      };
      const [ax, aDocY] = stopDocTarget(A, anchors[i]);
      const [bx, bDocY] = stopDocTarget(B, anchors[i + 1]);
      const posT = A.id === B.id ? bt : smooth(clamp01((bt - 0.35) / 0.30));
      const tx = ax + (bx - ax) * posT;
      const ty = aDocY + (bDocY - aDocY) * posT - scrollY;
      /* Fade while travelling between sections so it never sits over
         headings/copy mid-scroll; full opacity at every stop. */
      const transitAlpha = A.id === B.id ? 1
        : 1 - 0.99 * Math.sin(Math.PI * clamp01((bt - 0.02) / 0.86));
      const tr = Math.min(L(A.rVw, B.rVw) * phoneScale * w, desk ? 105 : 160, h * (desk ? 0.18 : 0.27)) * (1 - 0.045 * s.pieces.length);
      const trot = L(A.rot, B.rot);
      const sideOp = L(A.side, B.side), splitT = L(A.split, B.split);

      /* --- springs: position / radius / rotation, zeta ~0.45 --- */
      const posW = s.dragging ? 16 : 8, posZ = s.dragging ? 0.55 : 0.45;
      [s.x, s.vx] = spring(s.x, s.vx, tx + s.dragDX, posW, posZ, dt);
      [s.y, s.vy] = spring(s.y, s.vy, ty + s.dragDY, posW, posZ, dt);
      [s.r, s.vr] = spring(s.r, s.vr, tr, 9, 0.45, dt);
      const tilt = Math.max(-0.16, Math.min(0.16, -s.vx * 0.00035 + (s.dragging ? s.dragDX * 0.0006 : 0)));
      [s.rot, s.vrot] = spring(s.rot, s.vrot, trot + tilt, 7, 0.42, dt); // tilt lag
      [s.squash, s.squashV] = spring(s.squash, s.squashV, 0, 14, 0.35, dt);
      /* Single transition progress (Swap/autoplay/typing/carousel):
         0-12% squash, 12-82% interpolate everything, 82-100% one damped
         settle bounce. Scroll morphs keep the slower spring morph. */
      let transK: number | null = null;
      /* Scale/alpha envelope: exactly 1.0 at progress 1 and stays there.
         Wall-clock progress completes in 580ms regardless of pause or
         autoplay scheduling — pausing never freezes it mid-transition. */
      let transScale = 1, transAlpha = 1;
      if (s.trans) {
        const raw = s.reduced ? 1 : clamp01((now - s.trans.start) / s.trans.dur);
        s.trans.progress = raw;
        transK = smooth(clamp01((raw - 0.12) / 0.70));
        s.morph = transK;
        transScale = 1 - 0.05 * Math.sin(Math.PI * raw);
        transAlpha = 1;
        if (raw >= 0.82 && !s.trans.settled) { s.trans.settled = true; s.squashV += 2.0; }
        if (raw >= 1) {
          s.body = [...s.trans.toBody] as RGB; s.bg = [...s.trans.toBg] as RGB;
          s.morph = 1; s.featureT = 1; s.featureV = 0;
          for (let v = 0; v < N; v++) { s.radii[v] = s.shape.profile((v / N) * TAU); s.vel[v] = 0; }
          s.trans = null; transK = 1; transScale = 1; transAlpha = 1;
          const wipeEl2 = wipeRef.current;
          if (wipeEl2) { wipeEl2.style.opacity = "0"; wipeEl2.style.clipPath = "circle(0px at 50% 50%)"; }
        }
      } else {
        s.morph = Math.min(1, s.morph + dt / 0.9); // scroll morph ~0.9s
      }
      const morphEnv = s.reduced ? 0 : Math.sin(Math.PI * s.morph);

      /* --- per-vertex morph: transition timeline drives radii directly
         so silhouette completes with the 580ms clock; scroll morphs use
         springs. --- */
      let energy = 0;
      if (s.trans && transK !== null) {
        for (let v = 0; v < N; v++) {
          const target = s.shape.profile((v / N) * TAU);
          s.radii[v] = s.trans.fromRadii[v] + (target - s.trans.fromRadii[v]) * transK;
          s.vel[v] = 0;
        }
        s.featureT = transK; s.featureV = 0;
      } else {
        for (let v = 0; v < N; v++) {
          const target = s.shape.profile((v / N) * TAU);
          [s.radii[v], s.vel[v]] = spring(s.radii[v], s.vel[v], target, 11, 0.42, dt);
          energy += Math.abs(s.vel[v]);
        }
        energy /= N;
        [s.featureT, s.featureV] = spring(s.featureT, s.featureV, 1, 10, 0.45, dt);
      }
      /* Features emerge staggered inside the morph, easeOutBack. */
      const featureScale = Math.max(0.3, easeOutBack(clamp01((s.featureT - 0.15) / 0.85)));

      /* --- colour theming: during a transition EVERYTHING (body, disc
         background, CSS vars for nav/form/controls) reads the same
         progress value; outside it, body fast / background liquid-lag. --- */
      const wipeEl = wipeRef.current;
      if (s.trans && transK !== null) {
        /* ONE progress value + ONE interpolation for silhouette tint,
           background, disc, accents and label: the background can never
           turn pink while the jelly/buttons are still blue. Disc radius
           grows linearly with the same progress (no ease-out head start)
           and its colour is the interpolated background, not the target. */
        s.body = mixLch(s.trans.fromBody, s.trans.toBody, transK);
        s.bg = mixLch(s.trans.fromBg, s.trans.toBg, transK);
        const vars: Record<string, RGB> = {};
        Object.keys(s.trans.toVars).forEach((name) => {
          vars[name] = mixLch(s.trans!.fromVars[name], s.trans!.toVars[name], transK!);
        });
        Object.entries(vars).forEach(([name, v]) => root.style.setProperty(name, css(v)));
        if (wipeEl) {
          wipeEl.style.backgroundColor = css(s.bg);
          wipeEl.style.clipPath = `circle(${transK * Math.hypot(w, h) * 1.4}px at ${s.x}px ${s.y}px)`;
          wipeEl.style.opacity = "1";
        }
      } else {
        const bodyK = 1 - Math.exp(-dt / 0.16), bgK = 1 - Math.exp(-dt / 0.45);
        s.body = mixLch(s.body, s.shape.body, bodyK);
        s.bg = mixLch(s.bg, s.shape.bg, bgK);
        if (wipeEl) wipeEl.style.opacity = "0";
      }
      root.style.backgroundColor = css(s.bg);
      document.body.style.backgroundColor = css(s.bg);

      /* --- giant word (fixed DOM behind canvas) --- */
      const wordEl = wordRef.current;
      if (wordEl) {
        /* During a transition the label switches at the midpoint, behind
           the mascot (z-4 under canvas z-5), never over the face. */
        const wText = s.trans && transK !== null
          ? (transK < 0.5 ? s.trans.fromWord : s.trans.toWord)
          : near.word();
        if (wText !== s.wordText) { s.wordText = wText; wordEl.textContent = wText; }
        const wk = 1 - Math.exp(-dt / 0.15); // ~150ms scroll-target lag
        s.wordX += (tx - s.wordX) * wk;
        const aWordDocY = anchors[i] + ((desk ? (A.wordYDesk ?? A.wordY) : A.wordY) - 0.55) * h;
        const bWordDocY = anchors[i + 1] + ((desk ? (B.wordYDesk ?? B.wordY) : B.wordY) - 0.55) * h;
        const wordTargetY = aWordDocY + (bWordDocY - aWordDocY) * posT - scrollY;
        s.wordY += (wordTargetY - s.wordY) * wk;
        const fit = (w * 0.94) / Math.max(1, wText.length * 0.60);
        s.wordSize += (Math.min(L(A.wordSize, B.wordSize) * phoneScale * w, desk ? 93 : 140, fit) - s.wordSize) * wk;
        wordEl.style.color = css(mix(s.body, [0, 0, 0], 0.55), 0.65);
        const wordDip = s.trans && transK !== null ? 0.55 + 0.45 * Math.abs(2 * transK - 1) : 1;
        s.wordOp += (L(A.wordOp, B.wordOp) * wordDip * transitAlpha * transitAlpha - s.wordOp) * wk;
        s.wordRot = morphEnv * 0.06 * s.morphDir; // word arcs during morph, settles straight
        wordEl.style.transform = `translate(-50%,-50%) translate(${s.wordX}px,${s.wordY}px) rotate(${s.wordRot}rad)`;
        wordEl.style.fontSize = `${s.wordSize}px`;
        wordEl.style.opacity = String(s.wordOp);
      }

      /* --- idle life --- */
      s.happy = Math.max(0, s.happy - dt * 0.65);
      s.nextBlink -= dt;
      if (s.nextBlink <= 0) {
        s.blinkT = 0;
        if (!s.doubleBlink && Math.random() < 0.28) { s.doubleBlink = true; s.nextBlink = 0.38; }
        else { s.doubleBlink = false; s.nextBlink = 2.5 + Math.random() * 2.0; }
      }
      s.blinkT += dt;
      s.blink = s.blinkT < 0.22 ? Math.sin(Math.PI * (s.blinkT / 0.22)) : 0; // ~100ms to 0.1 height
      const blinkFor = (phase: number) => {
        const cyc = (s.t + phase) % 3.6;
        return cyc < 0.22 ? Math.sin(Math.PI * (cyc / 0.22)) : 0;
      };
      const bob = s.reduced ? 0 : Math.sin(s.t * (TAU / 3.5)) * Math.min(6, h * 0.008);
      const cx = s.x + (s.reduced ? 0 : Math.sin(s.t * 0.7) * s.r * 0.02), cy = s.y + bob; // gentle sway
      const pinch = Math.min(0.16, energy * 0.55); // morph pinch, volume preserved in drawBlob

      ctx.clearRect(0, 0, w, h);
      glEntities.length = 0;

      /* carousel neighbours in their own object shapes:
         phone 1 each side half-cropped, desktop 2 each side */
      if (sideOp > 0.02) {
        const deskCar = w >= 1024;
        const offsets = deskCar ? [-2, -1, 1, 2] : [-1, 1];
        offsets.forEach((off) => {
          const idx = ((s.role + off) % ROLES.length + ROLES.length) % ROLES.length;
          const sh = ROLES[idx];
          const radii = new Float32Array(N);
          for (let v = 0; v < N; v++) radii[v] = sh.profile((v / N) * TAU);
          const ax = deskCar
            ? (off === -2 ? 0.03 : off === -1 ? 0.20 : off === 1 ? 0.80 : 0.97)
            : (off < 0 ? 0.01 : 0.99);
          const ar = deskCar ? (Math.abs(off) === 1 ? 0.66 : 0.48) : 0.62;
          drawBlob(w * ax, cy + (Math.abs(off) === 2 ? s.r * 0.18 : 0), s.r * ar, sh, radii,
            { alpha: sideOp * transitAlpha * (w < 768 ? 0.55 : 1) * (Math.abs(off) === 2 ? 0.85 : 1), happy: 0.2, blink: blinkFor(off * 1.3), featureScale: 1, rot: off * -0.06 });
        });
      }

      /* split minis bud / melt */
      if (splitT > 0.02) {
        POWERS.forEach((label, idx) => {
          const a = (idx / POWERS.length) * TAU - Math.PI / 2;
          const dist = Math.min(s.r * (w < 768 ? 2.45 : 3.1), h * 0.17, w * 0.40) * splitT; // orbit stays inside features stage
          const mx = cx + Math.cos(a) * dist, my = cy + Math.sin(a) * dist * 0.8;
          const sh = ROLES[(idx + 1) % ROLES.length];
          const radii = new Float32Array(N);
          for (let v = 0; v < N; v++) radii[v] = sh.profile((v / N) * TAU);
          drawBlob(mx, my, s.r * (w < 768 ? 0.38 : 0.44) * splitT, sh, radii,
            { alpha: splitT * transitAlpha, happy: splitT, blink: s.blink, featureScale: splitT, rot: (idx - 2.5) * 0.09 });
          ctx.save();
          ctx.font = `800 ${Math.max(12, s.r * 0.16)}px ${s.bodyFont}`;
          ctx.textAlign = "center"; ctx.globalAlpha = splitT * transitAlpha;
          ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 4; ctx.lineJoin = "round";
          ctx.strokeText(label, mx, my + Math.max(26, s.r * 0.72) * splitT);
          ctx.fillStyle = s.shape.ink;
          ctx.fillText(label, mx, my + Math.max(26, s.r * 0.72) * splitT);
          ctx.restore();
        });
        if (splitT > 0.92) s.happy = Math.max(s.happy, 0.6);
      }

      /* torn pieces (hero only) */
      const heroZone = window.scrollY < h * 0.85;
      if (heroZone || s.merging) {
        s.pieces.forEach((pc, idx) => {
          const SLOTS: [number, number][] = [[0.15, 0.40], [0.85, 0.40], [0.15, 0.68], [0.85, 0.68], [0.50, 0.33], [0.85, 0.54]];
          const slotX = w * SLOTS[idx % SLOTS.length][0];
          const slotY = h * SLOTS[idx % SLOTS.length][1];
          const gx = s.merging ? cx : slotX, gy = s.merging ? cy : slotY;
          [pc.x, pc.vx] = spring(pc.x, pc.vx, gx, 8, 0.45, dt);
          [pc.y, pc.vy] = spring(pc.y, pc.vy, gy, 8, 0.45, dt);
          pc.morph = Math.min(1, pc.morph + dt / 0.9);
          let pEnergy = 0;
          for (let v = 0; v < N; v++) {
            const target = pc.shape.profile((v / N) * TAU);
            [pc.radii[v], pc.vel[v]] = spring(pc.radii[v], pc.vel[v], target, 11, 0.42, dt);
            pEnergy += Math.abs(pc.vel[v]);
          }
          pc.happy = Math.max(0, pc.happy - dt * 0.65);
          drawBlob(pc.x, pc.y, Math.min(w * 0.11 * phoneScale, desk ? 105 : 160) * 0.42, pc.shape, pc.radii,
            { happy: pc.happy, blink: blinkFor(pc.born * 1.7), featureScale: 1, morphEnv: Math.sin(Math.PI * pc.morph), prevShape: pc.prevShape, objectMix: smooth(pc.morph), eyeSqueeze: Math.min(1, pEnergy / N * 3), rot: Math.sin(s.t * 1.3 + pc.born) * 0.03 });
        });
        if (s.merging && s.pieces.every((pc) => Math.hypot(pc.x - cx, pc.y - cy) < s.r * 0.55)) {
          s.pieces = []; s.merging = false; s.happy = 1; s.squashV += 2.2;
          burst(cx, cy, s.body, 18); pop(700);
          setPieceInfo([]); setSelected(-1);
        }
      }

      /* Gooey neck: pieces near the body / merge / hard drag stretch. */
      const neck = (nx: number, ny: number, color: RGB, strength: number) => {
        const d = Math.hypot(nx - cx, ny - cy);
        if (d < 4 || d > s.r * 2.4) return;
        const a = Math.atan2(ny - cy, nx - cx);
        ctx.save(); ctx.translate((cx + nx) / 2, (cy + ny) / 2); ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, d / 2, Math.max(3, s.r * 0.34 * strength * (1 - d / (s.r * 2.6))), 0, 0, TAU);
        ctx.fillStyle = css(color, 0.9); ctx.fill(); ctx.restore();
      };
      if (heroZone || s.merging) s.pieces.forEach((pc) => neck(pc.x, pc.y, pc.shape.body, s.merging ? 1 : 0.8));
      if (s.dragging && Math.hypot(s.dragDX, s.dragDY) > s.r * 0.7) neck(cx + s.dragDX, cy + s.dragDY, s.body, 0.9);

      /* main character */
      const dragDist = Math.hypot(s.dragDX, s.dragDY);
      const stretch = s.dragging ? Math.min(0.34, dragDist / Math.max(1, s.r) * 0.22) : 0;
      drawBlob(cx, cy, s.r * transScale, { ...s.shape, body: s.body }, s.radii, {
        alpha: transAlpha * transitAlpha,
        squash: s.squash * 0.55 - pinch, happy: s.happy, blink: s.blink, morphEnv,
        prevShape: s.prevShape, objectMix: smooth(s.morph),
        featureScale, eyeSqueeze: Math.min(1, energy * 3.2),
        rot: s.rot + (s.reduced ? 0 : Math.sin(s.t * 0.9) * 0.026), // +-1.5deg wobble
        stretch, stretchA: Math.atan2(s.dragDY, s.dragDX),
        word: { text: s.wordText, dx: s.wordX - cx, dy: s.wordY - cy, size: s.wordSize, rot: s.wordRot },
      });

      if (gl) {
        const ok = gl.render(glEntities, {
          text: s.wordText, x: s.wordX, y: s.wordY, size: s.wordSize, rot: s.wordRot,
          color: mix(s.body, [0, 0, 0], 0.55), font: s.displayFont,
        }, s.t, w, h, s.bodyFont);
        if (!ok) gl = null; // context lost: Canvas2D fallback from next frame
      }

      /* particles */
      s.particles = s.particles.filter((pt) => pt.life > 0);
      s.particles.forEach((pt) => {
        pt.life -= dt * 1.4; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * Math.max(0, pt.life), 0, TAU);
        ctx.fillStyle = css(pt.color, Math.max(0, pt.life) * 0.9); ctx.fill();
      });

      /* piece hit buttons follow torn pieces (tap a clone to merge) */
      s.pieces.forEach((pc, idx) => {
        const el = pieceHitRefs.current[idx];
        if (!el) return;
        const d = Math.max(56, Math.min(w * 0.15, 165) * 0.84);
        el.style.width = `${d}px`; el.style.height = `${d}px`;
        el.style.transform = `translate(-50%,-50%) translate(${pc.x}px,${pc.y}px)`;
        el.style.display = heroZone && !s.merging ? "block" : "none";
      });

      /* hit button follows the body */
      const hit = hitRef.current;
      if (hit) {
        const d = Math.min(150, Math.max(72, s.r * 1.7)); // generous, but stays inside the stage
        hit.style.width = `${d}px`; hit.style.height = `${d}px`;
        hit.style.transform = `translate(-50%,-50%) translate(${cx}px,${cy}px)`;
        hit.style.pointerEvents = heroZone ? "auto" : "none";
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVis);
      document.body.style.backgroundColor = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ==================== INTERACTIONS ==================== */
  const onPointerDown = (e: React.PointerEvent) => {
    const s = S.current;
    s.dragging = true; setGrabbing(true);
    s.manualUntil = Date.now() + 3000; // autoplay never fires during/after drag
    s.downX = e.clientX; s.downY = e.clientY;
    s.downAt = performance.now(); s.moved = 0; s.dragDX = 0; s.dragDY = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = S.current;
    if (!s.dragging) return;
    const dx = e.clientX - s.downX, dy = e.clientY - s.downY;
    const dist = Math.hypot(dx, dy);
    s.moved = Math.max(s.moved, dist);
    const cap = Math.min(window.innerWidth * 0.40, 340);
    const pull = Math.min(dist * 0.62, cap);
    const a = Math.atan2(dy, dx);
    s.dragDX = Math.cos(a) * pull; s.dragDY = Math.sin(a) * pull;
    /* tear off a piece */
    const tearDist = window.innerWidth < 768 ? 120 : 220; // short/moderate pull rebounds; strong pull detaches
    if (dist > tearDist && s.pieces.length < 6 && !s.merging) {
      const shape = s.letterShape ?? ROLES[s.role];
      const radii = new Float32Array(N);
      for (let v = 0; v < N; v++) radii[v] = shape.profile((v / N) * TAU);
      const pc: Piece = {
        id: Date.now() + s.pieces.length, shape, prevShape: shape, radii, vel: new Float32Array(N),
        /* detach from the pulled edge, not the centre */
        x: s.x + Math.cos(a) * s.r * 0.9 + s.dragDX * 0.6,
        y: s.y + Math.sin(a) * s.r * 0.9 + s.dragDY * 0.6,
        vx: dx * 0.06, vy: dy * 0.06, happy: 1, born: s.t, morph: 1,
      };
      s.pieces.push(pc);
      setPieceInfo(s.pieces.map((p) => ({ id: p.id, label: p.shape.label })));
      setSelected(s.pieces.length - 1);
      s.happy = 1; s.squashV += 2.6;
      burst(pc.x, pc.y, s.body, 12); pop(760);
      s.dragging = false; setGrabbing(false); s.dragDX = 0; s.dragDY = 0;
    }
  };
  /* Vertical touch scroll: browser takes the gesture (touch-pan-y) and
     fires pointercancel — that is a scroll, never a tap or a swap. */
  const onPointerCancel = () => {
    const s = S.current;
    s.manualUntil = Date.now() + 3000;
    s.dragging = false; setGrabbing(false);
    s.dragDX = 0; s.dragDY = 0; s.moved = 0;
  };
  const onPointerUp = () => {
    const s = S.current;
    if (!s.dragging) return;
    s.manualUntil = Date.now() + 3000;
    s.dragging = false; setGrabbing(false);
    if (s.moved < 9 && performance.now() - s.downAt < 380) {
      s.happy = 1; s.squashV += 2.4;
      if (window.scrollY < window.innerHeight * 0.55 && !typed) advanceHero();
      else pop(560);
    } else {
      /* short pull: rebound only — drag release never swaps profession */
      s.squashV += s.reduced ? 0 : 2.8; pop(420);
    }
    s.dragDX = 0; s.dragDY = 0;
  };

  const onType = (v: string) => {
    setTyped(v);
    S.current.manualUntil = Date.now() + 9000;
    const s = S.current;
    const word = v.trim().toLowerCase().replace(/\s+/g, "");
    if (!word) { s.letterShape = null; setShape(ROLES[s.role]); return; }
    const hit = Object.keys(KEYWORDS).find((k) => word.startsWith(k) || k.startsWith(word) || word.includes(k));
    if (hit) {
      const idx = ROLES.findIndex((r) => r.id === KEYWORDS[hit]);
      if (selected >= 0 && s.pieces[selected]) {
        s.pieces[selected].prevShape = s.pieces[selected].shape;
        s.pieces[selected].shape = ROLES[idx]; s.pieces[selected].morph = 0;
        s.pieces[selected].happy = 1;
        setPieceInfo(s.pieces.map((p) => ({ id: p.id, label: p.shape.label })));
        pop(640);
      } else setRole(idx);
    } else {
      /* unknown word: jelly letter, hue from the text */
      let hash = 0;
      for (const ch of word) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
      const hue = hash / 360;
      const hsl = (h: number, sat: number, li: number): RGB => {
        const k = (n: number) => (n + h * 12) % 12;
        const a = sat * Math.min(li, 1 - li);
        const f = (n: number) => li - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        return [f(0) * 255, f(8) * 255, f(4) * 255];
      };
      const letter: Shape = {
        id: "letter", label: word, word: word.toUpperCase(),
        body: hsl(hue, 0.85, 0.55), bg: hsl(hue, 0.85, 0.80),
        ink: "#33200E", deep: "#241207", accent: css(hsl(hue, 0.85, 0.5)),
        profile: () => SHRINK, feature: "letter", eyeY: -0.62, glyph: word[0].toUpperCase(),
      };
      if (selected >= 0 && s.pieces[selected]) {
        s.pieces[selected].prevShape = s.pieces[selected].shape;
        s.pieces[selected].shape = letter; s.pieces[selected].morph = 0; s.pieces[selected].happy = 1;
        setPieceInfo(s.pieces.map((p) => ({ id: p.id, label: p.shape.label })));
      } else {
        s.letterShape = letter;
        setShape(letter, "letter", true);
      }
      s.squashV += 0.7; pop(500 + (hash % 300));
    }
  };

  const merge = () => {
    const s = S.current;
    if (!s.pieces.length) return;
    s.merging = true; pop(620);
  };

  const moveCarousel = (dir: number) => {
    S.current.manualUntil = Date.now() + 9000;
    S.current.squashV += 2.2; S.current.happy = 1;
    setRole(S.current.role + dir, true);
  };
  const carouselTouch = useRef({ x: 0, y: 0 });
  const onCarouselTouchStart = (e: React.TouchEvent) => {
    carouselTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onCarouselTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - carouselTouch.current.x;
    const dy = e.changedTouches[0].clientY - carouselTouch.current.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) moveCarousel(dx < 0 ? 1 : -1);
  };

  const answerApproval = (yes: boolean) => {
    const s = S.current;
    s.approvalShape = yes ? "check" : "clock";
    s.happy = yes ? 1 : 0;
    setApprovalMsg(yes ? "Demo preview — no message was sent. On your real card, this reply opens in WhatsApp to the customer." : "Saved for later. The enquiry stays on your phone.");
    setShape(SPECIAL[s.approvalShape]);
    if (yes) burst(s.x, s.y, rgb("#2FBF71"), 20);
    pop(yes ? 820 : 380);
  };
  const nextApproval = () => {
    S.current.approvalShape = "";
    setApprovalMsg("");
    setApproval((a) => {
      let next = Math.floor(Math.random() * APPROVALS.length);
      if (next === a) next = (a + 1) % APPROVALS.length;
      return next;
    });
    setShape(ROLES[0]);
  };

  const pill = "jelly-pill inline-block uppercase shadow-xl";
  const sectionHead = (eyebrow: string, title: string, sub?: string) => (
    <div className="relative z-10 mx-auto max-w-2xl px-4 text-center">
      <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-extrabold tracking-[0.18em] uppercase shadow-inner">
        <span className="size-2 rounded-full" style={{ background: "var(--accent)" }} /> {eyebrow}
      </p>
      <h2 className="jelly-display mb-4">{title}</h2>
      {sub && <p className="jelly-copy mx-auto max-w-xl text-base leading-relaxed font-semibold opacity-85 sm:text-lg">{sub}</p>}
    </div>
  );

  const role = ROLES[roleIdx];

  return (
    <div ref={rootRef} className="jelly-home relative overflow-x-clip" style={{ backgroundColor: "#FFB673" }}>
      {/* opening veil flood */}
      <div aria-hidden="true" className="jelly-veil pointer-events-none fixed inset-0 z-[60]"
        style={{
          background: "radial-gradient(circle at 50% 50%, #FF9E2C, #FF7A00 70%)",
          clipPath: phase >= 1 ? "circle(120% at 50% 50%)" : "circle(0% at 50% 50%)",
          opacity: phase >= 2 ? 0 : 1,
        }} />
      {/* theme disc wipe, behind word and character */}
      <div ref={wipeRef} aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[3]" style={{ opacity: 0 }} />
      {/* giant word behind the translucent body */}
      <div ref={wordRef} aria-hidden="true"
        className="jelly-giant-word pointer-events-none fixed top-0 left-0 z-[4]">GROWX</div>
      {/* the one persistent character */}
      <canvas ref={glCanvasRef} className="pointer-events-none fixed inset-0 z-[5] h-full w-full" aria-hidden="true" />
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[5] h-full w-full" aria-hidden="true" />
      <button ref={hitRef} type="button"
        aria-label={`Card preview for ${role.label}. Activate to change profession.`}
        className={`fixed top-0 left-0 z-[45] touch-pan-y rounded-full bg-transparent select-none ${grabbing ? "cursor-grabbing" : "cursor-grab"}`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); S.current.happy = 1; advanceHero(); } }}
      />

      {/* torn-piece hit areas: tap a clone to merge it back */}
      {pieceInfo.map((pc, i) => (
        <button key={pc.id} type="button" aria-label={`Merge the ${pc.label} piece back`}
          ref={(el) => { pieceHitRefs.current[i] = el; }}
          onClick={merge}
          className="fixed top-0 left-0 z-[46] cursor-pointer rounded-full bg-transparent"
          style={{ display: "none" }} />
      ))}

      {/* frosted pill nav */}
      <nav className={`jelly-nav-shell jelly-nav ${phase >= 3 ? "on" : ""} fixed inset-x-3 top-3 z-50 mx-auto flex max-w-4xl items-center justify-between gap-2 rounded-full py-2 pr-2 pl-3 sm:inset-x-6 sm:gap-3 sm:pl-4`}>
        <div className={`jelly-nav-inner ${phase >= 4 ? "on" : ""} flex min-w-0 shrink items-center gap-2.5 leading-none`}>
          <span className="jelly-logo-blob" aria-hidden="true">
            <span className="jelly-logo-eye jelly-logo-eye-l" /><span className="jelly-logo-eye jelly-logo-eye-r" />
            <span className="jelly-logo-blush jelly-logo-blush-l" /><span className="jelly-logo-blush jelly-logo-blush-r" />
            <span className="jelly-logo-smile" />
          </span>
          <span className="flex flex-col">
            <span className="jelly-display text-base whitespace-nowrap sm:text-xl">
              Grow<span style={{ color: "var(--accent)" }}>X</span><span className="hidden min-[430px]:inline"> Digital Card</span>
            </span>
            <span className="mt-0.5 hidden text-[9px] font-extrabold tracking-[0.25em] uppercase opacity-50 sm:block">By GrowX Digitech</span>
          </span>
        </div>
        <div className={`jelly-nav-inner ${phase >= 4 ? "on" : ""} flex shrink-0 items-center gap-1.5 sm:gap-3`}>
          <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play auto-change" : "Pause auto-change"}
            className="jelly-pill jelly-nav-btn flex size-11 shrink-0 items-center justify-center">
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button onClick={() => setSound((v) => !v)} aria-label={sound ? "Mute sounds" : "Enable sounds"}
            className="jelly-pill jelly-nav-btn flex size-11 shrink-0 items-center justify-center">
            {sound ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <span className="jelly-nav-links hidden lg:flex">
            <Link href="#features" className="jelly-nav-link jelly-display px-2.5 py-2 text-sm">Features</Link>
            <Link href="#demos" className="jelly-nav-link jelly-display px-2.5 py-2 text-sm">Demos</Link>
            <Link href="#pricing" className="jelly-nav-link jelly-display px-2.5 py-2 text-sm">Pricing</Link>
            <Link href="#faq" className="jelly-nav-link jelly-display px-2.5 py-2 text-sm">FAQ</Link>
            <Link href="/login" className="jelly-nav-link jelly-display px-2.5 py-2 text-sm">Login</Link>
          </span>
          <Link href="/signup" className="jelly-pill hidden shrink-0 px-4 py-2.5 text-sm whitespace-nowrap text-white uppercase shadow-xl lg:inline-block" style={{ background: "var(--deep)" }}>Create Free Card</Link>
          <button type="button" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-controls="jelly-mobile-menu" aria-label={menuOpen ? "Close menu" : "Open menu"}
            onKeyDown={(e) => { if (e.key === "Escape") setMenuOpen(false); }}
            className="jelly-pill jelly-nav-btn flex size-11 shrink-0 items-center justify-center lg:hidden">
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>
      {menuOpen && (
        <div id="jelly-mobile-menu" className="jelly-card fixed inset-x-3 top-20 z-50 rounded-[2rem] p-4 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {[["Features", "#features"], ["Demos", "#demos"], ["Pricing", "#pricing"], ["FAQ", "#faq"], ["Login", "/login"]].map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className="jelly-display flex min-h-11 items-center rounded-full px-4 py-2 text-base">{label}</Link>
            ))}
            <Link href="/signup" onClick={() => setMenuOpen(false)} className={`${pill} mt-2 px-6 py-3.5 text-center text-white`} style={{ background: "var(--deep)" }}>Create Free Card</Link>
          </nav>
        </div>
      )}

      <main className="relative">
        {/* 1 — HERO */}
        <section id="jelly-hero" className="relative flex min-h-svh flex-col items-center px-4 pt-24 pb-10 text-center md:pt-20">
          <div className={`jelly-open ${phase >= 2 ? "on" : ""} relative z-10 max-w-4xl`}>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-extrabold tracking-[0.18em] uppercase shadow-inner">
              <span className="size-2 rounded-full" style={{ background: "var(--accent)" }} />
              Digital Visiting Card · By GrowX Digitech
            </p>
            <h1 className="jelly-display mb-5">
              One link. Your business.
              <span className="block" style={{ color: "var(--deep)" }}>Your whole world.</span>
            </h1>
            <p className="mx-auto max-w-xl text-base leading-relaxed font-semibold opacity-80 sm:text-lg">
              Call, WhatsApp, services, gallery and Google Reviews —
              everything your customers need, in one link you can share anywhere.
            </p>
          </div>

          {/* Responsive mascot stage between subtitle and form: tall enough
              for the full silhouette + bounce at both sizes (phone dia
              ~26vw, desktop dia capped 210px), so the form below never
              covers the resting mascot. */}
          <div id="jelly-stage-hero" className="relative h-[max(27svh,190px)] w-full md:h-[max(34svh,320px)]">
            <p aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 text-center text-xs font-extrabold tracking-[0.18em] uppercase opacity-60">
              Drag to play
            </p>
            {pieceInfo.length > 0 && (
              <button onClick={merge} aria-label="Merge pieces back"
                className="jelly-pill absolute top-1 right-1 z-[46] flex size-10 items-center justify-center text-white shadow"
                style={{ background: "var(--accent)", pointerEvents: "auto" }}>
                <Merge className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>

          <div className={`jelly-input-open ${phase >= 5 ? "on" : ""} relative z-40 w-full max-w-xl`}>
            <div className="jelly-capsule flex items-center gap-2 rounded-full p-2 pl-5" style={{ background: "var(--deep)" }}>
              <label htmlFor="jelly-type" className="jelly-display shrink-0 whitespace-nowrap text-white/85">Your profession</label>
              <input id="jelly-type" value={typed} onChange={(e) => onType(e.target.value)}
                placeholder={`e.g. ${role.label}`} autoComplete="off" aria-describedby="jelly-role-live"
                className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/70" />
              <button onClick={() => {
                  if (typed.trim()) { // apply the typed profession, keep the text
                    S.current.manualUntil = Date.now() + 9000;
                    S.current.happy = 1; S.current.squashV += 2.2; onType(typed); pop(700);
                  } else { S.current.letterShape = null; S.current.manualUntil = Date.now() + 9000; advanceHero(); }
                }}
                className="jelly-pill min-w-24 shrink-0 bg-white px-5 py-2.5 shadow" style={{ color: "var(--deep)" }}>
                {typed.trim() ? "Apply" : "Swap"}
              </button>
            </div>
            <p id="jelly-role-live" className="sr-only" aria-live="polite">Showing a sample card for: {role.label}</p>
            <div className="mt-7 flex min-h-14 flex-col justify-center gap-3 sm:flex-row">
              <Link href="/signup" className={`${pill} px-8 py-4 text-base text-white`} style={{ background: "var(--accent)" }}>Create Free Card →</Link>
              <Link href="#demos" className={`${pill} bg-white/85 px-8 py-4 text-base`}>View Demos</Link>
            </div>
            <p className="mt-5 text-sm font-semibold opacity-80">
              card.growxdigitech.com/<span className="font-extrabold">your-business</span>
              {" · "}Prefer help?{" "}
              <Link href={whatsappUrl} target="_blank" rel="noreferrer" className="font-extrabold underline" style={{ color: "var(--deep)" }}>Chat on WhatsApp</Link>
            </p>
          </div>
        </section>

        {/* 2 — PROFESSIONS CAROUSEL */}
        <section id="jelly-carousel" className="relative flex scroll-mt-28 flex-col items-center justify-center overflow-hidden pt-28 pb-10"
          onTouchStart={onCarouselTouchStart} onTouchEnd={onCarouselTouchEnd}>
          {sectionHead("Made for every profession", "Designed around your work", "Services, gallery, prices and booking — arranged for the way your customers buy.")}
          <div id="jelly-stage-carousel" className="relative h-[27svh] w-full md:h-[28svh]">
            <button onClick={() => moveCarousel(-2)} aria-label="Profession two steps back"
              className="absolute inset-y-0 left-0 z-40 hidden w-[10%] cursor-pointer lg:block" />
            <button onClick={() => moveCarousel(-1)} aria-label="Previous profession"
              className="absolute inset-y-0 left-0 z-40 w-[16%] cursor-pointer lg:left-[10%] lg:w-[18%]" />
            <button onClick={() => moveCarousel(1)} aria-label="Next profession"
              className="absolute inset-y-0 right-0 z-40 w-[16%] cursor-pointer lg:right-[10%] lg:w-[18%]" />
            <button onClick={() => moveCarousel(2)} aria-label="Profession two steps forward"
              className="absolute inset-y-0 right-0 z-40 hidden w-[10%] cursor-pointer lg:block" />
          </div>
          <div className="relative z-40 flex items-center gap-4 px-4 text-center">
            <button onClick={() => moveCarousel(-1)} aria-label="Previous profession" className="jelly-pill flex size-11 items-center justify-center bg-white/85 shadow"><ChevronLeft /></button>
            <div className="min-h-24 max-w-md">
              <h3 className="jelly-display text-3xl capitalize">{role.label}</h3>
              <p className="jelly-copy mt-1 font-semibold opacity-85">{role.desc}</p>
            </div>
            <button onClick={() => moveCarousel(1)} aria-label="Next profession" className="jelly-pill flex size-11 items-center justify-center bg-white/85 shadow"><ChevronRight /></button>
          </div>
          <div className="relative z-30 mx-auto mt-14 w-full max-w-4xl scroll-mt-28 px-4">
            <div role="tablist" aria-label="Profession examples" className="flex flex-wrap justify-center gap-2"
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const next = (tab + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
                setTab(next);
                document.getElementById(`tab-${TABS[next].id}`)?.focus();
              }}>
              {TABS.map((t, i) => (
                <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === i} aria-controls={`panel-${t.id}`} tabIndex={tab === i ? 0 : -1}
                  onClick={() => setTab(i)}
                  className="jelly-pill min-h-11 px-5 py-2.5 text-sm shadow"
                  style={tab === i ? { background: "var(--deep)", color: "#fff" } : { background: "rgba(255,255,255,0.85)" }}>
                  {t.label}
                </button>
              ))}
            </div>
            {TABS.map((t, i) => tab === i && (
              <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`}
                className="mt-8 flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
                <div className="w-[240px] shrink-0 rounded-[2.6rem] bg-[#171321] p-2.5 shadow-2xl" aria-hidden="true">
                  <div className="overflow-hidden rounded-[2.2rem] bg-white text-left">
                    <div className="h-20" style={{ background: t.color }} />
                    <div className="px-5 pb-6">
                      <div className="-mt-8 mb-3 flex size-16 items-center justify-center rounded-full bg-white shadow">
                        <span className="jelly-display text-2xl" style={{ color: t.color }}>{t.name.charAt(0)}</span>
                      </div>
                      <p className="jelly-display text-lg leading-tight text-[#241A33]">{t.name}</p>
                      <p className="mt-1 text-xs font-extrabold tracking-wide text-[#5B5D78] uppercase">{t.cat}</p>
                      <ul className="mt-4 space-y-2 text-sm font-semibold text-[#3D3654]">
                        {t.lines.map((l) => <li key={l} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1E9E57]" />{l}</li>)}
                      </ul>
                      <div className="jelly-display mt-5 rounded-full py-2.5 text-center text-sm text-white" style={{ background: t.color }}>WhatsApp</div>
                    </div>
                  </div>
                </div>
                <div className="max-w-sm text-center sm:text-left">
                  <h3 className="jelly-display text-2xl">{t.label} card</h3>
                  <p className="jelly-copy mt-2 font-semibold opacity-85">Services, gallery, contact buttons and reviews arranged for {t.label.toLowerCase()} customers.</p>
                  <Link href={t.href} className={`${pill} mt-5 px-6 py-3.5 text-sm text-white`} style={{ background: "var(--deep)" }}>{t.cta}</Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3 — BUSINESS DAY */}
        <div id="jelly-day-intro" className="relative flex flex-col items-center px-4 pt-24 text-center">
          {sectionHead("One day, one card", "Your business day, handled", "From the first enquiry to the last order, your card keeps working.")}
          <div id="jelly-stage-day-intro" className="h-[17svh] w-full md:h-[22svh]" aria-hidden="true" />
        </div>
        {DAY.map((d, i) => (
          <section key={d.time} id={`jelly-day-${i}`} className={`relative flex min-h-[64svh] flex-col items-center overflow-hidden px-4 pt-20 text-center ${i % 2 ? "md:items-end md:text-right" : "md:items-start md:text-left"}`}>
            <div id={`jelly-day-text-${i}`} className="relative z-10 max-w-xl md:px-10">
              <p className="jelly-display mx-auto mb-6 w-fit max-w-full rounded-full px-6 py-3 text-white shadow-2xl" style={{ background: "var(--deep)" }}>{d.prompt}</p>
              <h3 className="jelly-display mb-3 text-4xl md:text-5xl">{d.title}</h3>
              <p className="jelly-copy text-lg font-semibold opacity-85">{d.body}</p>
            </div>
            <div className={`jelly-display pointer-events-none absolute top-[62%] left-1/2 z-0 -translate-x-1/2 -translate-y-1/2 text-[10svh] leading-none whitespace-nowrap blur-[2px] select-none md:top-1/2 ${i % 2 ? "md:left-[26%]" : "md:left-[74%]"}`} style={{ color: "var(--deep)", opacity: 0.16 }} aria-hidden="true">
              {d.time}
            </div>
          </section>
        ))}

        {/* 4 — FEATURES (merged powers + features) */}
        <section id="jelly-split" className="relative px-4">
          <div id="features" className="scroll-mt-28 flex flex-col items-center pt-24 text-center">
            {sectionHead("Features", "Everything your card can do", "One link with every way a customer needs to reach, trust and book your business.")}
          </div>
          <div id="jelly-stage-features" className="h-[38svh] w-full md:h-[44svh]" aria-hidden="true" />
          <div className="relative z-30 mx-auto grid max-w-6xl gap-5 pb-14 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: <Phone className="h-7 w-7 text-[#FF7A00]" />, title: "Call", desc: "One-tap calling from your card — no searching for your number." },
              { icon: <MessageCircle className="h-7 w-7 text-[#1E9E57]" />, title: "WhatsApp", desc: "Customers message you directly, with your business name already in the chat." },
              { icon: <Images className="h-7 w-7 text-[#7C5CFF]" />, title: "Gallery", desc: "Up to 30 photos on Paid — work, products, shop and team." },
              { icon: <Star className="h-7 w-7 text-[#D99A00]" />, title: "Google Reviews", desc: "A review widget and QR path straight to your Google Review page." },
              { icon: <MapPin className="h-7 w-7 text-[#E63E62]" />, title: "Maps", desc: "Directions to your shop or office in a single tap." },
              { icon: <ClipboardList className="h-7 w-7 text-[#2563EB]" />, title: "Enquiry form", desc: "Date, service and contact details captured on Paid cards." },
              { icon: <QrCode className="h-7 w-7 text-[#9333E8]" />, title: "QR code", desc: "Print it at your counter — one scan opens your whole business." },
              { icon: <ContactRound className="h-7 w-7 text-[#0B8584]" />, title: "vCard", desc: "Visitors save your contact to their phone in one tap." },
              { icon: <Wifi className="h-7 w-7 text-[#E4572E]" />, title: "NFC ready", desc: "Paid cards support NFC tap-to-open for counters and events." },
            ].map((f) => (
              <div key={f.title} className="jelly-card rounded-[2rem] p-6 text-left">
                <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-white shadow-inner">{f.icon}</div>
                <h3 className="jelly-display mb-2 text-xl">{f.title}</h3>
                <p className="text-[15px] leading-relaxed font-semibold opacity-80">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5 — LIVE CARD PREVIEWS */}
        <section id="jelly-demos" className="relative px-4 pt-20 pb-14">
          <div id="demos" className="scroll-mt-28">
            {sectionHead("Live examples", "Real cards. Real businesses.", "All three cards are live right now. Tap one to open it.")}
          </div>
          <div id="jelly-stage-demos" className="h-[20svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="relative z-30 mx-auto mt-6 grid max-w-5xl gap-8 md:grid-cols-3">
            {[
              { slug: "first-beat-studio", name: "First Beat Studio", cat: "Photographer · Patna", title: "First Beat Studio live card preview" },
              { slug: "snehaa-mehndi-art", name: "Snehaa Mehndi Art", cat: "Mehndi artist · Kolkata", title: "Snehaa Mehndi Art live card preview" },
              { slug: "kanhaiya-lal-sons", name: "Kanhaiya Lal & Sons", cat: "DJ sound store · Patna", title: "Kanhaiya Lal and Sons live card preview" },
            ].map((c) => (
              <article key={c.slug} className="jelly-card flex flex-col items-center rounded-[2.5rem] p-5">
                <div className="w-full max-w-[260px] rounded-[2.6rem] bg-[#171321] p-2.5 shadow-2xl">
                  <div className="relative h-[460px] w-full overflow-hidden rounded-[2.2rem] bg-white shadow-inner">
                    <AutoScrollingIframe src={`/${c.slug}`} title={c.title} lazy />
                  </div>
                </div>
                <h3 className="jelly-display mt-5 text-center text-xl">{c.name}</h3>
                <p className="mt-1 text-sm font-extrabold tracking-wide uppercase opacity-70">{c.cat}</p>
                <Link href={`/${c.slug}`} className={`${pill} mt-4 min-h-11 px-6 py-3 text-sm text-white`} style={{ background: "var(--deep)" }}>Open card</Link>
              </article>
            ))}
          </div>
          <dl className="relative z-30 mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-4 text-center lg:grid-cols-4">
            {[["18", "professions covered"], ["8+", "themes on Paid"], ["30", "gallery photos on Paid"], ["₹499/year", "one price, no monthly bill"]].map(([n, l]) => (
              <div key={l} className="jelly-card rounded-[1.8rem] px-4 py-5">
                <dt className="sr-only">{l}</dt>
                <dd className="jelly-display text-3xl">{n}</dd>
                <dd className="mt-1 text-sm font-bold opacity-75">{l}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 8 — WHY GROWX */}
        <section id="jelly-why" className="relative px-4 pt-20 pb-14">
          {sectionHead("Why GrowX Digital Card", "Not another template. A card built around your business.", "We give you a finished card, set up around your business — not a blank form to fill alone.")}
          <div id="jelly-stage-why" className="h-[17svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="relative z-30 mx-auto mt-6 grid max-w-6xl gap-6 md:grid-cols-2">
            {[
              { icon: <Palette className="h-8 w-8 text-[#FF7A00]" />, title: "Your logo sets the theme", desc: "Upload your logo and your card's colours are generated from it automatically. No template that looks like everyone else's — your card looks like your brand." },
              { icon: <MessageCircle className="h-8 w-8 text-[#2FBF71]" />, title: "WhatsApp, done for you", desc: "We set up your WhatsApp button, enquiry form and contact links for you. You don't touch a single setting — message us and it's ready in 24 hours." },
              { icon: <Star className="h-8 w-8 text-[#F5B301]" />, title: "Google Review machine", desc: "Your QR code takes customers straight to your Google Review page. Every scan is a chance at another 5-star review — more reviews, more calls, no extra app." },
              { icon: <BadgePercent className="h-8 w-8 text-[#FF4D8D]" />, title: "₹499/year. That's it.", desc: "One GrowX card costs ₹499 a year in India — $9 a year anywhere else — with everything included. No monthly bill, ever." },
            ].map((f) => (
              <div key={f.title} className="jelly-card rounded-[2.5rem] p-8">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-inner">{f.icon}</div>
                <h3 className="jelly-display mb-3 text-xl">{f.title}</h3>
                <p className="text-[15px] leading-relaxed font-semibold opacity-80">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 9 — APPROVAL DEMO */}
        <section id="jelly-approval" className="relative flex flex-col items-center px-4 pt-20 pb-12 text-center">
          {sectionHead("Enquiries, straight to your phone", "A customer enquiry arrives", "Your card enquiry form and WhatsApp button bring the lead to you. Try the flow:")}
          <div id="jelly-stage-approval" className="h-[19svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="jelly-card relative z-30 w-full max-w-md rounded-[2.5rem] p-8 lg:ml-[8%] lg:self-start">
            <p className="text-xs font-extrabold tracking-[0.16em] uppercase opacity-70">{APPROVALS[approval].from}</p>
            <p className="mt-3 text-lg font-extrabold">{APPROVALS[approval].msg}</p>
            {approvalMsg ? (
              <>
                {approvalMsg.startsWith("Demo preview") && (
                  <div className="mx-auto mt-5 max-w-sm rounded-[1.6rem] rounded-br-md bg-[#E7F6EC] px-5 py-4 text-left shadow-inner" role="note" aria-label="Sample reply preview">
                    <p className="text-xs font-extrabold tracking-[0.14em] text-[#1E7A4C] uppercase">Sample reply · Demo only</p>
                    <p className="mt-2 font-semibold">{APPROVALS[approval].reply}</p>
                  </div>
                )}
                <p className="mt-4 font-extrabold text-[#1E7A4C]">{approvalMsg}</p>
                <button onClick={nextApproval} className={`${pill} mt-6 min-h-11 px-6 py-3 text-sm text-white`} style={{ background: "var(--deep)" }}>Next enquiry</button>
              </>
            ) : (
              <div className="mt-6 flex justify-center gap-3">
                <button type="button" onClick={() => answerApproval(true)} className={`${pill} min-h-11 bg-[#1E7A4C] px-8 py-3.5 text-white`}>Preview reply</button>
                <button onClick={() => answerApproval(false)} className={`${pill} min-h-11 bg-white px-8 py-3.5`}>Later</button>
              </div>
            )}
          </div>
        </section>

        {/* 10 — PRICING */}
        <section id="jelly-pricing" className="relative px-4 pt-20 pb-14">
          <div id="pricing" className="scroll-mt-28">
            {sectionHead("Simple pricing", "One price. Everything included.", "Start free. Upgrade when your business is ready.")}
          </div>
          <div className="relative z-30 mt-6 flex justify-center">
            <div className="jelly-card flex rounded-full p-1.5" role="group" aria-label="Choose currency">
              {(["INR", "USD"] as const).map((c) => (
                <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}
                  className="jelly-pill min-h-11 px-6 py-2.5 text-sm shadow-none"
                  style={currency === c ? { background: "var(--deep)", color: "#fff" } : { background: "transparent" }}>
                  {c === "INR" ? "₹ INR" : "$ USD"}
                </button>
              ))}
            </div>
          </div>
          <ol className="relative z-30 mx-auto mt-8 grid max-w-4xl gap-4 text-left sm:grid-cols-3">
            {[["1", "Create your card", "Start free in minutes — no card details needed."], ["2", "Add your details", "Logo, services, gallery, WhatsApp and review link."], ["3", "Share link & QR", "Instagram bio, WhatsApp, counter QR — customers reach you."]].map(([n, t, d]) => (
              <li key={n} className="jelly-card rounded-[1.8rem] p-5">
                <span className="jelly-display text-2xl" style={{ color: "var(--accent)" }}>{n}</span>
                <h3 className="jelly-display mt-1 text-lg">{t}</h3>
                <p className="mt-1 text-sm font-semibold opacity-80">{d}</p>
              </li>
            ))}
          </ol>
          <div id="jelly-stage-pricing" className="h-[19svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="relative z-30 mx-auto grid max-w-4xl gap-8 md:grid-cols-2 lg:mr-auto lg:ml-[3%] lg:max-w-3xl">
            <div className="jelly-card relative flex flex-col rounded-[3rem] p-9">
              <h3 className="jelly-display mb-2 text-3xl">Free</h3>
              <p className="mb-6 font-semibold opacity-80">Try your card before you pay</p>
              <div className="jelly-display mb-8 text-5xl">{currency === "INR" ? <><span className="jelly-rupee">₹</span>0</> : "$0"}<span className="text-lg opacity-60"> — free forever</span></div>
              <ul className="mb-8 flex-1 space-y-4">
                {["1 Custom Digital Card Link", "Theme 1 only", "All Contact Fields", "1 Service", "Image Gallery (up to 2 images)", "Social Media Links (up to 2)", "vCard Download", "Dynamic QR Code"].map((c) => (
                  <li key={c} className="flex items-start gap-3 font-semibold">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2FBF71]" /><span>{c}</span>
                  </li>
                ))}
              </ul>
              <p className="mb-8 -mt-4 text-sm font-semibold opacity-60">No cover photo, no Google Review widget, no other themes — those are Paid.</p>
              <Link href="/signup" className={`${pill} bg-white px-6 py-4 text-center`}>Create Free Card</Link>
            </div>
            <div className="jelly-card relative flex flex-col rounded-[3rem] p-9 text-white md:scale-[1.03]" style={{ background: "var(--deep)" }}>
              <div className="jelly-pill absolute top-0 right-8 -translate-y-1/2 px-4 py-1.5 text-xs text-white" style={{ background: "var(--accent)" }}>Most Popular</div>
              <h3 className="jelly-display mb-2 text-3xl">Paid</h3>
              <p className="mb-6 font-semibold text-white/70">Everything in Free, plus the full card</p>
              <div className="jelly-display mb-8 text-5xl">{currency === "INR" ? <><span className="jelly-rupee">₹</span>499</> : "$9"}<span className="text-lg text-white/60">/year</span></div>
              <p className="mb-8 -mt-4 text-sm font-semibold text-white/60">{currency === "INR" ? "Outside India: $9/year" : "In India: ₹499/year"} — same card, same features. Start free, upgrade after your preview.</p>
              <ul className="mb-8 flex-1 space-y-4">
                {["All themes (8+) — including any new theme we launch in future", "Product & Services Catalog (up to 10 services)", "Image Gallery (up to 30 images)", "Social Media Links (unlimited)", "Cover Photo", "Google Review Widget", "Customer Enquiry Form", "NFC Card Integration"].map((c) => (
                  <li key={c} className="flex items-start gap-3 font-semibold text-white/90">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C2EF4E]" /><span>{c}</span>
                  </li>
                ))}
              </ul>
              <Link href="/signup" className={`${pill} min-h-11 px-6 py-4 text-center text-white`} style={{ background: "var(--accent)" }}>Start free, upgrade to Paid</Link>
              <Link href={whatsappUrl} target="_blank" rel="noreferrer" className="mt-3 text-center text-sm font-extrabold text-white underline">Or message us on WhatsApp</Link>
            </div>
          </div>
        </section>

        {/* 11 — FAQ */}
        <section id="jelly-faq" className="relative px-4 pt-20 pb-14"><div id="faq" className="scroll-mt-28" />
          {sectionHead("Questions, answered", "Questions? Good.")}
          <div id="jelly-stage-faq" className="h-[19svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="relative z-30 mx-auto max-w-2xl space-y-4 lg:mr-[5%] lg:ml-auto">
            {FAQS.map((f, i) => (
              <div key={f.q} className="jelly-card overflow-hidden rounded-[2rem]">
                <button onClick={() => setFaqOpen(faqOpen === i ? -1 : i)}
                  className="flex min-h-11 w-full items-center justify-between gap-4 px-7 py-5 text-left"
                  aria-expanded={faqOpen === i} aria-controls={`faq-panel-${i}`} id={`faq-button-${i}`}>
                  <span className="jelly-display text-lg">{f.q}</span>
                  <span className="jelly-pill shrink-0 px-3.5 py-1 text-white" style={{ background: "var(--accent)" }}>{faqOpen === i ? "−" : "+"}</span>
                </button>
                <div id={`faq-panel-${i}`} role="region" aria-labelledby={`faq-button-${i}`} className={`grid transition-all duration-500 ${faqOpen === i ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                  style={{ transitionTimingFunction: "cubic-bezier(.34,1.7,.4,1)" }}>
                  <div className="overflow-hidden">
                    <p className="px-7 pb-6 leading-relaxed font-semibold opacity-75">{f.a}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 12 — FOOTER BOOKEND */}
        <section id="jelly-footer" className="relative flex min-h-[64svh] flex-col items-center justify-end px-4 pt-20 pb-12 text-center">
          <div className="relative z-10 max-w-3xl">
            <h2 className="jelly-display mb-4">
              Ready to grow?
              <span className="block" style={{ color: "var(--deep)" }}>Your card is waiting.</span>
            </h2>
          </div>
          <div id="jelly-stage-footer" className="h-[21svh] w-full md:h-[26svh]" aria-hidden="true" />
          <div className="relative z-40 flex w-full max-w-xl flex-col justify-center gap-3 sm:flex-row">
            <Link href="/signup" className={`${pill} flex-1 px-8 py-4 text-base text-white`} style={{ background: "var(--accent)" }}>Create Free Card →</Link>
            <Link href={whatsappUrl} target="_blank" rel="noreferrer" className={`${pill} flex-1 px-8 py-4 text-base text-white`} style={{ background: "var(--deep)" }}>
              <span className="inline-flex items-center gap-2">Chat on WhatsApp <ArrowRight className="h-4 w-4" /></span>
            </Link>
          </div>
          <footer className="relative z-10 mt-14 w-full max-w-4xl">
            <nav aria-label="Footer" className="mb-8 flex flex-wrap justify-center gap-x-6 gap-y-2">
              {[["Features", "#features"], ["Demos", "#demos"], ["Pricing", "#pricing"], ["FAQ", "#faq"], ["Login", "/login"], ["Privacy", "/privacy"], ["Terms", "/terms"], ["Refund", "/refund"]].map(([label, href]) => (
                <Link key={href} href={href} className="flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">{label}</Link>
              ))}
              <Link href={whatsappUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">WhatsApp</Link>
              <Link href="https://www.instagram.com/growxdigitech/" target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">Instagram</Link>
              <Link href="https://growxdigitech.com" target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-extrabold underline-offset-4 hover:underline">GrowX Digitech</Link>
            </nav>
            <p className="font-semibold opacity-60">© {new Date().getFullYear()} GrowX Digital Card. All rights reserved.</p>
            <p className="mt-2 text-sm font-semibold opacity-60">
              A product of{" "}
              <Link href="https://growxdigitech.com" target="_blank" rel="noreferrer" className="font-extrabold hover:underline" style={{ color: "var(--deep)" }}>GrowX Digitech</Link>
            </p>
          </footer>
        </section>
      </main>
    </div>
  );
}
