"use client";

/**
 * JellyHero — homepage-only jelly stage for GrowX Digital Card.
 * One persistent canvas character that morphs between profession shapes
 * with spring physics. Original implementation; no external assets.
 */
import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import gsap from "gsap";

type Role = {
  id: string;
  label: string;
  word: string;
  body: string;
  bg: string;
  ink: string;
  /** polar radius profile, theta in radians -> multiplier */
  profile: (t: number) => number;
  accessory?: "lens" | "blades" | "tooth" | "ring" | "phone" | "note" | "leaf";
};

const TAU = Math.PI * 2;
const blob = (a: number, b: number, n: number) => (t: number) =>
  1 + a * Math.sin(n * t + b);

const ROLES: Role[] = [
  { id: "sphere", label: "your business", word: "GROWX", body: "#FF7A00", bg: "#FFF1E6", ink: "#3B1D08", profile: blob(0.02, 0, 3) },
  { id: "camera", label: "photographer", word: "PHOTO", body: "#7C5CFF", bg: "#EFEBFF", ink: "#241254", profile: (t) => 1 + 0.16 * Math.cos(2 * t) ** 3 - 0.05 * Math.sin(t), accessory: "lens" },
  { id: "salon", label: "salon", word: "SALON", body: "#FF4D8D", bg: "#FFEAF3", ink: "#4A0E28", profile: (t) => 1 + 0.22 * Math.sin(2 * t + 0.6) ** 3, accessory: "blades" },
  { id: "dental", label: "dentist", word: "SMILE", body: "#22B8CF", bg: "#E6F8FB", ink: "#083B44", profile: (t) => 1 + 0.18 * Math.cos(t) - 0.22 * Math.max(0, Math.sin(t)) ** 2, accessory: "tooth" },
  { id: "banquet", label: "banquet hall", word: "SHADI", body: "#F5B301", bg: "#FFF6DE", ink: "#4A3400", profile: (t) => 0.92 + 0.1 * Math.sin(6 * t), accessory: "ring" },
  { id: "dj", label: "DJ", word: "MUSIC", body: "#2FBF71", bg: "#E7F8EF", ink: "#0B3D22", profile: (t) => 1 + 0.14 * Math.sin(4 * t + 1), accessory: "note" },
  { id: "mehndi", label: "mehndi artist", word: "MEHNDI", body: "#E4572E", bg: "#FDEEE7", ink: "#471806", profile: (t) => 1 + 0.2 * Math.sin(t + 0.4) ** 3, accessory: "leaf" },
  { id: "card", label: "digital card", word: "CARD", body: "#FF7A00", bg: "#FFF1E6", ink: "#3B1D08", profile: (t) => 1 + 0.28 * Math.cos(2 * t) ** 5 - 0.12 * Math.abs(Math.sin(t)), accessory: "phone" },
];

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

type Piece = { x: number; y: number; vx: number; vy: number; role: number; born: number; happy: number };

export default function JellyHero({ whatsappUrl }: { whatsappUrl: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [roleIdx, setRoleIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [typed, setTyped] = useState("");
  const [placeholder, setPlaceholder] = useState("photographer");
  const [pieces, setPieces] = useState(0);
  const [selected, setSelected] = useState(-1);

  const state = useRef({
    role: 0, from: 0, morph: 1, squash: 0, squashV: 0, blink: 0, nextBlink: 2,
    dragX: 0, dragY: 0, dragging: false, downAt: 0, downX: 0, downY: 0, moved: 0,
    pieces: [] as Piece[], selected: -1, happy: 0, letter: "", t: 0,
    bodyColor: ROLES[0].body, bgColor: ROLES[0].bg,
  });

  const setRole = useCallback((i: number) => {
    const s = state.current;
    s.from = s.role; s.role = ((i % ROLES.length) + ROLES.length) % ROLES.length;
    s.morph = 0; s.squashV += 2.2; setRoleIdx(s.role);
  }, []);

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

  /* auto-cycle */
  useEffect(() => {
    if (paused || typed) return;
    const id = setInterval(() => setRole(state.current.role + 1), 2800);
    return () => clearInterval(id);
  }, [paused, typed, setRole]);

  /* entrance */
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".jelly-rise", { y: 46, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 1.1, ease: "elastic.out(1, 0.55)", stagger: 0.09, delay: 0.15 });
    }, stageRef);
    return () => ctx.revert();
  }, []);

  /* canvas engine */
  useEffect(() => {
    const canvas = canvasRef.current, stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), running = true;

    const resize = () => {
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = r.width * dpr; canvas.height = r.height * dpr;
      canvas.style.width = r.width + "px"; canvas.style.height = r.height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(stage);
    const onVis = () => { running = !document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);

    const hexLerp = (a: string, b: string, k: number) => {
      const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
      const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
      return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(",")})`;
    };

    const drawBlob = (
      cx: number, cy: number, R: number, roleFrom: Role, roleTo: Role, morph: number,
      squash: number, t: number, happy: number, blink: number, letter: string,
    ) => {
      const breathe = reduced ? 0 : Math.sin(t * 1.7) * 0.03;
      const sx = 1 + squash * 0.16 + breathe, sy = 1 - squash * 0.14 - breathe;
      // halo
      ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.92, R * 0.72, R * 0.14, 0, 0, TAU);
      ctx.fillStyle = "rgba(59,29,8,0.14)"; ctx.fill();
      // body path (polar morph)
      const pts: [number, number][] = [];
      const N = 110;
      for (let i = 0; i < N; i++) {
        const th = (i / N) * TAU;
        const wob = reduced ? 0 : Math.sin(th * 5 + t * 2.6) * 0.012;
        const r = R * ((roleFrom.profile(th) * (1 - morph) + roleTo.profile(th) * morph) + wob);
        pts.push([cx + Math.cos(th) * r * sx, cy + Math.sin(th) * r * sy]);
      }
      const path = new Path2D();
      pts.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
      path.closePath();
      const grad = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R * 1.25);
      grad.addColorStop(0, hexLerp(roleTo.body, "#FFFFFF", 0.45));
      grad.addColorStop(0.55, roleTo.body);
      grad.addColorStop(1, hexLerp(roleTo.body, "#000000", 0.18));
      ctx.save(); ctx.globalAlpha = 0.94; ctx.fillStyle = grad; ctx.fill(path); ctx.restore();
      // inner bubbles
      ctx.save(); ctx.clip(path);
      for (let i = 0; i < 7; i++) {
        const bx = cx + Math.sin(t * 0.5 + i * 2.4) * R * 0.55;
        const by = cy + ((t * 14 + i * 47) % (R * 1.7)) - R * 0.85;
        ctx.beginPath(); ctx.arc(bx, by, 3 + (i % 3) * 2.4, 0, TAU);
        ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fill();
      }
      // gloss arc
      ctx.beginPath(); ctx.ellipse(cx - R * 0.34, cy - R * 0.52, R * 0.34, R * 0.15, -0.6, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill();
      ctx.restore();
      // satellite droplets
      for (let i = 0; i < 3; i++) {
        const a = t * (0.5 + i * 0.17) + i * 2.1;
        const dx = cx + Math.cos(a) * R * 1.22, dy = cy + Math.sin(a) * R * 0.92;
        ctx.beginPath(); ctx.arc(dx, dy, R * (0.055 + i * 0.018), 0, TAU);
        ctx.fillStyle = roleTo.body; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
      }
      // letter fallback
      if (letter) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.font = `${R * 0.9}px "Bagel Fat One", system-ui, sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(letter.toUpperCase(), cx, cy + R * 0.42);
      }
      // eyes
      const eyeY = cy - R * 0.08, eyeDX = R * 0.3;
      const squeeze = morph < 1 ? Math.sin(morph * Math.PI) : 0;
      const open = Math.max(0.06, (1 - blink) * (1 - squeeze * 0.92));
      ctx.strokeStyle = "#241207"; ctx.fillStyle = "#241207"; ctx.lineWidth = Math.max(3, R * 0.045); ctx.lineCap = "round";
      [-1, 1].forEach((side) => {
        const ex = cx + side * eyeDX;
        if (happy > 0.4) {
          ctx.beginPath(); ctx.arc(ex, eyeY + R * 0.05, R * 0.13, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.ellipse(ex, eyeY, R * 0.085, R * 0.14 * open, 0, 0, TAU); ctx.fill();
          if (open > 0.4) { ctx.beginPath(); ctx.arc(ex + R * 0.03, eyeY - R * 0.05, R * 0.028, 0, TAU); ctx.fillStyle = "#fff"; ctx.fill(); ctx.fillStyle = "#241207"; }
        }
      });
      // smile
      ctx.beginPath(); ctx.arc(cx, cy + R * 0.16, R * 0.16, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = state.current; s.t += dt;
      const w = stage.clientWidth, h = stage.clientHeight;
      // springs
      s.morph = Math.min(1, s.morph + dt * 1.9);
      const k = 90, damp = 7.5;
      s.squashV += (-k * s.squash - damp * s.squashV) * dt;
      s.squash += s.squashV * dt;
      s.happy = Math.max(0, s.happy - dt * 0.7);
      s.nextBlink -= dt;
      if (s.nextBlink <= 0) { s.blink = 1; s.nextBlink = 2.2 + Math.random() * 2.4; }
      s.blink = Math.max(0, s.blink - dt * 7);
      if (!s.dragging) { s.dragX *= Math.pow(0.001, dt); s.dragY *= Math.pow(0.001, dt); }

      const roleTo = ROLES[s.role], roleFrom = ROLES[s.from];
      // background lag: ease stage bg toward role bg slower than body
      stage.style.backgroundColor = hexLerp(
        rgbToHex(stage.style.backgroundColor) || ROLES[0].bg, roleTo.bg, Math.min(1, dt * 2.2));

      ctx.clearRect(0, 0, w, h);
      // giant word
      ctx.save();
      ctx.font = `${Math.min(w * 0.24, 190)}px "Bagel Fat One", system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.globalAlpha = 0.16 + s.morph * 0.1;
      ctx.fillStyle = roleTo.ink;
      ctx.filter = "blur(2px)";
      ctx.fillText(s.letter ? s.letter.toUpperCase().repeat(1) : roleTo.word, w / 2, h * 0.46);
      ctx.restore();

      const R = Math.min(w, h) * 0.30;
      const cx = w / 2 + s.dragX, cy = h * 0.5 + s.dragY + (reduced ? 0 : Math.sin(s.t * 1.4) * 6);
      drawBlob(cx, cy, R, roleFrom, roleTo, easeOutBack(s.morph), s.squash, s.t, s.happy, s.blink, s.letter);

      // pieces
      s.pieces = s.pieces.filter((p) => {
        p.vx += (p.x < w / 2 ? -1 : 1) * 0; // drift handled by spring to slot below
        const slotX = w * (0.16 + (s.pieces.indexOf(p) % 4) * 0.22);
        const slotY = h * 0.82;
        p.vx += (slotX - p.x) * 26 * dt; p.vy += (slotY - p.y) * 26 * dt;
        p.vx *= Math.pow(0.002, dt); p.vy *= Math.pow(0.002, dt);
        p.x += p.vx * dt; p.y += p.vy * dt;
        const pr = ROLES[p.role];
        drawBlob(p.x, p.y, R * 0.42, pr, pr, 1, Math.sin(s.t * 3 + p.born) * 0.25, s.t + p.born, p.happy, s.blink, "");
        return true;
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  /* pointer interactions */
  const onPointerDown = (e: React.PointerEvent) => {
    const s = state.current;
    s.dragging = true; s.downAt = performance.now(); s.downX = e.clientX; s.downY = e.clientY; s.moved = 0;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = state.current;
    if (!s.dragging) return;
    const dx = e.clientX - s.downX, dy = e.clientY - s.downY;
    s.moved = Math.max(s.moved, Math.hypot(dx, dy));
    s.dragX = dx * 0.45; s.dragY = dy * 0.45;
    const stage = stageRef.current;
    if (stage && s.moved > stage.clientWidth * 0.34 && s.pieces.length < 4) {
      s.pieces.push({
        x: stage.clientWidth / 2 + dx * 0.5, y: stage.clientHeight * 0.5 + dy * 0.5,
        vx: dx * 2, vy: dy * 2, role: s.role, born: state.current.t, happy: 1,
      });
      s.happy = 1; s.squashV += 3;
      setPieces(s.pieces.length); setSelected(s.pieces.length - 1); s.selected = s.pieces.length - 1;
      s.dragging = false; s.dragX = 0; s.dragY = 0;
    }
  };
  const onPointerUp = () => {
    const s = state.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (s.moved < 8 && performance.now() - s.downAt < 350) { s.happy = 1; setRole(s.role + 1); }
    else s.squashV += 2.6;
  };

  const onType = (v: string) => {
    setTyped(v);
    const s = state.current;
    const word = v.trim().toLowerCase();
    if (!word) { s.letter = ""; return; }
    const hit = Object.keys(KEYWORDS).find((k) => word.startsWith(k) || k.startsWith(word));
    if (hit) {
      s.letter = "";
      const idx = ROLES.findIndex((r) => r.id === KEYWORDS[hit]);
      if (s.selected >= 0 && s.pieces[s.selected]) { s.pieces[s.selected].role = idx; s.pieces[s.selected].happy = 1; }
      else if (idx !== s.role) setRole(idx);
    } else {
      s.letter = word[0];
      s.squashV += 0.8;
    }
  };

  const merge = () => {
    const s = state.current;
    s.pieces = []; s.selected = -1; s.happy = 1; s.squashV += 3;
    setPieces(0); setSelected(-1);
  };

  const role = ROLES[roleIdx];

  return (
    <section
      ref={stageRef}
      className="jelly-hero relative overflow-hidden px-4 pt-14 pb-16 text-center transition-none"
      style={{ backgroundColor: ROLES[0].bg, borderBottomLeftRadius: "50% 42px", borderBottomRightRadius: "50% 42px" }}
    >
      <div className="relative z-10 mx-auto max-w-4xl">
        <p className="jelly-rise mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#3B1D08]/70 shadow-inner">
          <span className="size-2 rounded-full bg-[#FF7A00]" /> Digital Visiting Card · By GrowX Digitech
        </p>
        <h1 className="jelly-rise jelly-display mb-4 text-5xl leading-[1.02] text-[#3B1D08] md:text-7xl">
          One link. Your business.
          <span className="block text-[#FF7A00]">Your whole world.</span>
        </h1>
        <p className="jelly-rise mx-auto max-w-2xl text-lg font-medium text-[#3B1D08]/70">
          Meet your card buddy — tap him, drag him, type your profession.
          He turns into whatever your business needs.
        </p>
      </div>

      <div className="relative mx-auto h-[380px] max-w-3xl touch-pan-y select-none md:h-[440px]">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 cursor-pointer"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          aria-label={`Jelly character as ${role.label}. Tap to change, drag far to tear off a piece.`}
          role="img"
        />
        <button
          onClick={() => setPaused((p) => !p)}
          className="jelly-pill absolute bottom-3 left-1 z-10 bg-white/80 px-4 py-2 text-sm font-bold text-[#3B1D08] shadow"
          aria-label={paused ? "Play auto-change" : "Pause auto-change"}
        >
          {paused ? "▶ Play" : "⏸ Pause"}
        </button>
        <p className="absolute right-1 bottom-4 z-10 hidden text-xs font-semibold text-[#3B1D08]/50 sm:block">
          tap = next · drag far = tear a piece
        </p>
        {pieces > 0 && (
          <div className="absolute top-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
            <span className="rounded-full bg-[#3B1D08] px-3 py-1 text-xs font-bold text-white">{pieces} of 4 pieces out</span>
            <button onClick={merge} className="jelly-pill bg-[#FF7A00] px-4 py-1.5 text-xs font-bold text-white shadow">Merge</button>
          </div>
        )}
      </div>

      <div className="relative z-10 mx-auto max-w-xl">
        <div className="jelly-rise flex items-center gap-2 rounded-full bg-[#2A1503] p-2 pl-6 shadow-2xl">
          <label htmlFor="jelly-type" className="shrink-0 font-bold whitespace-nowrap text-white/85">Make my card for a</label>
          <input
            id="jelly-type"
            value={typed}
            onChange={(e) => onType(e.target.value)}
            placeholder={placeholder}
            className="min-w-0 flex-1 bg-transparent font-bold text-white outline-none placeholder:text-white/40"
            autoComplete="off"
          />
          <button
            onClick={() => { setTyped(""); state.current.letter = ""; setRole(state.current.role + 1); }}
            className="jelly-pill shrink-0 bg-white px-5 py-2.5 font-bold text-[#2A1503] shadow"
          >
            Swap
          </button>
        </div>

        <div className="jelly-rise mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/signup" className="jelly-pill bg-[#FF7A00] px-8 py-4 text-base font-black tracking-wide text-white uppercase shadow-xl transition hover:brightness-110">
            Create Free Card →
          </Link>
          <Link href="#demos" className="jelly-pill bg-white/85 px-8 py-4 text-base font-black tracking-wide text-[#3B1D08] uppercase shadow transition hover:bg-white">
            View Demos
          </Link>
        </div>
        <p className="jelly-rise mt-5 text-sm font-medium text-[#3B1D08]/60">
          card.growxdigitech.com/<span className="font-black text-[#3B1D08]">your-business</span>
          {" · "}Prefer help?{" "}
          <Link href={whatsappUrl} target="_blank" rel="noreferrer" className="font-bold text-[#C85A00] underline">
            Chat on WhatsApp
          </Link>
        </p>
      </div>
    </section>
  );
}

function easeOutBack(x: number) {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
}

function rgbToHex(rgb: string): string | null {
  const m = rgb.match(/\d+/g);
  if (!m || m.length < 3) return null;
  return "#" + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("");
}
