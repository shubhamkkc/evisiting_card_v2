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
    if (length(dxy) > R * 2.1) continue;
    vec4 par = uParam[i];
    vec3 base = uColor[i].rgb;
    float seed = uFeat[i].y;

    // local space: rotate, then un-squash (volume-preserving sx/sy from JS)
    vec2 q = rotm(-par.z) * dxy;
    vec2 qs = vec2(q.x / par.x, q.y / par.y);
    float len = length(qs);
    float theta = atan(qs.y, qs.x);
    float prof = profileAt(float(i), theta);
    float d = (len - R * prof) * min(par.x, par.y);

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

    // halo (no shadow: the body floats)
    float halo = smoothstep(R * 1.55, R * 0.4, length(dxy)) * 0.16 * ent.w;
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
    float refrAmt = wordRefr.a * (0.85 - thickCurve * 0.62);

    // Beer-Lambert style absorption: pale thin edges, saturated centre,
    // dark bottom rim grounds the body
    vec3 pale = mix(base, vec3(1.0), 0.62);
    vec3 col = mix(pale, base, 0.25 + thickCurve * 0.75);
    col = mix(col, base * 0.62, smoothstep(0.25, 1.0, q.y / R) * 0.55);
    col = mix(col, mix(base, vec3(1.0), 0.30), smoothstep(0.2, -0.9, q.y / R) * 0.35);
    // refracted word darkens/tints through the gel
    col = mix(col, wordRefr.rgb * 0.85 + base * 0.25, clamp(refrAmt, 0.0, 0.8));

    // inner lighter core (fake depth)
    float core = smoothstep(R * 0.85, 0.0, length(q - vec2(-R * 0.2, -R * 0.28)));
    col += vec3(0.16, 0.15, 0.14) * core * (1.0 - thickCurve * 0.4);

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
    vec2 specP = rotm(0.5) * (q - vec2(-R * 0.36, -R * 0.52));
    float spec = smoothstep(1.5, -1.5, sdRoundBox(specP, vec2(R * 0.21, R * 0.075), R * 0.07));
    col = mix(col, vec3(1.0), spec * 0.88);
    float dash = smoothstep(1.2, -1.2, sdRoundBox(q - vec2(0.0, -R * 0.88), vec2(R * 0.09, R * 0.023), R * 0.02));
    col = mix(col, vec3(1.0), dash * 0.7);

    vec4 layer = vec4(col, bodyA);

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

    // ---- eyes: glossy black ovals, square window highlight ----
    vec4 eye = uEye[i];
    float open = max(0.1, (1.0 - eye.z * 0.9) * (1.0 - eye.w * 0.9));
    for (int sIdx = 0; sIdx < 2; sIdx++){
      float side = sIdx == 0 ? -1.0 : 1.0;
      vec2 ep = q - vec2(side * R * 0.30, eye.x * R);
      float eyeD;
      if (eye.y > 0.4){ // happy arc
        float arc = abs(sdCircle(ep - vec2(0.0, R * 0.06), R * 0.13)) - R * 0.023;
        arc = max(arc, ep.y - R * 0.06);
        eyeD = arc;
      } else {
        eyeD = sdEllipse(ep, vec2(R * 0.085, R * 0.145 * open));
      }
      float eyeA = smoothstep(1.3, -1.3, eyeD);
      layer.rgb = mix(layer.rgb, ink, eyeA);
      layer.a = max(layer.a, eyeA * ent.w);
      if (eye.y <= 0.4){
        vec2 hp = ep - vec2(-R * 0.01, -R * 0.065 * open);
        float hl = sdRoundBox(hp, vec2(R * 0.025, R * 0.025), R * 0.008);
        layer.rgb = mix(layer.rgb, vec3(1.0), smoothstep(1.0, -1.0, hl) * 0.95);
      }
    }
    // smile on plain sphere
    if (fid < 0.5){
      float smile = abs(sdCircle(q - vec2(0.0, R * 0.12), R * 0.16)) - R * 0.023;
      smile = max(smile, -(q.y - R * 0.12));
      float smileA = smoothstep(1.3, -1.3, smile);
      layer.rgb = mix(layer.rgb, ink, smileA);
      layer.a = max(layer.a, smileA * ent.w);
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
      "uProfile", "uWord", "uWordBox", "uWordColor", "uWordRot", "uGlyph"]) {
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
    list.forEach((e, i) => {
      ent.set([e.cx, e.cy, e.r, e.alpha], i * 4);
      col.set([e.color[0] / 255, e.color[1] / 255, e.color[2] / 255, e.droplets], i * 4);
      par.set([e.sx, e.sy, e.rot, e.featureScale], i * 4);
      eye.set([e.eyeY, e.happy, e.blink, e.eyeSqueeze], i * 4);
      feat.set([e.feature, e.seed, e.glyph ? glyphs.indexOf(e.glyph) : -1, 0], i * 4);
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
