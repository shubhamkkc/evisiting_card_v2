/**
 * JellyGL — raw WebGL1 SDF jelly renderer (no dependencies).
 * One fullscreen fragment shader draws every jelly entity (main, carousel
 * side blobs, split minis, torn pieces) as a signed-distance field with
 * thickness-based absorption, refraction of the giant word, fresnel rim,
 * bottom caustic, window specular, internal bubbles and glossy eyes.
 * WebGL1 / GLSL ES 1.00 for maximum phone compatibility.
 * Original implementation.
 */

export type GLEntity = {
  cx: number; cy: number; r: number; alpha: number;
  color: [number, number, number]; // 0-255
  sx: number; sy: number; rot: number;
  feature: number; featureScale: number;
  eyeY: number; happy: number; blink: number; eyeSqueeze: number;
  glyph: string; droplets: number; seed: number;
  object: number; prevObject: number; objectMix: number; faceScale: number;
  radii: Float32Array; // 72 radial profile values
};

export type GLWord = {
  text: string; x: number; y: number; size: number; rot: number;
  color: [number, number, number]; font: string;
};

const MAX_ENT = 15;
const PROFILE_N = 72;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform int uCount;
uniform vec4 uEnt[${MAX_ENT}];    // cx, cy, R, alpha (css px, y down)
uniform vec4 uColor[${MAX_ENT}];  // rgb 0..1, droplets flag
uniform vec4 uParam[${MAX_ENT}];  // sx, sy, rot, featureScale
uniform vec4 uEye[${MAX_ENT}];    // eyeY, happy, blink, eyeSqueeze
uniform vec4 uFeat[${MAX_ENT}];   // featureId, seed, glyphCell, unused
uniform vec4 uObj[${MAX_ENT}];    // objectId, prevObjectId, objectMix, faceScale
uniform sampler2D uProfile;       // 72 x MAX_ENT radial profile, byte encoded
uniform sampler2D uWord;          // giant word alpha mask
uniform vec4 uWordBox;            // cx, cy, width, height (css px)
uniform vec3 uWordColor;
uniform float uWordRot;
uniform sampler2D uGlyph;         // 4x4 glyph atlas alpha mask

float sdCircle(vec2 p, float r){ return length(p) - r; }
float sdEllipse(vec2 p, vec2 ab){
  float k0 = length(p / ab);
  float k1 = length(p / (ab * ab));
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}
float sdRoundBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdSegment(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float smin(float a, float b, float k){
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
mat2 rotm(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float profileAt(float idx, float theta){
  float u = theta / 6.2831853;
  u = u - floor(u);
  float x = u * ${PROFILE_N}.0;
  float i0 = floor(x);
  float f = x - i0;
  float v = (idx + 0.5) / ${MAX_ENT}.0;
  float a = texture2D(uProfile, vec2((mod(i0, ${PROFILE_N}.0) + 0.5) / ${PROFILE_N}.0, v)).r;
  float b = texture2D(uProfile, vec2((mod(i0 + 1.0, ${PROFILE_N}.0) + 0.5) / ${PROFILE_N}.0, v)).r;
  return mix(a, b, f) * 1.8; // byte encoded: value = radii / 1.8
}


float sdTri(vec2 p, vec2 a, vec2 b, vec2 c){
  vec2 e0 = b - a, e1 = c - b, e2 = a - c;
  vec2 v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
               vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

/* Full object silhouettes in R units (y down). The body IS the object. */
float objectSDF(float id, vec2 p){
  if (id < 0.5) return length(p) - 1.0;                                   // sphere
  if (id < 1.5) return sdRoundBox(p, vec2(1.06, 0.86), 0.20);             // browser window
  if (id < 2.5){                                                          // camera
    float body = sdRoundBox(p - vec2(0.0, 0.10), vec2(1.08, 0.80), 0.24);
    float finder = sdRoundBox(p - vec2(-0.42, -0.80), vec2(0.36, 0.20), 0.12);
    float shutter = sdCircle(p - vec2(0.64, -0.76), 0.14);
    return smin(smin(body, finder, 0.10), shutter, 0.08);
  }
  if (id < 3.5){                                                          // scissors
    float b1 = sdSegment(p, vec2(0.0, 0.08), vec2(-0.58, -1.0)) - 0.14;
    float b2 = sdSegment(p, vec2(0.0, 0.08), vec2(0.58, -1.0)) - 0.14;
    float h1 = abs(sdCircle(p - vec2(-0.52, 0.74), 0.30)) - 0.115;
    float h2 = abs(sdCircle(p - vec2(0.52, 0.74), 0.30)) - 0.115;
    float c1 = sdSegment(p, vec2(0.0, 0.08), vec2(-0.46, 0.52)) - 0.11;
    float c2 = sdSegment(p, vec2(0.0, 0.08), vec2(0.46, 0.52)) - 0.11;
    return smin(smin(smin(b1, b2, 0.10), smin(h1, h2, 0.08), 0.10), smin(c1, c2, 0.08), 0.10);
  }
  if (id < 4.5){                                                          // tooth
    float crown = sdEllipse(p - vec2(0.0, -0.28), vec2(0.88, 0.72));
    float r1 = sdEllipse(p - vec2(-0.44, 0.52), vec2(0.36, 0.58));
    float r2 = sdEllipse(p - vec2(0.44, 0.52), vec2(0.36, 0.58));
    return smin(crown, smin(r1, r2, 0.16), 0.20);
  }
  if (id < 5.5){                                                          // wedding arch
    float outer = sdRoundBox(p, vec2(0.88, 0.98), 0.36);
    float inner = sdRoundBox(p - vec2(0.0, 0.36), vec2(0.52, 0.68), 0.30);
    return max(outer, -inner);
  }
  if (id < 6.5) return length(p) - 1.0;                                   // vinyl disc
  if (id < 7.5){                                                          // mehndi cone
    float top = sdCircle(p - vec2(0.0, -0.32), 0.78);
    float cone = sdTri(p, vec2(-0.62, -0.02), vec2(0.62, -0.02), vec2(0.0, 1.20));
    return smin(top, cone, 0.16);
  }
  if (id < 8.5) return sdRoundBox(p, vec2(0.74, 1.02), 0.20);            // digital card
  if (id < 9.5){                                                          // dumbbell
    float hub = sdCircle(p, 0.50);
    float bar = sdSegment(p, vec2(-0.95, 0.0), vec2(0.95, 0.0)) - 0.15;
    float p1 = sdRoundBox(p - vec2(-0.74, 0.0), vec2(0.17, 0.64), 0.10);
    float p2 = sdRoundBox(p - vec2(0.74, 0.0), vec2(0.17, 0.64), 0.10);
    float p3 = sdRoundBox(p - vec2(-1.0, 0.0), vec2(0.12, 0.46), 0.09);
    float p4 = sdRoundBox(p - vec2(1.0, 0.0), vec2(0.12, 0.46), 0.09);
    return smin(smin(hub, bar, 0.12), smin(smin(p1, p2, 0.08), smin(p3, p4, 0.08), 0.08), 0.10);
  }
  if (id < 10.5){                                                         // open book
    vec2 lp = rotm(0.10) * (p - vec2(-0.52, 0.02));
    vec2 rp = rotm(-0.10) * (p - vec2(0.52, 0.02));
    float cover = sdRoundBox(p - vec2(0.0, 0.06), vec2(1.04, 0.80), 0.10);
    float book = smin(sdRoundBox(lp, vec2(0.54, 0.74), 0.10),
                      sdRoundBox(rp, vec2(0.54, 0.74), 0.10), 0.10);
    return smin(cover, book, 0.06);
  }
  if (id < 11.5){                                                         // cloche
    float dome = max(sdCircle(p - vec2(0.0, 0.38), 1.0), p.y - 0.38);
    float knob = sdCircle(p - vec2(0.0, -0.72), 0.17);
    float stem = sdSegment(p, vec2(0.0, -0.62), vec2(0.0, -0.30)) - 0.07;
    float tray = sdRoundBox(p - vec2(0.0, 0.54), vec2(1.12, 0.10), 0.09);
    return smin(smin(dome, knob, 0.10), smin(stem, tray, 0.08), 0.10);
  }
  if (id < 12.5){                                                         // dress
    float halfW = 0.30 + 0.68 * clamp((p.y + 0.35) / 1.30, 0.0, 1.0);
    float skirt = max(max(abs(p.x) - halfW, -0.35 - p.y), p.y - 0.95) ;
    float bodice = sdRoundBox(p - vec2(0.0, -0.55), vec2(0.34, 0.32), 0.14);
    return smin(skirt * 0.85, bodice, 0.12);
  }
  if (id < 13.5){                                                         // gem
    float top = -0.58 - p.y;
    float upper = abs(p.x) - 0.98 + 0.30 * max(0.0, -p.y - 0.05);
    float lower = (abs(p.x) * 1.10 + (p.y + 0.05) * 0.98 - 1.06) / 1.47;
    return max(top, max(upper, lower));
  }
  if (id < 14.5){                                                         // house
    float walls = sdRoundBox(p - vec2(0.0, 0.34), vec2(0.82, 0.62), 0.08);
    float roof = sdTri(p, vec2(-1.08, -0.16), vec2(1.08, -0.16), vec2(0.0, -1.04));
    float chimney = sdRoundBox(p - vec2(0.62, -0.70), vec2(0.14, 0.32), 0.05);
    return smin(smin(walls, roof, 0.08), chimney, 0.06);
  }
  if (id < 15.5){                                                         // medical cross
    float v = sdRoundBox(p, vec2(0.40, 0.98), 0.20);
    float hz = sdRoundBox(p, vec2(0.98, 0.40), 0.20);
    return smin(v, hz, 0.10);
  }
  if (id < 16.5){                                                         // bulb
    float glass = sdCircle(p - vec2(0.0, -0.22), 0.84);
    float neck = sdRoundBox(p - vec2(0.0, 0.60), vec2(0.36, 0.24), 0.10);
    float base = sdRoundBox(p - vec2(0.0, 0.88), vec2(0.30, 0.16), 0.07);
    return smin(smin(glass, neck, 0.14), base, 0.08);
  }
  if (id < 17.5){                                                         // lipstick
    float tube = sdRoundBox(p - vec2(0.0, 0.45), vec2(0.44, 0.58), 0.10);
    float tip = sdRoundBox(p - vec2(0.0, -0.52), vec2(0.35, 0.50), 0.08);
    tip = max(tip, -0.98 - 0.55 * p.x - p.y);
    return smin(tube, tip, 0.08);
  }
  if (id < 18.5){                                                         // map pin
    float head = sdCircle(p - vec2(0.0, -0.25), 0.85);
    float tip = sdTri(p, vec2(-0.55, 0.28), vec2(0.55, 0.28), vec2(0.0, 1.22));
    return smin(head, tip, 0.16);
  }
  if (id < 19.5){                                                         // lotus
    float c = sdEllipse(p - vec2(0.0, -0.22), vec2(0.44, 0.80));
    vec2 l = rotm(0.65) * (p - vec2(-0.58, 0.08));
    vec2 r = rotm(-0.65) * (p - vec2(0.58, 0.08));
    float side = smin(sdEllipse(l, vec2(0.36, 0.68)), sdEllipse(r, vec2(0.36, 0.68)), 0.14);
    float base = sdEllipse(p - vec2(0.0, 0.66), vec2(0.95, 0.34));
    return smin(smin(c, side, 0.16), base, 0.14);
  }
  if (id < 21.5){                                                         // chat bubble
    float body = sdRoundBox(p - vec2(0.0, -0.14), vec2(1.02, 0.80), 0.34);
    float tail = sdTri(p, vec2(-0.78, 0.42), vec2(-0.10, 0.62), vec2(-0.72, 1.16));
    return smin(body, tail, 0.14);
  }
  if (id < 22.5){                                                         // calendar
    float body = sdRoundBox(p - vec2(0.0, 0.08), vec2(0.94, 0.90), 0.16);
    float r1 = sdRoundBox(p - vec2(-0.48, -0.86), vec2(0.11, 0.24), 0.09);
    float r2 = sdRoundBox(p - vec2(0.48, -0.86), vec2(0.11, 0.24), 0.09);
    return smin(body, smin(r1, r2, 0.06), 0.08);
  }
  if (id < 23.5){                                                         // star
    float ang = atan(p.y, p.x) + 1.5708;
    float seg = 6.28318 / 5.0;
    float a2 = mod(ang, seg) - seg * 0.5;
    float rr = 0.82 + 0.34 * pow(max(0.0, cos(a2 * 2.5)), 1.2);
    return length(p) - rr;
  }
  if (id < 24.5){                                                         // shopping bag
    float body = sdRoundBox(p - vec2(0.0, 0.22), vec2(0.86, 0.80), 0.16);
    float handle = abs(sdCircle(p - vec2(0.0, -0.58), 0.40)) - 0.085;
    handle = max(handle, p.y + 0.58);
    return smin(body, handle, 0.08);
  }
  return length(p) - 0.46;                                                // glyph blob
}

/* Detail overlay painted on the object (lines, lens, door, facets...). */
vec4 objectDetail(float id, vec2 p, vec3 base, float time){
  vec3 ink = vec3(0.14, 0.07, 0.03);
  vec3 white = vec3(0.98);
  float a = 0.0; vec3 col = white;
  if (id > 0.5 && id < 1.5){           // browser: top bar, dots, layout blocks
    float bar = sdRoundBox(p - vec2(0.0, -0.66), vec2(1.06, 0.20), 0.16);
    a = smoothstep(0.02, -0.02, bar) * 0.92;
    col = vec3(0.99);
    float dots = min(sdCircle(p - vec2(-0.78, -0.66), 0.085),
                 min(sdCircle(p - vec2(-0.50, -0.66), 0.085), sdCircle(p - vec2(-0.22, -0.66), 0.085)));
    float da = smoothstep(0.015, -0.015, dots);
    col = mix(col, vec3(1.0, 0.35, 0.35), da); a = max(a, da);
    float addr = sdRoundBox(p - vec2(0.42, -0.66), vec2(0.42, 0.10), 0.09);
    float aa2 = smoothstep(0.015, -0.015, addr) * 0.55;
    col = mix(col, ink, aa2); a = max(a, aa2);
    float blocks = min(sdRoundBox(p - vec2(-0.44, 0.48), vec2(0.42, 0.13), 0.07),
                   min(sdRoundBox(p - vec2(0.44, 0.48), vec2(0.42, 0.13), 0.07),
                       sdRoundBox(p - vec2(0.0, 0.72), vec2(0.86, 0.11), 0.06)));
    float ba2 = smoothstep(0.015, -0.015, blocks) * 0.88;
    col = mix(col, white, ba2); a = max(a, ba2);
  } else if (id > 1.5 && id < 2.5){    // camera lens + flash
    float ring = abs(sdCircle(p - vec2(0.0, 0.42), 0.30)) - 0.05;
    float pupil = sdCircle(p - vec2(0.0, 0.42), 0.16);
    float flash = sdCircle(p - vec2(0.72, -0.42), 0.09);
    float m = min(ring, pupil);
    a = smoothstep(0.02, -0.02, m);
    col = ink;
    float glint = sdCircle(p - vec2(-0.06, 0.35), 0.05);
    col = mix(col, white, smoothstep(0.015, -0.015, glint));
    a = max(a, smoothstep(0.015, -0.015, flash));
    col = mix(col, vec3(1.0, 0.96, 0.80), smoothstep(0.015, -0.015, flash));
  } else if (id > 2.5 && id < 3.5){    // scissors pivot
    a = smoothstep(0.015, -0.015, sdCircle(p - vec2(0.0, 0.08), 0.09));
    col = white;
  } else if (id > 3.5 && id < 4.5){    // tooth shine
    a = smoothstep(0.05, -0.05, sdEllipse(p - vec2(-0.38, -0.55), vec2(0.20, 0.12))) * 0.55;
  } else if (id > 4.5 && id < 5.5){    // arch flowers + hanging gem
    float f = min(sdCircle(p - vec2(-0.70, -0.78), 0.11),
              min(sdCircle(p - vec2(0.70, -0.78), 0.11), sdCircle(p - vec2(0.0, -0.92), 0.12)));
    a = smoothstep(0.015, -0.015, f);
    col = vec3(1.0, 0.55, 0.70);
    vec2 gp = abs(p - vec2(0.0, -0.18));
    float gem = (gp.x + gp.y) - 0.14;
    float ga = smoothstep(0.015, -0.015, gem);
    col = mix(col, white, ga); a = max(a, ga);
    float string = sdSegment(p, vec2(0.0, -0.34), vec2(0.0, -0.26)) - 0.015;
    a = max(a, smoothstep(0.01, -0.01, string) * 0.8);
  } else if (id > 5.5 && id < 6.5){    // vinyl grooves
    float g = min(abs(length(p) - 0.78), min(abs(length(p) - 0.62), abs(length(p) - 0.46))) - 0.018;
    a = smoothstep(0.012, -0.012, g) * 0.30;
    col = ink;
  } else if (id > 6.5 && id < 7.5){    // henna dots
    float dts = min(sdCircle(p - vec2(-0.30, 0.28), 0.05),
                min(sdCircle(p - vec2(0.30, 0.28), 0.05),
                min(sdCircle(p - vec2(0.0, 0.52), 0.05), sdCircle(p - vec2(0.0, 0.80), 0.04))));
    a = smoothstep(0.012, -0.012, dts) * 0.85;
  } else if (id > 8.5 && id < 9.5){    // dumbbell plate stripes
    float st = min(sdRoundBox(p - vec2(-0.74, 0.0), vec2(0.05, 0.55), 0.04),
                   sdRoundBox(p - vec2(0.74, 0.0), vec2(0.05, 0.55), 0.04));
    a = smoothstep(0.015, -0.015, st) * 0.85;
  } else if (id > 9.5 && id < 10.5){   // book spine + lines
    float spine = sdSegment(p, vec2(0.0, -0.55), vec2(0.0, 0.68)) - 0.018;
    float lines = min(
      min(sdSegment(p, vec2(-0.78, 0.22), vec2(-0.24, 0.22)),
          sdSegment(p, vec2(0.24, 0.22), vec2(0.78, 0.22))),
      min(sdSegment(p, vec2(-0.78, 0.42), vec2(-0.24, 0.42)),
          sdSegment(p, vec2(0.24, 0.42), vec2(0.78, 0.42)))) - 0.016;
    a = smoothstep(0.012, -0.012, min(spine, lines)) * 0.70;
    col = ink;
  } else if (id > 10.5 && id < 11.5){  // cloche tray shine
    a = smoothstep(0.015, -0.015, sdRoundBox(p - vec2(0.0, 0.54), vec2(1.12, 0.045), 0.04)) * 0.5;
  } else if (id > 11.5 && id < 12.5){  // hanger hook + waist band
    float hook = abs(sdCircle(p - vec2(0.0, -1.02), 0.16)) - 0.035;
    hook = max(hook, -(p.y + 0.98));
    float stem = sdSegment(p, vec2(0.0, -0.90), vec2(0.0, -0.78)) - 0.03;
    float band = sdRoundBox(p - vec2(0.0, -0.30), vec2(0.36, 0.07), 0.06);
    a = smoothstep(0.012, -0.012, min(min(hook, stem), band));
  } else if (id > 12.5 && id < 13.5){  // gem facets
    float facet = min(sdSegment(p, vec2(-0.34, -0.10), vec2(0.0, 0.92)),
                  min(sdSegment(p, vec2(0.34, -0.10), vec2(0.0, 0.92)),
                      sdSegment(p, vec2(-0.92, -0.10), vec2(0.92, -0.10)))) - 0.016;
    a = smoothstep(0.012, -0.012, facet) * 0.40;
    col = ink;
    float topFace = sdRoundBox(p - vec2(0.0, -0.36), vec2(0.62, 0.16), 0.06);
    float ta = smoothstep(0.02, -0.02, topFace) * 0.35;
    col = mix(col, white, ta); a = max(a, ta);
  } else if (id > 13.5 && id < 14.5){  // house door + windows
    float door = sdRoundBox(p - vec2(0.0, 0.68), vec2(0.17, 0.28), 0.14);
    float win = min(sdRoundBox(p - vec2(-0.48, 0.28), vec2(0.14, 0.14), 0.04),
                    sdRoundBox(p - vec2(0.48, 0.28), vec2(0.14, 0.14), 0.04));
    a = smoothstep(0.015, -0.015, door);
    col = mix(base, ink, 0.45);
    float wa = smoothstep(0.015, -0.015, win);
    col = mix(col, vec3(1.0, 0.95, 0.78), wa); a = max(a, wa);
  } else if (id > 14.5 && id < 15.5){  // white cross inset
    float v = sdRoundBox(p, vec2(0.22, 0.72), 0.14);
    float hz = sdRoundBox(p, vec2(0.72, 0.22), 0.14);
    a = smoothstep(0.02, -0.02, smin(v, hz, 0.08)) * 0.92;
  } else if (id > 15.5 && id < 16.5){  // bulb filament + base + rays
    float fil = min(sdSegment(p, vec2(-0.16, 0.28), vec2(0.0, 0.02)),
                    sdSegment(p, vec2(0.0, 0.02), vec2(0.16, 0.28))) - 0.028;
    float baseCap = sdRoundBox(p - vec2(0.0, 0.82), vec2(0.32, 0.20), 0.07);
    a = smoothstep(0.012, -0.012, fil) * 0.8;
    col = vec3(0.85, 0.45, 0.05);
    float ba = smoothstep(0.015, -0.015, baseCap);
    col = mix(col, ink, ba * 0.75); a = max(a, ba);
    float rays = 1e5;
    for (int k = 0; k < 5; k++){
      float ang = -0.75 + float(k) * 0.375;
      vec2 dir = vec2(sin(ang), -cos(ang));
      rays = min(rays, sdSegment(p, vec2(0.0, -0.22) + dir * 1.02, vec2(0.0, -0.22) + dir * 1.22));
    }
    float ra = smoothstep(0.012, -0.012, rays - 0.035) * 0.9;
    col = mix(col, vec3(1.0, 0.90, 0.55), ra); a = max(a, ra);
  } else if (id > 16.5 && id < 17.5){  // lipstick tip + gold band
    float tip = sdRoundBox(p - vec2(0.0, -0.52), vec2(0.35, 0.50), 0.08);
    tip = max(tip, -0.98 - 0.55 * p.x - p.y);
    a = smoothstep(0.015, -0.015, tip);
    col = vec3(1.0, 0.24, 0.44);
    float band = sdRoundBox(p - vec2(0.0, -0.02), vec2(0.45, 0.09), 0.05);
    float ba = smoothstep(0.015, -0.015, band);
    col = mix(col, vec3(0.98, 0.78, 0.25), ba); a = max(a, ba);
  } else if (id > 17.5 && id < 18.5){  // pin inner disc
    a = smoothstep(0.02, -0.02, sdCircle(p - vec2(0.0, -0.25), 0.58)) * 0.30;
  } else if (id > 18.5 && id < 19.5){  // lotus petal lines
    float lines = min(sdSegment(p, vec2(0.0, -0.85), vec2(0.0, 0.45)),
                  min(sdSegment(p, vec2(-0.72, -0.35), vec2(-0.25, 0.50)),
                      sdSegment(p, vec2(0.72, -0.35), vec2(0.25, 0.50)))) - 0.016;
    a = smoothstep(0.012, -0.012, lines) * 0.30;
    col = ink;
  }
  else if (id > 20.5 && id < 21.5){  // chat dots
    float dots = min(sdCircle(p - vec2(-0.42, 0.34), 0.11),
                 min(sdCircle(p - vec2(0.0, 0.34), 0.11), sdCircle(p - vec2(0.42, 0.34), 0.11)));
    a = smoothstep(0.015, -0.015, dots);
  } else if (id > 21.5 && id < 22.5){  // calendar header + date dots
    float head = sdRoundBox(p - vec2(0.0, -0.58), vec2(0.94, 0.24), 0.14);
    a = smoothstep(0.02, -0.02, head) * 0.92;
    float dots = 1e5;
    for (int r = 0; r < 2; r++) for (int c = 0; c < 3; c++)
      dots = min(dots, sdCircle(p - vec2(-0.5 + float(c) * 0.5, 0.42 + float(r) * 0.34), 0.09));
    float da = smoothstep(0.015, -0.015, dots) * 0.9;
    col = mix(col, white, da); a = max(a, da);
  } else if (id > 23.5 && id < 24.5){  // bag stripe
    float stripe = sdRoundBox(p - vec2(0.0, 0.58), vec2(0.86, 0.12), 0.06);
    a = smoothstep(0.015, -0.015, stripe) * 0.9;
  }
  return vec4(col, a);
}


vec4 wordSample(vec2 px, vec2 offset){
  vec2 p = px + offset - uWordBox.xy;
  p = rotm(-uWordRot) * p;
  vec2 uv = p / uWordBox.zw + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  float a = texture2D(uWord, uv).a;
  return vec4(uWordColor, a);
}

void main(){
  vec2 px = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec4 outCol = vec4(0.0);

  for (int i = 0; i < ${MAX_ENT}; i++){
    if (i >= uCount) continue;
    vec4 ent = uEnt[i];
    float R = ent.z;
    if (R < 1.0 || ent.w <= 0.003) continue;
    vec2 dxy = px - ent.xy;
    if (length(dxy) > R * 2.6) continue;
    vec4 par = uParam[i];
    vec3 base = uColor[i].rgb;
    float seed = uFeat[i].y;

    // local space: rotate, then un-squash (volume-preserving sx/sy from JS)
    vec2 q = rotm(-par.z) * dxy;
    vec2 qs = vec2(q.x / par.x, q.y / par.y);
    float len = length(qs);
    float theta = atan(qs.y, qs.x);
    vec4 obj = uObj[i];
    vec2 op = qs / R;
    float omix = smoothstep(0.0, 1.0, clamp(obj.z, 0.0, 1.0));
    float dPrev = objectSDF(obj.y, op), dNew = objectSDF(obj.x, op);
    // smooth-min union blend: silhouettes melt into each other mid-morph
    float dObj = (omix <= 0.001 || omix >= 0.999) ? mix(dPrev, dNew, omix)
      : smin(dPrev + (omix - 0.5) * 0.55, dNew - (omix - 0.5) * 0.55, 0.42 * sin(3.14159 * omix));
    float wob = sin(3.0 * theta + uTime * 1.9) * 0.012 + sin(5.0 * theta - uTime * 1.5) * 0.009;
    float d = (dObj - wob) * R * min(par.x, par.y);
    if (obj.x < 0.5) d = max(d, (q.y - R * 1.02) * 0.85); // soft mochi seat, sphere only

    // satellite droplets as metaballs (main character)
    if (uColor[i].a > 0.5){
      for (int k = 0; k < 4; k++){
        float fk = float(k);
        float a = uTime * (0.4 + fk * 0.14) + fk * 1.7 + seed;
        vec2 dp = vec2(cos(a) * R * 1.24, sin(a) * R * 0.96);
        float dr = R * (0.05 + fk * 0.018);
        d = smin(d, sdEllipse(q - dp, vec2(dr, dr * 1.6)), R * 0.16);
      }
    }

    float aa = 1.6;
    float bodyA = smoothstep(aa, -aa, d) * ent.w;

    // saturated coloured ground glow beneath the body (theme colour)
    vec2 gp = vec2(dxy.x / (R * 1.25), (dxy.y - R * 1.12) / (R * 0.30));
    float glow = smoothstep(1.0, 0.0, length(gp)) * 0.55 * ent.w;
    outCol.rgb = mix(outCol.rgb, base, glow * (1.0 - outCol.a));
    outCol.a = max(outCol.a, glow);
    float halo = smoothstep(R * 1.55, R * 0.4, length(dxy)) * 0.12 * ent.w;
    outCol.rgb = mix(outCol.rgb, base, halo * (1.0 - outCol.a));
    outCol.a = max(outCol.a, halo);

    if (bodyA <= 0.003 && d > R * 0.35) continue;

    // thickness: 0 at rim -> 1 deep inside
    float thick = clamp(-d / (R * 0.85), 0.0, 1.0);
    float thickCurve = pow(thick, 0.62);

    // refraction: giant word inverted/distorted through the body,
    // strongest at thin edges, occluded by the thick centre
    vec2 nrm = len > 0.001 ? qs / len : vec2(0.0, -1.0);
    vec2 refrOff = nrm * R * 0.34 * (1.0 - thickCurve * 0.75)
                 + vec2(-2.0 * (px.x - uWordBox.x), 0.0) * 0.16 * (1.0 - thickCurve);
    vec4 wordRefr = wordSample(px, refrOff);
    float refrAmt = wordRefr.a * (0.08 - thickCurve * 0.08); // centre fully occludes word

    // Beer-Lambert style absorption: pale thin edges, saturated centre,
    // dark bottom rim grounds the body
    vec3 pale = mix(base, vec3(1.0), 0.10);
    vec3 col = mix(pale, base, 0.80 + thickCurve * 0.20); // uniform saturation, pink included
    col = mix(col, base * 0.62, smoothstep(0.25, 1.0, q.y / R) * 0.55);
    col = mix(col, mix(base, vec3(1.0), 0.18), smoothstep(0.2, -0.9, q.y / R) * 0.18);
    // refracted word darkens/tints through the gel
    col = mix(col, wordRefr.rgb * 0.85 + base * 0.25, clamp(refrAmt, 0.0, 0.8));

    // inner lighter core (fake depth)
    float core = smoothstep(R * 0.85, 0.0, length(q - vec2(-R * 0.2, -R * 0.28)));
    col += vec3(0.07, 0.07, 0.06) * core * (1.0 - thickCurve * 0.4);

    // internal bubbles drifting up, clipped by body
    if (d < 0.0){
      for (int k = 0; k < 9; k++){
        float fk = float(k);
        float bx = sin(uTime * 0.4 + fk * 2.4 + seed) * R * 0.6;
        float by = R * 0.75 - mod(uTime * 11.0 + fk * 47.0 + seed * 31.0, R * 1.15);
        float br = 1.4 + mod(fk, 3.0) * 1.5;
        float bd = sdCircle(q - vec2(bx, by), br);
        col += vec3(0.35) * smoothstep(1.2, -1.2, bd) * (0.35 + thickCurve * 0.3);
      }
    }

    // fresnel rim + bottom caustic glow
    float rim = smoothstep(R * 0.16, 0.0, abs(d + R * 0.045));
    float bottomness = clamp(q.y / R * 0.5 + 0.5, 0.0, 1.0);
    col += vec3(1.0) * rim * (0.18 + bottomness * bottomness * 0.75);
    col += mix(base, vec3(1.0), 0.55) * smoothstep(R * 0.30, 0.0, abs(d + R * 0.10)) * bottomness * 0.35;

    // hard-edged white window specular, top-left + top dash
    float travel = sin(uTime * 0.65 + seed * 2.0) * R * 0.07;
    vec2 specP = rotm(0.5) * (q - vec2(-R * 0.36 + travel, -R * 0.52));
    float spec = smoothstep(1.5, -1.5, sdRoundBox(specP, vec2(R * 0.21, R * 0.075), R * 0.07));
    col = mix(col, vec3(1.0), spec * 0.88);
    // second sharp streak, right rim, counter-travelling
    vec2 streakP = rotm(-0.35) * (q - vec2(R * 0.62 - travel * 0.6, -R * 0.18));
    float streak = smoothstep(1.2, -1.2, sdRoundBox(streakP, vec2(R * 0.035, R * 0.30), R * 0.03));
    col = mix(col, vec3(1.0), streak * 0.55 * smoothstep(0.0, 0.35, thick));
    float dash = smoothstep(1.2, -1.2, sdRoundBox(q - vec2(0.0, -R * 0.88), vec2(R * 0.09, R * 0.023), R * 0.02));
    col = mix(col, vec3(1.0), dash * 0.7);

    vec4 layer = vec4(col, bodyA * mix(0.97, 1.0, thickCurve)); // settled body opaque, rim only translucent

    // ---- feature (drawn in local space, scaled by featureScale) ----
    float fid = uFeat[i].x;
    float fs = max(par.w, 0.001);
    vec2 fp = q / fs;
    vec3 ink = vec3(0.14, 0.07, 0.03);
    vec3 white = vec3(0.97);
    float featA = 0.0;
    vec3 featCol = ink;
    if (fid > 0.5 && fid < 1.5){ // hardhat
      float dome = sdCircle(fp - vec2(0.0, -R * 0.52), R * 0.52);
      dome = max(dome, fp.y + R * 0.52);
      float brim = sdRoundBox(fp - vec2(0.0, -R * 0.50), vec2(R * 0.68, R * 0.08), R * 0.08);
      float ridge = sdRoundBox(fp - vec2(0.0, -R * 0.97), vec2(R * 0.13, R * 0.15), R * 0.10);
      float m = min(min(dome, brim), ridge);
      featA = smoothstep(1.5, -1.5, m);
      featCol = vec3(1.0, 0.77, 0.0);
    } else if (fid > 1.5 && fid < 2.5){ // lens
      float ring = abs(sdCircle(fp - vec2(0.0, R * 0.36), R * 0.27)) - R * 0.028;
      float pupil = sdCircle(fp - vec2(0.0, R * 0.36), R * 0.13);
      featA = smoothstep(1.5, -1.5, min(ring, pupil));
      featCol = ink;
      float glint = sdCircle(fp - vec2(-R * 0.05, R * 0.30), R * 0.04);
      featCol = mix(featCol, white, smoothstep(1.0, -1.0, glint));
      featA = max(featA, smoothstep(1.0, -1.0, glint));
    } else if (fid > 2.5 && fid < 3.5){ // blades
      float l1 = sdSegment(fp, vec2(-R * 0.32, R * 0.60), vec2(R * 0.32, R * 0.16)) - R * 0.03;
      float l2 = sdSegment(fp, vec2(R * 0.32, R * 0.60), vec2(-R * 0.32, R * 0.16)) - R * 0.03;
      float r1 = abs(sdCircle(fp - vec2(-R * 0.36, R * 0.66), R * 0.10)) - R * 0.025;
      float r2 = abs(sdCircle(fp - vec2(R * 0.36, R * 0.66), R * 0.10)) - R * 0.025;
      featA = smoothstep(1.5, -1.5, min(min(l1, l2), min(r1, r2)));
    } else if (fid > 3.5 && fid < 4.5){ // tooth
      vec2 tp = fp - vec2(0.0, R * 0.42);
      float crown = sdEllipse(tp, vec2(R * 0.27, R * 0.22));
      float rootL = sdEllipse(tp - vec2(-R * 0.13, R * 0.20), vec2(R * 0.10, R * 0.17));
      float rootR = sdEllipse(tp - vec2(R * 0.13, R * 0.20), vec2(R * 0.10, R * 0.17));
      featA = smoothstep(1.5, -1.5, min(crown, min(rootL, rootR)));
      featCol = white;
    } else if (fid > 4.5 && fid < 5.5){ // ring
      float ring = abs(sdCircle(fp - vec2(0.0, R * 0.44), R * 0.21)) - R * 0.045;
      vec2 dp = abs(fp - vec2(0.0, R * 0.15));
      float gem = (dp.x + dp.y) - R * 0.15;
      featA = smoothstep(1.5, -1.5, min(ring, gem));
      featCol = white;
    } else if (fid > 6.5 && fid < 7.5){ // leaf
      vec2 lp = rotm(-0.5) * (fp - vec2(0.0, R * 0.44));
      featA = smoothstep(1.5, -1.5, sdEllipse(lp, vec2(R * 0.14, R * 0.28)));
      featCol = vec3(0.94, 0.97, 0.94);
    } else if (fid > 7.5 && fid < 8.5){ // phone
      float body = sdRoundBox(fp - vec2(0.0, R * 0.40), vec2(R * 0.21, R * 0.30), R * 0.09);
      featA = smoothstep(1.5, -1.5, body);
      featCol = white;
      float dot1 = sdCircle(fp - vec2(0.0, R * 0.34), R * 0.11);
      featCol = mix(featCol, base, smoothstep(1.2, -1.2, dot1));
      float bar = sdRoundBox(fp - vec2(0.0, R * 0.555), vec2(R * 0.12, R * 0.035), R * 0.035);
      featCol = mix(featCol, vec3(0.65), smoothstep(1.2, -1.2, bar));
    } else if (fid > 8.5 && fid < 9.5){ // check
      float c1 = sdSegment(fp, vec2(-R * 0.85, R * 0.05), vec2(-R * 0.28, R * 0.72)) - R * 0.17;
      float c2 = sdSegment(fp, vec2(-R * 0.28, R * 0.72), vec2(R * 0.95, -R * 0.78)) - R * 0.17;
      featA = smoothstep(1.5, -1.5, min(c1, c2));
      featCol = vec3(0.12, 0.62, 0.34);
    } else if (fid > 9.5 && fid < 10.5){ // clock
      float bellL = sdCircle(fp - vec2(-R * 0.72, -R * 0.82), R * 0.30);
      float bellR = sdCircle(fp - vec2(R * 0.72, -R * 0.82), R * 0.30);
      float legL = sdSegment(fp, vec2(-R * 0.5, R * 1.0), vec2(-R * 0.72, R * 1.34)) - R * 0.05;
      float legR = sdSegment(fp, vec2(R * 0.5, R * 1.0), vec2(R * 0.72, R * 1.34)) - R * 0.05;
      float m = min(min(bellL, bellR), min(legL, legR));
      featA = smoothstep(1.5, -1.5, m);
      featCol = base;
      float a = uTime * 0.9;
      vec2 h1 = vec2(cos(a - 1.5708), sin(a - 1.5708)) * R * 0.85;
      vec2 h2 = vec2(cos(a * 12.0 - 1.5708), sin(a * 12.0 - 1.5708)) * R * 0.58;
      float hands = min(sdSegment(fp, vec2(0.0), h1), sdSegment(fp, vec2(0.0), h2)) - R * 0.08;
      float handA = smoothstep(1.5, -1.5, hands);
      featCol = mix(featCol, white, handA);
      featA = max(featA, handA);
    }
    else if (fid > 13.5 && fid < 14.5){ // dumbbell
      float bar = sdSegment(fp, vec2(-R * 0.42, R * 0.44), vec2(R * 0.42, R * 0.44)) - R * 0.035;
      float p1 = sdRoundBox(fp - vec2(-R * 0.30, R * 0.44), vec2(R * 0.055, R * 0.20), R * 0.05);
      float p2 = sdRoundBox(fp - vec2(R * 0.30, R * 0.44), vec2(R * 0.055, R * 0.20), R * 0.05);
      float p3 = sdRoundBox(fp - vec2(-R * 0.43, R * 0.44), vec2(R * 0.045, R * 0.14), R * 0.04);
      float p4 = sdRoundBox(fp - vec2(R * 0.43, R * 0.44), vec2(R * 0.045, R * 0.14), R * 0.04);
      float plates = min(min(p1, p2), min(p3, p4));
      featA = smoothstep(1.5, -1.5, min(bar, plates));
      featCol = mix(ink, white, smoothstep(1.5, -1.5, plates));
    } else if (fid > 14.5 && fid < 15.5){ // book
      float cover = sdRoundBox(fp - vec2(0.0, R * 0.45), vec2(R * 0.34, R * 0.21), R * 0.06);
      featA = smoothstep(1.5, -1.5, cover);
      featCol = white;
      float spine = sdSegment(fp, vec2(0.0, R * 0.26), vec2(0.0, R * 0.64)) - R * 0.014;
      float lines = min(
        min(sdSegment(fp, vec2(-R * 0.27, R * 0.38), vec2(-R * 0.08, R * 0.38)),
            sdSegment(fp, vec2(R * 0.08, R * 0.38), vec2(R * 0.27, R * 0.38))),
        min(sdSegment(fp, vec2(-R * 0.27, R * 0.50), vec2(-R * 0.08, R * 0.50)),
            sdSegment(fp, vec2(R * 0.08, R * 0.50), vec2(R * 0.27, R * 0.50)))) - R * 0.012;
      featCol = mix(featCol, ink, smoothstep(1.2, -1.2, min(spine, lines)) * 0.55);
    } else if (fid > 15.5 && fid < 16.5){ // cloche
      float dome = max(sdCircle(fp - vec2(0.0, R * 0.58), R * 0.34), fp.y - R * 0.58);
      float knob = sdCircle(fp - vec2(0.0, R * 0.20), R * 0.06);
      float tray = sdSegment(fp, vec2(-R * 0.42, R * 0.66), vec2(R * 0.42, R * 0.66)) - R * 0.03;
      featA = smoothstep(1.5, -1.5, min(min(dome, knob), tray));
      featCol = white;
    } else if (fid > 16.5 && fid < 17.5){ // hanger
      float hook = abs(sdCircle(fp - vec2(0.0, R * 0.22), R * 0.09)) - R * 0.026;
      hook = max(hook, -(fp.y - R * 0.30));
      float tri = min(min(
        sdSegment(fp, vec2(0.0, R * 0.31), vec2(-R * 0.38, R * 0.62)),
        sdSegment(fp, vec2(-R * 0.38, R * 0.62), vec2(R * 0.38, R * 0.62))),
        sdSegment(fp, vec2(R * 0.38, R * 0.62), vec2(0.0, R * 0.31))) - R * 0.026;
      featA = smoothstep(1.5, -1.5, min(hook, tri));
      featCol = white;
    } else if (fid > 17.5 && fid < 18.5){ // gem
      vec2 gp2 = fp - vec2(0.0, R * 0.26);
      float gem = max(abs(gp2.x) * 1.35 + max(gp2.y, 0.0) * 0.72 - R * 0.40, -gp2.y - R * 0.02);
      gem = max(gem, gp2.y - R * 0.42);
      featA = smoothstep(1.5, -1.5, gem);
      featCol = white;
      float facet = min(sdSegment(fp, vec2(-R * 0.12, R * 0.26), vec2(0.0, R * 0.68)),
                        sdSegment(fp, vec2(R * 0.12, R * 0.26), vec2(0.0, R * 0.68))) - R * 0.012;
      featCol = mix(featCol, ink, smoothstep(1.2, -1.2, facet) * 0.35);
    } else if (fid > 18.5 && fid < 19.5){ // house
      float walls = sdRoundBox(fp - vec2(0.0, R * 0.56), vec2(R * 0.24, R * 0.16), R * 0.04);
      vec2 rp = fp - vec2(0.0, R * 0.14);
      float roof = max(abs(rp.x) * 0.82 + max(rp.y, 0.0) - R * 0.28, -rp.y - R * 0.02);
      featA = smoothstep(1.5, -1.5, min(walls, roof));
      featCol = white;
      float door = sdRoundBox(fp - vec2(0.0, R * 0.62), vec2(R * 0.08, R * 0.10), R * 0.07);
      featCol = mix(featCol, base, smoothstep(1.2, -1.2, door));
    } else if (fid > 19.5 && fid < 20.5){ // cross
      float v = sdRoundBox(fp - vec2(0.0, R * 0.45), vec2(R * 0.11, R * 0.25), R * 0.08);
      float hz = sdRoundBox(fp - vec2(0.0, R * 0.45), vec2(R * 0.25, R * 0.11), R * 0.08);
      featA = smoothstep(1.5, -1.5, min(v, hz));
      featCol = white;
    } else if (fid > 20.5 && fid < 21.5){ // bulb
      float glass = sdCircle(fp - vec2(0.0, R * 0.40), R * 0.24);
      float rays = 1e5;
      for (int k = 0; k < 5; k++){
        float a = -0.7 + float(k) * 0.35;
        vec2 dir = vec2(sin(a), -cos(a));
        rays = min(rays, sdSegment(fp, vec2(0.0, R * 0.40) + dir * R * 0.34, vec2(0.0, R * 0.40) + dir * R * 0.44));
      }
      rays -= R * 0.022;
      featA = smoothstep(1.5, -1.5, min(glass, rays));
      featCol = vec3(1.0, 0.95, 0.77);
      float baseCap = sdRoundBox(fp - vec2(0.0, R * 0.68), vec2(R * 0.10, R * 0.06), R * 0.04);
      featCol = mix(featCol, ink, smoothstep(1.2, -1.2, baseCap));
      featA = max(featA, smoothstep(1.2, -1.2, baseCap));
    } else if (fid > 21.5 && fid < 22.5){ // lipstick
      float tube = sdRoundBox(fp - vec2(0.0, R * 0.58), vec2(R * 0.13, R * 0.16), R * 0.05);
      vec2 lp = fp - vec2(0.0, R * 0.30);
      float tip = max(sdRoundBox(lp, vec2(R * 0.10, R * 0.14), R * 0.05), (lp.y + lp.x * 0.9) + R * 0.10);
      featA = smoothstep(1.5, -1.5, min(tube, tip));
      featCol = mix(ink, vec3(1.0, 0.24, 0.44), smoothstep(1.2, -1.2, tip));
    } else if (fid > 22.5 && fid < 23.5){ // plane
      vec2 pp = rotm(0.35) * (fp - vec2(0.0, R * 0.44));
      float fus = sdEllipse(pp, vec2(R * 0.38, R * 0.11));
      float wing = sdSegment(pp, vec2(-R * 0.02, 0.0), vec2(-R * 0.20, R * 0.26)) - R * 0.07;
      float tail = sdSegment(pp, vec2(-R * 0.34, 0.0), vec2(-R * 0.46, -R * 0.20)) - R * 0.055;
      featA = smoothstep(1.5, -1.5, min(fus, min(wing, tail)));
      featCol = white;
    } else if (fid > 23.5 && fid < 24.5){ // lotus
      float petals = 1e5;
      for (int k = 0; k < 3; k++){
        float a = -0.55 + float(k) * 0.55;
        vec2 lp = rotm(-a) * (fp - vec2(0.0, R * 0.62));
        petals = min(petals, sdEllipse(lp - vec2(0.0, -R * 0.20), vec2(R * 0.13, R * 0.24)));
      }
      featA = smoothstep(1.5, -1.5, petals);
      featCol = vec3(1.0, 0.96, 0.98);
    } else if (fid < 0.5){ // sprout on plain sphere
      float stem = sdSegment(fp, vec2(0.0, -R * 0.88), vec2(R * 0.02, -R * 1.10)) - R * 0.02;
      vec2 l1 = rotm(0.7) * (fp - vec2(-R * 0.10, -R * 1.12));
      vec2 l2 = rotm(-0.7) * (fp - vec2(R * 0.12, -R * 1.12));
      float leaves = min(sdEllipse(l1, vec2(R * 0.11, R * 0.055)), sdEllipse(l2, vec2(R * 0.11, R * 0.055)));
      featA = smoothstep(1.5, -1.5, min(stem, leaves));
      featCol = vec3(0.26, 0.63, 0.28);
    }
    // glyph features (note/coin/question/letter): atlas cell
    float cell = uFeat[i].z;
    if (cell >= 0.0){
      vec2 gp = fp / (R * 2.1) + 0.5;
      if (gp.x > 0.0 && gp.x < 1.0 && gp.y > 0.0 && gp.y < 1.0){
        vec2 cellXY = vec2(mod(cell, 4.0), floor(cell / 4.0));
        vec2 guv = (cellXY + gp) / 4.0;
        float ga = texture2D(uGlyph, guv).a;
        featCol = mix(featCol, base, ga);
        featA = max(featA, ga);
      }
    }
    layer.rgb = mix(layer.rgb, featCol, featA * clamp(fs, 0.0, 1.0));
    layer.a = max(layer.a, featA * ent.w * clamp(fs, 0.0, 1.0));
    vec4 detPrev = objectDetail(obj.y, op, base, uTime);
    vec4 detCur = objectDetail(obj.x, op, base, uTime);
    vec4 det = vec4(mix(detPrev.rgb, detCur.rgb, omix), mix(detPrev.a, detCur.a, omix));
    layer.rgb = mix(layer.rgb, det.rgb, det.a * clamp(fs, 0.0, 1.0));
    layer.a = max(layer.a, det.a * ent.w * clamp(fs, 0.0, 1.0));

    // ---- cute face: big glossy eyes low-centre, blush, tiny mouth ----
    vec4 eye = uEye[i];
    float eyeBase = eye.x + (obj.x < 19.5 ? 0.08 : 0.0);
    float fsc = max(obj.w, 0.5);
    if (obj.x < 19.5){
      for (int sIdx = 0; sIdx < 2; sIdx++){
        float side = sIdx == 0 ? -1.0 : 1.0;
        float blush = smoothstep(R * 0.17, 0.0,
          sdEllipse(q - vec2(side * R * 0.47 * fsc, (eyeBase + 0.30 * fsc) * R), vec2(R * 0.15 * fsc, R * 0.09 * fsc)));
        layer.rgb = mix(layer.rgb, vec3(1.0, 0.43, 0.55), blush * (0.30 + eye.y * 0.35));
      }
    }
    float open = max(0.1, (1.0 - eye.z * 0.9) * (1.0 - eye.w * 0.9));
    for (int sIdx = 0; sIdx < 2; sIdx++){
      float side = sIdx == 0 ? -1.0 : 1.0;
      vec2 ep = q - vec2(side * R * 0.26 * fsc, eyeBase * R);
      float eyeD;
      if (eye.y > 0.4){ // happy arc
        float arc = abs(sdCircle(ep - vec2(0.0, R * 0.07 * fsc), R * 0.15 * fsc)) - R * 0.026 * fsc;
        arc = max(arc, ep.y - R * 0.07 * fsc);
        eyeD = arc;
      } else {
        eyeD = sdEllipse(ep, vec2(R * 0.105 * fsc, R * 0.17 * fsc * open));
      }
      float eyeA = smoothstep(1.3, -1.3, eyeD);
      layer.rgb = mix(layer.rgb, ink, eyeA);
      layer.a = max(layer.a, eyeA * ent.w);
      if (eye.y <= 0.4){
        vec2 hp = ep - vec2(-R * 0.012 * fsc, -R * 0.078 * fsc * open);
        float hl = sdRoundBox(hp, vec2(R * 0.033 * fsc, R * 0.033 * fsc), R * 0.010);
        layer.rgb = mix(layer.rgb, vec3(1.0), smoothstep(1.0, -1.0, hl) * 0.95);
        float spark = sdCircle(ep - vec2(R * 0.04 * fsc, R * 0.06 * fsc * open), R * 0.022 * fsc);
        layer.rgb = mix(layer.rgb, vec3(1.0), smoothstep(1.0, -1.0, spark) * 0.9);
      }
    }
    if (obj.x < 19.5){
      vec2 mp = q - vec2(0.0, (eyeBase + 0.34 * fsc) * R);
      if (eye.y > 0.65){ // open happy smile with tongue
        float mouth = max(sdCircle(mp, R * 0.11 * fsc), -mp.y);
        float mouthA = smoothstep(1.3, -1.3, mouth);
        layer.rgb = mix(layer.rgb, vec3(0.36, 0.14, 0.06), mouthA);
        layer.a = max(layer.a, mouthA * ent.w);
        float tongue = sdEllipse(mp - vec2(0.0, R * 0.07 * fsc), vec2(R * 0.06 * fsc, R * 0.04 * fsc));
        layer.rgb = mix(layer.rgb, vec3(1.0, 0.56, 0.66), smoothstep(1.2, -1.2, tongue));
      } else {
        float smile = abs(sdCircle(mp - vec2(0.0, -R * 0.05 * fsc), R * 0.11 * fsc)) - R * 0.024 * fsc;
        smile = max(smile, -(mp.y + R * 0.05 * fsc));
        float smileA = smoothstep(1.3, -1.3, smile);
        layer.rgb = mix(layer.rgb, ink, smileA);
        layer.a = max(layer.a, smileA * ent.w);
      }
      if (eye.y > 0.35){ // sparkles when happy
        for (int k = 0; k < 3; k++){
          float fk = float(k);
          vec2 sp = vec2(k == 0 ? -0.88 : (k == 1 ? 0.92 : 0.78),
                         k == 0 ? -0.55 : (k == 1 ? -0.35 : 0.58)) * R;
          float sr = R * (0.07 + 0.03 * sin(uTime * 6.0 + fk * 2.1 + seed));
          vec2 spp = rotm(0.785) * (q - sp);
          float star = min(sdRoundBox(spp, vec2(sr, sr * 0.22), sr * 0.2),
                           sdRoundBox(spp, vec2(sr * 0.22, sr), sr * 0.2));
          float starA = smoothstep(1.2, -1.2, star) * min(0.95, eye.y);
          layer.rgb = mix(layer.rgb, vec3(1.0), starA);
          layer.a = max(layer.a, starA * ent.w);
        }
      }
    }

    // composite over previous entities (painter order)
    outCol.rgb = mix(outCol.rgb, layer.rgb, layer.a);
    outCol.a = layer.a + outCol.a * (1.0 - layer.a);
  }
  gl_FragColor = vec4(outCol.rgb, outCol.a);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export class JellyGL {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private profileTex: WebGLTexture;
  private wordTex: WebGLTexture;
  private glyphTex: WebGLTexture;
  private wordKey = "";
  private glyphKey = "";
  lost = false;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = (canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: false })
      || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) throw new Error("webgl unavailable");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) throw new Error("shader compile failed");
    const prog = gl.createProgram();
    if (!prog) throw new Error("program failed");
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link failed");
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["uRes", "uTime", "uCount", "uEnt", "uColor", "uParam", "uEye", "uFeat",
      "uProfile", "uWord", "uWordBox", "uWordColor", "uWordRot", "uGlyph", "uObj"]) {
      this.loc[name] = gl.getUniformLocation(prog, name);
    }
    const makeTex = () => {
      const t = gl.createTexture();
      if (!t) throw new Error("texture failed");
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.profileTex = makeTex();
    this.wordTex = makeTex();
    this.glyphTex = makeTex();
    gl.uniform1i(this.loc.uProfile, 0);
    gl.uniform1i(this.loc.uWord, 1);
    gl.uniform1i(this.loc.uGlyph, 2);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize(w: number, h: number, dpr: number) {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  private updateWord(word: GLWord) {
    const key = `${word.text}|${word.font}`;
    if (key === this.wordKey) return;
    this.wordKey = key;
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 256;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 200;
    ctx.font = `${size}px ${word.font}`;
    const measured = ctx.measureText(word.text).width;
    if (measured > 980) {
      size = Math.floor(size * (980 / measured));
      ctx.font = `${size}px ${word.font}`;
    }
    ctx.fillText(word.text, 512, 134);
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.wordTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  }

  private updateGlyphs(entities: GLEntity[], font: string, bodyFont: string) {
    const glyphs: string[] = [];
    for (const e of entities) if (e.glyph && !glyphs.includes(e.glyph)) glyphs.push(e.glyph);
    const key = glyphs.join("") + "|" + font;
    if (key === this.glyphKey) return glyphs;
    this.glyphKey = key;
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    if (!ctx) return glyphs;
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    glyphs.slice(0, 16).forEach((g, i) => {
      const x = (i % 4) * 128 + 64;
      const y = Math.floor(i / 4) * 128 + 68;
      ctx.font = g === "₹" || g === "♪" ? `800 92px ${bodyFont}` : `92px ${font}`;
      ctx.fillText(g, x, y);
    });
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    return glyphs;
  }

  render(entities: GLEntity[], word: GLWord, time: number, w: number, h: number, bodyFont: string) {
    if (this.lost) return false;
    const gl = this.gl;
    const list = entities.slice(0, MAX_ENT);
    const glyphs = this.updateGlyphs(list, word.font, bodyFont);
    this.updateWord(word);

    // profile texture: radii encoded /1.8
    const prof = new Uint8Array(PROFILE_N * MAX_ENT);
    list.forEach((e, i) => {
      for (let v = 0; v < PROFILE_N; v++) {
        prof[i * PROFILE_N + v] = Math.max(0, Math.min(255, Math.round((e.radii[v] / 1.8) * 255)));
      }
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.profileTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, PROFILE_N, MAX_ENT, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, prof);

    const ent = new Float32Array(MAX_ENT * 4);
    const col = new Float32Array(MAX_ENT * 4);
    const par = new Float32Array(MAX_ENT * 4);
    const eye = new Float32Array(MAX_ENT * 4);
    const feat = new Float32Array(MAX_ENT * 4);
    const objArr = new Float32Array(MAX_ENT * 4);
    list.forEach((e, i) => {
      ent.set([e.cx, e.cy, e.r, e.alpha], i * 4);
      col.set([e.color[0] / 255, e.color[1] / 255, e.color[2] / 255, e.droplets], i * 4);
      par.set([e.sx, e.sy, e.rot, e.featureScale], i * 4);
      eye.set([e.eyeY, e.happy, e.blink, e.eyeSqueeze], i * 4);
      feat.set([e.feature, e.seed, e.glyph ? glyphs.indexOf(e.glyph) : -1, 0], i * 4);
      objArr.set([e.object, e.prevObject, e.objectMix, e.faceScale], i * 4);
    });
    gl.useProgram(this.prog);
    gl.uniform2f(this.loc.uRes, w, h);
    gl.uniform1f(this.loc.uTime, time);
    gl.uniform1i(this.loc.uCount, list.length);
    gl.uniform4fv(this.loc.uEnt, ent);
    gl.uniform4fv(this.loc.uColor, col);
    gl.uniform4fv(this.loc.uParam, par);
    gl.uniform4fv(this.loc.uEye, eye);
    gl.uniform4fv(this.loc.uFeat, feat);
    gl.uniform4fv(this.loc.uObj, objArr);
    const wordW = Math.min(w * 0.98, word.size * Math.max(1, word.text.length * 0.60) * 1.06);
    gl.uniform4f(this.loc.uWordBox, word.x, word.y, wordW, word.size * 1.28);
    gl.uniform3f(this.loc.uWordColor, word.color[0] / 255, word.color[1] / 255, word.color[2] / 255);
    gl.uniform1f(this.loc.uWordRot, word.rot);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
}
