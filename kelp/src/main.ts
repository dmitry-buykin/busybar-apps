import { Painter, runApp, txt, rect, sound, stopSound, terminal, wrapWidth, readSettings, load, save, W, H, type Element, type AppHandle } from "@shared/painter";
import manifest from "./appmeta/manifest.json";
import { TUNES, LEAD_MS } from "../lib/radio";
import { programme, nextClip, tuneOf, tuneTo } from "../lib/programme";

const APP = manifest.id;
const TICK_MS = 250;
const SAVE_KEY = "kelp";
const SAVE_GAP_MS = 300000;
const CARD_MS = 2000;
const BABY_AFTER_MEALS = 5;
const MAX_FOOD = 3;

const DEFAULTS = { sound: true, music: true, auto: "5", light_cues: true };
let settings = DEFAULTS;
let autoMs = 5 * 60000;

// Palette

const ROLES = "abcdefjklmnoprsihSuvtwxyCDEzAFGIJK";
const NR = ROLES.length;
const ROLE_CH = ROLES.split("");
const CODE_ROLE = new Int8Array(128);
for (let i = 0; i < 128; i++) CODE_ROLE[i] = -1;
for (let k = 0; k < NR; k++) CODE_ROLE[ROLES.charCodeAt(k)] = k;
const cc = (s: string) => s.charCodeAt(0);
const FALLBACK: Record<string, string> = { K: "u", J: "w", I: "w", G: "v", F: "E", A: "y", z: "o", E: "r", D: "x", C: "k", y: "x", x: "s", w: "S", t: "u", v: "o", u: "n", S: "a" };

type LightKey = "day" | "dusk" | "night";

const LIGHTS: Record<LightKey, string> = {
  day: "6FD0F0 48B0E4 2E8FD0 1C6DB8 124A8C 0B2E5E 8A8A2A B8A030 FFD23A F0A030 D87818 A85010 FFE98A 0E1A38 1E2E58 5E8F4A 2F7F8A BFEFFF FF5A0A B83A08 FF6A1A E8FAFF 6A7A8A A8B8C8 B89A60 4A5260 2A3040 6A4024 E8D0A8 7A2A8A A02A30 F0B8D8 E8FAFF FFB878",
  dusk: "F0A850 B88050 2E6A96 1E5080 143A66 0C264A 6A6420 9A7A20 F0B030 E08A20 B85A10 7A3808 F8C870 0A1228 162244 4A6A38 2A5A60 FFD090 F04A08 902A06 F05A10 FFE8C8 5A6070 8A8C98 8A7048 363C48 1E2230 4A2C18 C8A888 5A2068 7A2026 D898B0 FFE8C8 F8A060",
  night: "2A4A7A 1E3C68 143058 0E2448 0C1E40 0A1834 2A3014 3A3814 5A5018 5A3A0E 4A2A08 2A1604 2AA898 040A18 0A1430 1A3020 0E2A30 4A6A9A D04808 6A2004 8A3410 9AD8FF 3A4250 5A6474 3A3424 1A1E28 0E1018 2A1A10 6A6050 3A1440 3A1016 4AE0FF 5AF0FF E07838",
};

const pal: string[] = [];
let lightKey: LightKey | "" = "";
function setLight(k: LightKey): void {
  if (k === lightKey) return;
  lightKey = k;
  const p = LIGHTS[k].split(" ");
  for (let i = 0; i < NR; i++) pal[i] = `${ROLE_CH[i]} c #${p[i]}`;
}

const C_a = cc("a");
const C_S = cc("S");
const C_w = cc("w");
const C_p = cc("p");
const C_J = cc("J");
const C_h = cc("h");
const C_s = cc("s");

// Picture model

const SW = 144;
const RW = SW + W;
const FR = W + 1;
const baseA = new Uint8Array(H * RW);
const baseD = new Uint8Array(H * RW);
const fbA = new Uint8Array(H * FR);
const fbD = new Uint8Array(H * W);
for (let y = 0; y < H; y++) fbA[y * FR + W] = 10;

interface Layer {
  start: Uint16Array;
  ys: Uint8Array;
  chs: Uint8Array;
}

const far: Layer = { start: new Uint16Array(SW + 1), ys: new Uint8Array(320), chs: new Uint8Array(320) };
const near: Layer = { start: new Uint16Array(SW + 1), ys: new Uint8Array(576), chs: new Uint8Array(576) };
const layerUsed = new Uint8Array(NR);

let units = 0;
let offN = 0;
let offM = 0;
let offF = 0;
let swayPh = 0;

const SN: number[] = [];
for (let i = 0; i < 64; i++) SN.push(Math.sin((i * Math.PI) / 32));

const sinA = (a: number) => SN[ri(a * 10.1859) & 63];
function bendTable(amp: number): Int8Array {
  const t = new Int8Array(16 * H);
  for (let p = 0; p < 16; p++) for (let y = 0; y < H; y++) t[p * H + y] = Math.round(amp * Math.max(0, 1 - y / 13) * Math.sin((p / 16) * 2 * Math.PI - y * 0.25));
  return t;
}

const BEND_N = bendTable(1.2);
const BEND_M = bendTable(1);
const BEND_F = bendTable(0.6);

function ri(v: number): number {
  return ((v + 1024.5) | 0) - 1024;
}
function cl(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function ab(v: number): number {
  return v < 0 ? -v : v;
}

let seed = 4242;
function rnd(lo: number, hi: number): number {
  seed = (seed * 75 + 74) % 65537;
  return lo + (seed % (hi - lo + 1));
}

const PROF = false;
let pA = 0;
let pB = 0;
let pC = 0;
let pD = 0;
let pN = 0;

type Spr = Int8Array;
let spriteChars = "pwSJha";
function prep(src: string[]): Spr {
  const w = src[0].length;
  let n = 0;
  for (let r = 0; r < src.length; r++) for (let i = 0; i < w; i++) if (src[r].charAt(i) !== ".") n++;
  const s = new Int8Array(4 * n);
  let k = 0;
  for (let r = 0; r < src.length; r++) {
    for (let i = 0; i < w; i++) {
      const ch = src[r].charAt(i);
      if (ch === ".") continue;
      s[k] = r;
      s[n + k] = i;
      s[2 * n + k] = w - 1 - i;
      s[3 * n + k] = cc(ch);
      k++;
      if (spriteChars.indexOf(ch) < 0) spriteChars += ch;
    }
  }
  return s;
}

function spr(s: Spr, x: number, y: number, dir: number, lim: number): void {
  const x0 = ((x + 1024.5) | 0) - 1024;
  const y0 = ((y + 1024.5) | 0) - 1024;
  const n = s.length >> 2;
  const ox = dir > 0 ? n : 2 * n;
  const oc = 3 * n;
  const A = fbA;
  const D = fbD;
  for (let i = 0; i < n; i++) {
    const px = x0 + s[ox + i];
    const py = y0 + s[i];
    if (px < 0 || px > 71 || py < 0 || py > 15) continue;
    if (D[py * 72 + px] < lim) A[py * 73 + px] = s[oc + i];
  }
}

function put(x: number, y: number, code: number, lim: number): void {
  if (x < 0 || x > 71 || y < 0 || y > 15) return;
  if (fbD[y * 72 + x] < lim) fbA[y * 73 + x] = code;
}

type Kind = "shark" | "ray" | "jelly" | "otter" | "seal" | "lion" | "bass";

interface Col {
  x: number;
  z: number;
  lean: number;
  ph: number;
}
interface Rib {
  u0: number;
  v0: number;
  len: number;
  dv: number;
  bend: number;
  w: number;
  ph: number;
  vert: boolean;
}
interface Layout {
  name: string;
  water: number[];
  shaft: number;
  sun: number;
  surface: boolean;
  spread: number;
  cols: Col[];
  ribs: Rib[];
  stipes: number[];
  floor: boolean;
  fy: number[];
  gy: number[];
  kinds: Kind[];
}

const C = (x: number, z: number, lean: number, ph: number): Col => ({ x, z, lean, ph });
const R = (u0: number, v0: number, len: number, dv: number, bend: number, w: number, ph: number, vert: boolean): Rib => ({ u0, v0, len, dv, bend, w, ph, vert });

const CHANNEL: Layout = {
  name: "CHANNEL",
  water: [2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 8, 9, 9, 10, 10, 11],
  shaft: 13,
  sun: 40,
  surface: true,
  spread: 0,
  cols: [
    C(32, 0, 1, 0.3), C(44, 0, 1, 2.1), C(96, 0, 1, 1.3), C(118, 0, 1, 4.1),
    C(21, 1, 2, 1.0), C(55, 1, 2, 3.3), C(84, 1, 2, 2.0), C(130, 1, 2, 0.2),
    C(10, 2, 3, 0.5), C(64, 2, 3, 2.6), C(106, 2, 3, 3.9),
    C(3, 3, 2, 1.7), C(80, 3, 2, 3.2),
  ],
  ribs: [],
  stipes: [],
  floor: false,
  fy: [2, 12],
  gy: [1, 10],
  kinds: ["shark", "jelly", "seal", "lion", "bass", "otter"],
};

const FROND: Layout = {
  name: "FROND",
  water: [3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 8, 8, 8, 9, 9, 10],
  shaft: 12,
  sun: 20,
  surface: false,
  spread: 0,
  cols: [C(6, 0, 1, 1.2), C(46, 0, 1, 3.1), C(88, 0, 1, 0.7), C(15, 1, 2, 0.4), C(22, 1, 2, 2.2), C(70, 1, 2, 1.5), C(118, 1, 2, 3.5), C(30, 2, 3, 0.9), C(100, 2, 3, 2.7)],
  ribs: [
    R(69, 11, -34, -0.22, -3, 2.6, 0.0, false), R(69, 4, -24, -0.1, -2, 2.0, 1.9, false), R(17, 52, -13, -0.7, -2, 2.3, 3.3, true),
    R(17, 116, -10, 0.5, 2, 2.2, 4.6, true), R(140, 8, -22, -0.15, -2, 2.2, 2.4, false),
  ],
  stipes: [70, 141],
  floor: false,
  fy: [1, 13],
  gy: [2, 10],
  kinds: ["seal", "lion", "bass", "jelly"],
};

const CANOPY: Layout = {
  name: "CANOPY",
  water: [0, 1, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10],
  shaft: 14,
  sun: 36,
  surface: true,
  spread: 5,
  cols: [C(34, 0, 0, 0.2), C(106, 0, 0, 1.9), C(22, 1, -5, 1.1), C(50, 1, 5, 3.0), C(92, 1, -4, 0.8), C(124, 1, 4, 2.2), C(10, 2, -8, 0.6), C(62, 2, 8, 2.4), C(100, 2, -6, 4.0), C(76, 3, 3, 1.4)],
  ribs: [],
  stipes: [],
  floor: false,
  fy: [1, 10],
  gy: [3, 10],
  kinds: ["otter", "seal", "lion", "jelly"],
};

const FLOOR: Layout = {
  name: "FLOOR",
  water: [5, 6, 6, 7, 7, 8, 8, 8, 9, 9, 10, 10, 10, 11, 11, 12],
  shaft: 11,
  sun: -1,
  surface: false,
  spread: 0,
  cols: [C(30, 0, 1, 0.5), C(86, 0, 1, 2.0), C(19, 1, 2, 1.4), C(55, 1, 2, 3.6), C(112, 1, 2, 2.3), C(8, 2, 3, 0.8), C(40, 2, 3, 2.9), C(68, 2, 3, 4.2), C(98, 2, 3, 1.1), C(126, 2, 3, 3.3), C(84, 3, 2, 2.6)],
  ribs: [],
  stipes: [],
  floor: true,
  fy: [1, 8],
  gy: [3, 6],
  kinds: ["shark", "ray", "bass", "seal"],
};

interface Shot {
  name: string;
  layout: Layout | null;
  light: LightKey | null;
}
const SHOTS: Shot[] = [
  { name: "AUTO", layout: null, light: null },
  { name: "CHANNEL", layout: CHANNEL, light: "day" },
  { name: "FROND", layout: FROND, light: "day" },
  { name: "CANOPY", layout: CANOPY, light: "day" },
  { name: "FLOOR", layout: FLOOR, light: "day" },
  { name: "DUSK", layout: CHANNEL, light: "dusk" },
  { name: "NIGHT", layout: FLOOR, light: "night" },
];
const AUTO_LAYOUTS = [CHANNEL, FROND, CANOPY, FLOOR];

let shotIdx = 0;
let autoIdx = 0;
let autoAt = 0;
let layout: Layout = CHANNEL;
let wanted: Layout = CHANNEL;
let wantedLight: LightKey = "day";
let wantedLabel = "DAY";
let builtKey = "";
let sceneReceipt: Element[] = [];
let buildAt = -1;
let lightLabel = "DAY";

function readShot(): void {
  const s = SHOTS[shotIdx];
  let k: LightKey = s.light || "day";
  let label = k.toUpperCase();
  if (!s.light) {
    const h = new Date().getHours();
    if (h >= 21 || h < 5) k = "night";
    else if (h < 7 || h >= 17) k = "dusk";
    else k = "day";
    label = k === "dusk" && h < 12 ? "DAWN" : k.toUpperCase();
  }
  wantedLight = k;
  wantedLabel = label;
  wanted = s.layout || AUTO_LAYOUTS[autoIdx % AUTO_LAYOUTS.length];
  const key = wanted.name + wantedLight;
  const needsBuild = key !== builtKey || (buildDirty && key !== buildingKey);
  if (needsBuild && (buildStep < 0 || key !== buildingKey) && buildAt < 0) buildAt = tick + 1;
}

let bStride = SW;

function bset(x: number, y: number, code: number, d: number): void {
  x = ri(x) % SW;
  if (x < 0) x += SW;
  y = ri(y);
  if (y >= 0 && y < H) {
    const i = y * bStride + x;
    baseA[i] = code;
    baseD[i] = d;
  }
}

const floorTop = new Uint8Array(SW);
function buildFloorLine(L: Layout): void {

  for (let x = 0; x < SW; x++) floorTop[x] = L.floor ? 12 + ri(SN[ri(x * 3.1111) & 63] * 0.9 + SN[ri(x * 0.8889 + 10.19) & 63] * 1.1) : H;
}

const LV = [cc("S"), cc("a"), cc("b"), cc("c"), cc("d"), cc("e"), cc("f")];

function buildWater(L: Layout, night: boolean, y0: number, y1: number): void {
  const A = baseA;
  const Dd = baseD;
  const lv = LV;
  for (let y = y0; y < y1; y++) {
    const wq = L.water[y];
    for (let x = 0; x < SW; x++) {
      let q = wq;
      if (!night && y < L.shaft) {
        let u = (x + y * 0.6 + 4) % 24;
        if (u < 0) u += 24;
        let a = u < 3 ? (y < 6 ? 3 : 2) : u < 5 ? 1 : 0;
        let u2 = (x - y * 0.3 + 9) % 36;
        if (u2 < 0) u2 += 36;
        if (u2 < 1.6) a += 1;
        if (y > L.shaft - 4 && a > 1) a = 1;
        q -= a;
      }
      if (L.sun >= 0 && !night) {
        let dx = x - L.sun;
        if (dx < 0) dx = -dx;
        if (dx > 36) dx = dx > 108 ? 144 - dx : 72 - dx < 0 ? dx - 72 : 72 - dx;
        const d = dx * 0.5 + y * 1.2;
        if (d < 5) q -= d < 2 ? 3 : 2;
      }
      if (q < 0) q = 0;
      const lvl = q >> 1;
      A[y * RW + x] = lv[(q & 1) === 1 && ((x + y) & 1) === 1 ? (lvl < 6 ? lvl + 1 : 6) : lvl];
      Dd[y * RW + x] = 0;
    }
  }
}

interface KP {
  w: number;
  blen: number;
  gap: number;
  lit: number[];
  body: number[];
  dark: number[];
  float: boolean;
}
const codes = (s: string) => [cc(s.charAt(0)), cc(s.charAt(1)), cc(s.charAt(2))];
const KL: KP[] = [
  { w: 1, blen: 1, gap: 3, lit: codes("hhh"), body: codes("hhh"), dark: codes("hhh"), float: false },
  { w: 2, blen: 1, gap: 3, lit: codes("kii"), body: codes("iii"), dark: codes("hhh"), float: false },
  { w: 3, blen: 3, gap: 2, lit: codes("llk"), body: codes("kkj"), dark: codes("jjo"), float: true },
  { w: 4, blen: 4, gap: 2, lit: codes("lmm"), body: codes("mnn"), dark: codes("noo"), float: true },
];
const C_l = cc("l");
const C_m = cc("m");
const C_n = cc("n");
const C_o = cc("o");

function buildColumn(c: Col, L: Layout): void {
  const P = KL[c.z];
  const bottom = L.floor && c.z === 2 ? floorTop[ri(c.x) % SW] : H;
  const s = ab(ri(c.x * 3)) + 7;
  for (let y = 0; y < bottom; y++) {
    const h = (bottom - y) / 16;
    const band = y < 5 ? 0 : y < 10 ? 1 : 2;
    const left = ri(c.x + c.lean * h + sinA(c.ph + y * 0.4) * 0.7) - (P.w >> 1);
    const lit = P.lit[band];
    const body = P.body[band];
    const dark = P.dark[band];
    for (let i = 0; i < P.w; i++) {
      let ch = i === 0 ? lit : i === P.w - 1 ? dark : body;
      if (P.w >= 3 && (y + i + s) % 5 === 0) ch = i === P.w - 1 ? body : lit;
      bset(left + i, y, ch, 2);
    }
    if (P.float && (y + s) % 4 === 1) bset((y + s) % 8 === 1 ? left - 1 : left + P.w, y, C_p, 2);
    if ((y + s) % P.gap !== 0) continue;
    const side = (((y + s) / P.gap) | 0) % 2 === 0 ? 1 : -1;
    const ex = side > 0 ? left + P.w - 1 : left;
    let blen = P.blen;
    let droop = 0.5;
    if (L.spread && y < 5) {
      blen += ri(L.spread * (5 - y) * 0.4);
      droop = 0.12;
    }
    for (let k = 1; k <= blen; k++) {
      const by = y + ri(k * droop);
      bset(ex + side * k, by, k === 1 && band === 0 ? lit : k === blen ? dark : body, 2);
      if (P.w >= 3 && k < blen) bset(ex + side * k, by + 1, dark, 2);
    }
  }
  if (L.floor && c.z === 2) {

    const x = ri(c.x);
    for (let i = -2; i <= 2; i++) bset(x + i, bottom, (i & 1) === 0 ? C_o : C_n, 2);
    bset(x - 1, bottom - 1, C_o, 2);
    bset(x + 1, bottom - 1, C_o, 2);
  }
}

function buildRibbon(r: Rib): void {
  const n = ab(r.len);
  const s = r.len > 0 ? 1 : -1;
  const ph = ri(r.ph);
  const ph3 = ri(r.ph * 3);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const u = r.u0 + s * k;
    const c = r.v0 + r.dv * k + r.bend * t * t + sinA(r.ph - k * 0.2) * (0.3 + 1.8 * t);
    const hw = r.w * (1 - 0.6 * t) + 0.35;
    const lo = ri(c - hw);
    const hi = ri(c + hw);
    for (let v = lo; v <= hi; v++) {
      let ch = C_n;
      if (v === lo) ch = (k + ph) % 6 < 2 && t < 0.7 ? C_l : C_m;
      else if (v === hi) {
        if ((k & 1) === 1) continue;
        ch = C_o;
      } else if ((k * 2 + v * 3 + ph3) % 11 === 0) ch = C_o;
      else if (v === lo + 1 && k % 4 === 1) ch = C_m;
      if (r.vert) bset(v, u, ch, 3);
      else bset(u, v, ch, 3);
    }
  }

  const fv = ri(r.v0);
  for (let i = 0; i <= 1; i++)
    for (let j = 0; j <= 1; j++) {
      const ch = i === 1 && j === 0 ? C_w : C_p;
      if (r.vert) bset(fv + j, r.u0 + i * s, ch, 3);
      else bset(r.u0 + i * s, fv + j, ch, 3);
    }
}

const URCHINS = [15, 26, 60, 92, 121];
const STARS = [33, 104];
const NESTS = [46, 136];
const C_C = cc("C");
const C_D = cc("D");
const C_E = cc("E");
const C_F = cc("F");
const C_G = cc("G");
const C_I = cc("I");
const C_t = cc("t");

function buildFloor(): void {
  for (let x = 0; x < SW; x++) {
    const t = floorTop[x];
    for (let y = t; y < H; y++) {
      let ch = C_D;
      if (y === t) ch = x % 13 < 6 ? C_C : C_D;
      else if ((x * 3 + y * 5) % 11 < 3 || y === H - 1) ch = C_E;
      else if (y >= 14 && x % 13 < 5) ch = C_C;
      bset(x, y, ch, 2);
    }
  }
  for (let i = 0; i < URCHINS.length; i++) {
    const ux = URCHINS[i];
    const t = floorTop[ux];
    bset(ux - 1, t - 1, C_F, 2);
    bset(ux, t - 1, C_F, 2);
    bset(ux + 1, t - 1, C_F, 2);
    bset(ux, t - 2, C_F, 2);
    bset(ux - 2, t - 2, C_I, 2);
    bset(ux + 2, t - 2, C_I, 2);
    bset(ux, t - 3, C_I, 2);
  }
  for (let k = 0; k < STARS.length; k++) {
    const sx = STARS[k];
    const st = floorTop[sx];
    for (let i = -2; i <= 2; i++) bset(sx + i, st, C_t, 2);
    bset(sx, st - 1, C_t, 2);
  }

  for (let k = 0; k < NESTS.length; k++) {
    for (let x = NESTS[k]; x < NESTS[k] + 7; x++) {
      const t = floorTop[x % SW];
      bset(x, t - 1, C_G, 2);
      if (x % 2 === 0) bset(x, t - 2, C_G, 2);
    }
  }
}

function clearScratch(): void {
  baseA.fill(0, 0, SW * H);
  bStride = SW;
}

function extract(Ly: Layer): void {
  const A = baseA;
  const st = Ly.start;
  const ys = Ly.ys;
  const chs = Ly.chs;
  const cap = ys.length;
  const used = layerUsed;
  let n = 0;
  for (let x = 0; x < SW; x++) {
    st[x] = n;
    for (let y = 0; y < H; y++) {
      const ch = A[y * SW + x];
      if (!ch || n >= cap) continue;
      ys[n] = y;
      chs[n] = ch;
      n++;
      used[CODE_ROLE[ch]] = 1;
    }
  }
  st[SW] = n;
}

const BUILD_STEPS = 5;
let buildStep = -1;
let bL: Layout = CHANNEL;
let bNight = false;
let bLight: LightKey = "day";
let bLabel = "DAY";
let buildingKey = "";
let buildDirty = false;
let buildError = false;

function startBuild(): void {
  bL = wanted;
  bLight = wantedLight;
  bLabel = wantedLabel;
  bNight = bLight === "night";
  buildingKey = bL.name + bLight;
  buildDirty = true;
  buildError = false;
  buildAt = -1;
  buildStep = 0;
}

const bandFlags = [new Uint8Array(NR), new Uint8Array(NR), new Uint8Array(NR), new Uint8Array(NR)];
const bandCand: number[][] = [[], [], [], []];
const moverUsed = new Uint8Array(NR);

function buildPhase(): void {
  try {
    buildPhaseStep();
  } catch (err) {
    buildStep = -1;
    buildDirty = true;
    buildError = true;
    buildAt = tick + 4;
    console.error(`kelp: scene build failed; retrying: ${String(err)}`);
    panelNow = true;
  }
}

function buildPhaseStep(): void {
  const L = bL;
  const s = buildStep;
  buildStep = s + 1 < BUILD_STEPS ? s + 1 : -1;
  if (s === 0) {

    buildFloorLine(L);
    layerUsed.fill(0);
    clearScratch();
    for (let i = 0; i < L.cols.length; i++) if (L.cols[i].z < 2) buildColumn(L.cols[i], L);
    extract(far);
  } else if (s === 1) {

    clearScratch();
    for (let i = 0; i < L.cols.length; i++) if (L.cols[i].z === 3) buildColumn(L.cols[i], L);
    for (let k = 0; k < L.stipes.length; k++) for (let y = 0; y < H; y++) bset(L.stipes[k] + ri(sinA(y * 0.2) * 0.6), y, y % 4 === 1 ? C_l : C_m, 3);
    for (let i = 0; i < L.ribs.length; i++) buildRibbon(L.ribs[i]);
    extract(near);
  } else if (s === 2) {
    buildWater(L, bNight, 0, 8);
  } else if (s === 3) {
    buildWater(L, bNight, 8, H);
    bStride = RW;
    if (L.floor) buildFloor();
  } else {
    bStride = RW;
    for (let i = 0; i < L.cols.length; i++) if (L.cols[i].z === 2) buildColumn(L.cols[i], L);

    for (let y = 0; y < H; y++) {
      const r = y * RW;
      baseA.copyWithin(r + SW, r, r + W);
      baseD.copyWithin(r + SW, r, r + W);
    }

    for (let b = 0; b < 4; b++) {
      const f = bandFlags[b];
      for (let k = 0; k < NR; k++) f[k] = layerUsed[k] | moverUsed[k];
      const A = baseA;
      for (let i = b * 4 * RW; i < (b * 4 + 4) * RW; i++) f[CODE_ROLE[A[i]]] = 1;
      const list = bandCand[b];
      list.length = 0;
      for (let k = 0; k < NR; k++) if (f[k]) list.push(k);
    }
    layout = L;
    setLight(bLight);
    lightLabel = bLabel;
    builtKey = buildingKey;
    sceneReceipt = [rect(`scene_${builtKey}`, 0, 0, 1, 1, "#00000000", 0)];
    buildDirty = false;
    buildError = false;
    fish.y = cl(fish.y, L.gy[0], L.gy[1]);
    leg = null;
  }
}

const GARIBALDI = ["...vvv...", "u.uuuKKK.", "uuuuuuuwu", "u.uuuuuu.", "...uuu..."];
const GARIBALDI_FLIP = GARIBALDI.slice().reverse();
const FW = 9;
const FH = 5;
const JUVENILE = ["..uu..", "ueuuvu", "uuueu.", "..uu.."];
const FISH_S = ["..r.", "srrr", "..r."];
const FISH_M = ["s.rrr.", ".rrrrr", "s.rrr."];
const SENORITA = ["vttt"];
const SHARK = ["........xx........", "x....xExxxExxxEx..", "xxxxxxxxxxxxxxxrxx", "x....yyyyyyyyyyxx.", ".........x....x..."];
const RAY_UP = ["....EEEE.....", "xxEEEEEEEEEr.", "......EEE...."];
const RAY_DOWN = [".............", "xxEEEEEEEEEr.", "....EEEEEE..."];
const JELLY_OPEN = [".www.", "wIwIw", "y.y.y", ".y.y.", "y...y"];
const JELLY_SHUT = ["..w..", ".www.", "wIwIw", ".y.y.", ".y.y."];
const OTTER_BACK = [".AA....A.A..", "ArAAzzzzzzzz", ".AAzzzzzzzzz", "....EEEEEEE."];
const OTTER_SWIM = ["..zzzzzz...", "zzzzzzzzzAA", "z.z...zzArA"];
const SEAL = ["...xxyxxxyxx.", "xx.xxxxxxxxxr", "x...yyyyyyyy."];
const LION = ["..........zz..", "z...zzzzzzzzrz", "zzzzzzzzzzzzz.", "z......oo....."];
const BASS = ["x..xExxx.", ".xxxxxxxr", "x..xxEx.."];
const SP = {
  gar: prep(GARIBALDI),
  garFlip: prep(GARIBALDI_FLIP),
  baby: prep(JUVENILE),
  fishS: prep(FISH_S),
  fishM: prep(FISH_M),
  sen: prep(SENORITA),
  shark: prep(SHARK),
  rayUp: prep(RAY_UP),
  rayDown: prep(RAY_DOWN),
  jellyOpen: prep(JELLY_OPEN),
  jellyShut: prep(JELLY_SHUT),
  otterBack: prep(OTTER_BACK),
  otterSwim: prep(OTTER_SWIM),
  seal: prep(SEAL),
  lion: prep(LION),
  bass: prep(BASS),
};
for (let i = 0; i < spriteChars.length; i++) moverUsed[CODE_ROLE[spriteChars.charCodeAt(i)]] = 1;
const VW: Record<Kind, number> = { shark: 18, ray: 13, jelly: 5, otter: 12, seal: 13, lion: 14, bass: 9 };

const FACTS: Record<string, string> = {
  GARIBALDI: "State marine fish of California. Males farm a nest of red algae.",
  JUVENILE: "Young Garibaldi wear bright blue spots that fade as they grow.",
  "GIANT KELP": "Gas floats lift its blades to the light. Grows up to 60 cm a day.",
  BLACKSMITH: "A dark damselfish. Schools hang in the open water picking plankton.",
  SCHOOL: "A school turns as one: each fish follows its nearest neighbours.",
  SENORITA: "A slender wrasse that cleans parasites off other fish.",
  "PURPLE URCHIN": "Grazes on kelp. Sea otters keep its numbers in check.",
  "SEA OTTER": "Densest fur of any animal. Dives to the floor for urchins.",
  "LEOPARD SHARK": "Harmless to people. Hunts crabs, clams and worms near the bottom.",
  "BAT RAY": "Flaps its wings to dig clams out of sand, then crushes them.",
  "MOON JELLY": "No brain, no heart. The four rings in its bell are gonads.",
  "HARBOR SEAL": "Spotted coat. Hunts fish and squid between the kelp stalks.",
  "SEA LION": "Steers with its front flippers and can swim about 30 km/h.",
  "KELP BASS": "An ambush hunter of the forest that can live more than 30 years.",
};
const KIND_NAME: Record<Kind, string> = { shark: "LEOPARD SHARK", ray: "BAT RAY", jelly: "MOON JELLY", otter: "SEA OTTER", seal: "HARBOR SEAL", lion: "SEA LION", bass: "KELP BASS" };
const RESIDENT_TICKS = 80;

// State

interface Fish {
  x: number;
  y: number;
  dir: number;
  behind: boolean;
}
interface Leg {
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  n: number;
  k: number;
}
interface SFish {
  x: number;
  y: number;
  d: number;
  dir: number;
  sp: number;
  ph: number;
  turnAt: number;
}
interface Visitor {
  on: boolean;
  kind: Kind;
  x: number;
  y: number;
  y0: number;
  dir: number;
  age: number;
}
interface Pellet {
  on: boolean;
  x: number;
  y: number;
  age: number;
}

let tick = 0;
const fish: Fish = { x: 10, y: 4, dir: 1, behind: false };
let lastNow = 0;
let leg: Leg | null = null;
let hover = 0;
let baby: Fish | null = null;
const food: Pellet[] = [];
for (let i = 0; i < MAX_FOOD; i++) food.push({ on: false, x: 0, y: 0, age: 0 });
let meals = 0;
let seen = 0;
let flipTicks = 0;
let schoolDir = 1;
let turnShown = 0;
let juvShown = 0;

const SCHOOL_DEPTH = [0, 0, 0, 1, 1, 1, 2, 2];
const school: SFish[] = [];
const sen = { x: 20, y: 6, dir: 1 };
const SNOW = 6;
const snowX = new Float32Array(SNOW);
const snowY = new Float32Array(SNOW);
const bubX = new Int8Array(4);
const bubY = new Int8Array(4);
const wakeX = new Int8Array(4);
const wakeY = new Int8Array(4);
const wakeA = new Int8Array(4);
const visitors: Visitor[] = [];
for (let i = 0; i < 2; i++) visitors.push({ on: false, kind: "bass", x: 0, y: 0, y0: 0, dir: 1, age: 0 });
let visitorIn = 0;
let lastKind = "";
let turnIn = 0;
const totals = { fed: 0, seen: 0 };
let savedAt = -SAVE_GAP_MS;
let dirty = false;
let saveShotAt = -1;
let card: { text: string; sub: string; until: number } | null = null;

const DIAL_LAG_MS = 150;
let muted = false;
let nextAt = 0;
const radio = programme();
let radioReady = false;
let radioLight = 0;
let wheelTurned = false;
let playingUntil = 0;

let app: AppHandle | null = null;
let waiting = false;
let eager = false;
let lastOut: Element[] | null = null;
const EARLY_MS = 15;
const MOVED_EARLY_MS = 40;
const soundOn = () => settings.sound && !muted;
const radioOn = () => settings.music !== false;
const lightNo = () => (lightKey === "night" ? 2 : lightKey === "dusk" ? 1 : 0);
const sceneHeading = () => `${shotIdx === 0 ? "AUTO " : ""}${layout.name} ${lightLabel}`;

function acceptScene(elements: Element[], at: number): void {
  if (!elements.length || buildDirty || buildAt >= 0) return;
  radioReady = true;
  radioLight = lightNo();
  const dial = tuneTo(radio, tuneOf(layout.name, radioLight), wheelTurned && radioOn() && soundOn());
  wheelTurned = false;
  if (dial) {
    syncDeadlines(at);
    nextAt = at + DIAL_LAG_MS;
  }
}

function hush(): void {
  radio.dial = false;
  wheelTurned = false;
  if (Date.now() < playingUntil - 150) stopSound(APP);
  playingUntil = 0;
}

function persist(force: boolean): void {
  if (!force && (!dirty || Date.now() - savedAt < SAVE_GAP_MS)) return;
  save(SAVE_KEY, { fed: totals.fed, seen: totals.seen, shot: shotIdx, muted });
  savedAt = Date.now();
  dirty = false;
  saveShotAt = -1;
}

const FISH_SP = [0.06, 0.11, 0.17];
function placeFish(f: SFish, edge: boolean): void {
  f.dir = schoolDir;
  f.y = rnd(layout.fy[0], layout.fy[1] - f.d);
  f.x = edge ? (f.dir > 0 ? -7 - rnd(0, 16) : W + rnd(0, 16)) : rnd(0, W - 1);
  f.sp = FISH_SP[f.d] * (0.8 + rnd(0, 8) * 0.05);
  f.ph = rnd(0, 63);
  f.turnAt = 0;
}

function say(text: string, sub = ""): void {
  card = { text, sub, until: Date.now() + CARD_MS };
}

function fishY(): number {
  const bob = flipTicks > 0 || foodCount() ? 0 : SN[(tick * 2) & 63] * 0.6;
  return cl(ri(fish.y + bob), 0, H - FH);
}

function drawSchool(d: number, lim: number): void {
  const S = school;
  const n = S.length;
  const t = tick >> 1;
  const T = SN;
  const sp = d === 1 ? SP.fishS : SP.fishM;
  for (let i = 0; i < n; i++) {
    const f = S[i];
    if (f.d !== d) continue;
    const y = f.y + T[(t + f.ph) & 63] * 0.6;
    if (d === 0) put(ri(f.x), ri(y), C_s, lim);
    else spr(sp, f.x, y - 1, f.dir, lim);
  }
}

function visitorSprite(v: Visitor): Spr {
  if (v.kind === "shark") return SP.shark;
  if (v.kind === "ray") return (tick >> 3) & 1 ? SP.rayUp : SP.rayDown;
  if (v.kind === "jelly") return ((tick + v.y0 * 4) >> 3) & 1 ? SP.jellyOpen : SP.jellyShut;
  if (v.kind === "otter") return v.y < 0.5 ? SP.otterBack : SP.otterSwim;
  if (v.kind === "seal") return SP.seal;
  if (v.kind === "lion") return SP.lion;
  return SP.bass;
}

function drawLayer(Ly: Layer, off: number, bend: Int8Array, bo: number, dep: number, onWater: boolean): void {
  const start = Ly.start;
  const ys = Ly.ys;
  const chs = Ly.chs;
  const A = fbA;
  const D = fbD;
  for (let j = -2; j < 74; j++) {
    let sx = off + j;
    if (sx >= 144) sx -= 144;
    else if (sx < 0) sx += 144;
    const end = start[sx + 1];
    for (let e = start[sx]; e < end; e++) {
      const y = ys[e];
      const x = j + bend[bo + y];
      if (x < 0 || x > 71) continue;
      const di = y * 72 + x;
      if (onWater && D[di] !== 0) continue;
      A[y * 73 + x] = chs[e];
      D[di] = dep;
    }
  }
}

const PLANKTON = [5, 3, 22, 2, 38, 11, 52, 8, 60, 5, 27, 12];

function compose(): void {
  const L = layout;
  const night = lightKey === "night";
  const t = tick;

  const bm = BEND_M;
  const bo = swayPh * 16;
  const om = offM;
  for (let y = 0; y < 16; y++) {
    let o = om + bm[bo + y];
    if (o < 0) o += 144;
    else if (o >= 144) o -= 144;
    const s = y * RW + o;
    fbA.set(baseA.subarray(s, s + 72), y * 73);
    fbD.set(baseD.subarray(s, s + 72), y * 72);
  }
  if (L.surface) {

    for (let i = 0; i < 4; i++) {
      const x = (i * 18 + (t >> 2) + (i & 1) * 7) % 72;
      if (fbD[x] === 0) fbA[x] = night ? C_a : i === 0 ? C_w : C_S;
    }
  }
  drawSchool(0, 1);
  drawLayer(far, offF, BEND_F, ((swayPh + 5) & 15) * 16, 1, true);
  drawLayer(near, offN, BEND_N, swayPh * 16, 3, false);
  drawSchool(1, 2);
  for (let i = 0; i < 2; i++) {
    const v = visitors[i];
    if (!v.on) continue;
    const dir = v.kind === "otter" && v.y < 0.5 ? -v.dir : v.kind === "jelly" ? 1 : v.dir;
    spr(visitorSprite(v), v.x, v.y, dir, v.kind === "jelly" || v.kind === "ray" ? 2 : 3);
  }
  spr(SP.sen, sen.x, sen.y, sen.dir, 2);
  drawSchool(2, 3);
  if (night) {

    for (let i = 0; i < 12; i += 2) {
      const k = ((t >> 3) + i * 2) % 9;
      if (k < 2) put(PLANKTON[i], PLANKTON[i + 1], k === 0 ? C_J : C_p, 3);
    }
    for (let i = 0; i < 4; i++) if (wakeA[i] < 5) put(wakeX[i], wakeY[i], wakeA[i] < 3 ? C_J : C_p, 3);
  }
  const lim = fish.behind ? 2 : 3;
  if (baby) spr(SP.baby, baby.x, baby.y, baby.dir, lim);
  spr(flipTicks > 0 && flipTicks % 4 >= 2 ? SP.garFlip : SP.gar, fish.x, fishY(), fish.dir, lim);
  const snowCh = night ? C_h : C_S;
  for (let i = 0; i < SNOW; i++) put(snowX[i] | 0, snowY[i] | 0, snowCh, 3);
  for (let i = 0; i < MAX_FOOD; i++) if (food[i].on) put(ri(food[i].x), ri(food[i].y), C_p, 9);
  for (let i = 0; i < 4; i++) if (bubY[i] < 16) put(bubX[i] + ((bubY[i] >> 1) & 1), bubY[i], C_w, 9);
}

const fromCodes = String.fromCharCode as (...codes: number[]) => string;

function band(i: number): string {
  const off = i * 4 * FR;
  const s = fromCodes.apply(null, fbA.subarray(off, off + 4 * FR - 1) as unknown as number[]);
  const cand = bandCand[i];
  const RC = ROLE_CH;
  const P = pal;
  const parts: string[] = [""];
  for (let j = 0; j < cand.length; j++) {
    const k = cand[j];
    if (s.indexOf(RC[k]) >= 0) parts.push(P[k]);
  }
  const n = parts.length - 1;
  if (n > 32) return exactBand(i);
  parts[0] = "! XPM2\n72 4 " + n + " 1";
  parts.push(s);
  return parts.join("\n");
}

function exactBand(i: number): string {
  const off = i * 4 * FR;
  const end = off + 4 * FR - 1;
  for (;;) {
    const s = fromCodes.apply(null, fbA.subarray(off, end) as unknown as number[]);
    const used: string[] = [];
    let last = -1;
    for (let k = 0; k < NR; k++) {
      if (s.indexOf(ROLE_CH[k]) >= 0) {
        used.push(pal[k]);
        last = k;
      }
    }
    const fb = last >= 0 ? FALLBACK[ROLE_CH[last]] : undefined;
    if (used.length <= 32 || !fb) return `! XPM2\n72 4 ${used.length} 1\n${used.join("\n")}\n${s}`;
    const from = ROLES.charCodeAt(last);
    const to = cc(fb);
    for (let j = off; j < end; j++) if (fbA[j] === from) fbA[j] = to;
  }
}

const bandEl: Element[] = [];
for (let i = 0; i < 4; i++) bandEl.push({ id: `fb${i}`, type: "xpmbitmap", x: 0, y: i * 4, data: "", z_index: 1 } as Element);

const DIM_ON = rect("dim", 0, 0, W, H, "#000000B8", 8);
const DIM_OFF = rect("dim", 0, 0, W, H, "#00000000", 8);
let cardText = "AUTO";
let cardSub = "AUTO";

function frame(): Element[] {
  if (waiting && !eager && lastOut) return lastOut;
  const t0 = PROF ? Date.now() : 0;
  const els = bandEl as (Element & { data: string })[];
  const frozen = buildDirty && els[0].data !== "";
  if (buildDirty && !els[0].data) {
    return [txt("build_wait", W / 2, 3, "RETRY", "small", "#FFFFFFFF", "top_mid"), ...terminal({
      title: "KELP LOFI", big: "RETRYING SCENE", lines: ["The last build failed; retrying.", "WHEEL shot  OK/START feed"], keys: "BACK leave", keysFont: "small",
    })];
  }
  if (!frozen) compose();
  const t1 = PROF ? Date.now() : 0;
  if (!frozen) for (let i = 0; i < 4; i++) els[i].data = band(i);
  const out: Element[] = [els[0], els[1], els[2], els[3], ...sceneReceipt];

  if (card) {
    cardText = card.text;
    if (card.sub) cardSub = card.sub;
  }
  const two = !!card && !!card.sub;
  out.push(card ? DIM_ON : DIM_OFF);
  out.push(txt("card", W / 2, two ? -1 : 2, cardText, "bold", card ? "#FFFFFFFF" : "#FFFFFF00", "top_mid", 9));
  out.push(txt("card2", W / 2, 8, cardSub, "small", two ? "#B0B8C0FF" : "#B0B8C000", "top_mid", 9));
  const panel = backPanel();
  for (let i = 0; i < panel.length; i++) out.push(panel[i]);
  if (PROF) {
    pB += t1 - t0;
    pC += Date.now() - t1;
  }
  lastOut = out;
  return out;
}

function subject(): string {
  for (let i = 0; i < 2; i++) if (visitors[i].on) return KIND_NAME[visitors[i].kind];
  if (juvShown > 0) return "JUVENILE";
  if (turnShown > 0) return "SCHOOL";
  const n = 4 + (layout.floor ? 1 : 0) + (baby ? 1 : 0);
  const k = ((tick / RESIDENT_TICKS) | 0) % n;
  if (k < 4) return ["GARIBALDI", "GIANT KELP", "BLACKSMITH", "SENORITA"][k];
  return k === 4 && layout.floor ? "PURPLE URCHIN" : "JUVENILE";
}

let panel: Element[] = [];
let panelKey = "";
let panelAt = -99;
let panelNow = true;
function backPanel(): Element[] {
  if (!panelNow && tick - panelAt < 4) return panel;
  panelNow = false;
  panelAt = tick;
  const name = subject();
  const right = buildDirty ? (buildError ? "RETRYING" : "BUILDING") : sceneHeading();
  const tune = buildDirty ? radio.tune : tuneOf(layout.name, lightNo());
  const key = `${name}|${meals}|${seen}|${totals.fed}|${totals.seen}|${right}|${soundOn()}|${settings.sound}|${tune}`;
  if (key === panelKey) return panel;
  panelKey = key;
  const fact = wrapWidth(FACTS[name], 144, "small");
  const count = (n: number) => n >= 1e6 ? `${Math.floor(n / 1e6)}m` : n >= 1e3 ? `${Math.floor(n / 1e3)}k` : String(n);
  const audio = !settings.sound ? "OFF settings" : muted ? "MUTED" : radioOn() && tune >= 0 ? `FM ${TUNES[tune][1]}` : "ON";
  const lines = [fact[0] || "", fact[1] || "", `FED ${count(meals)}/${count(totals.fed)} SEEN ${count(seen)}/${count(totals.seen)}`, `WHEEL shot BACK leave ${audio}`];
  panel = terminal({
    title: "KELP LOFI",
    right,
    big: name === "SCHOOL" ? "BLACKSMITH" : name,
    lines,
    bright: 2,
    keys: settings.sound ? `OK/START feed HOLD START ${muted ? "sound" : "mute"}` : "OK/START feed BACK leave",
    keysFont: "small",
  });
  return panel;
}

// Sound

function ambient(): void {
  if (!radioReady || !soundOn()) return;
  const now = Date.now();
  if (nextAt === 0 || nextAt - now > 10000) nextAt = now + 1500;
  if (now < nextAt - (waiting ? MOVED_EARLY_MS : EARLY_MS)) return;
  waiting = false;

  let guest = visitors[0].on || visitors[1].on ? 1 : 0;
  if (guest === 0) for (let k = 0; k < MAX_FOOD; k++) if (food[k].on) guest = 2;
  nextClip(radio, rnd, radioOn(), radioLight, guest);
  sound(APP, radio.name, { priority: 0 });
  playingUntil = now + radio.ms;
  nextAt = now + radio.ms - LEAD_MS;
}

function alignTick(): void {
  if (!app) return;
  const r = nextAt - Date.now();
  waiting = radioReady && soundOn() && r > EARLY_MS && r < TICK_MS + 20;
  app.setTick(waiting ? r : TICK_MS);
}

function spawnVisitor(): void {
  const L = layout;
  let kind = L.kinds[rnd(0, L.kinds.length - 1)];
  if (kind === lastKind) kind = L.kinds[(L.kinds.indexOf(kind) + 1) % L.kinds.length];
  if (lightKey === "night" && rnd(0, 1)) kind = "jelly";
  lastKind = kind;
  const dir = rnd(0, 1) ? 1 : -1;
  const a = visitors[0];
  const b = visitors[1];
  a.on = true;
  a.kind = kind;
  a.dir = dir;
  a.age = 0;
  b.on = false;
  if (kind === "jelly") {

    a.x = rnd(18, 30);
    a.y = H;
    a.y0 = 0;
    b.on = true;
    b.kind = kind;
    b.dir = dir;
    b.age = 0;
    b.x = rnd(38, 50);
    b.y = H + 6;
    b.y0 = 2;
  } else {
    let y = rnd(3, 8);
    if (kind === "shark") y = L.floor ? 6 : rnd(6, 9);
    else if (kind === "ray") y = L.floor ? 8 : 11;
    else if (kind === "otter") y = 0;
    else if (kind === "bass") y = rnd(4, 9);
    a.x = dir > 0 ? -VW[kind] : W;
    a.y = y;
    a.y0 = y;
  }
  seen += 1;
  totals.seen += 1;
  dirty = true;
  panelNow = true;
}

const SPEED: Record<Kind, number> = { shark: 0.6, ray: 0.45, jelly: 0, otter: 0.5, seal: 0.8, lion: 1.1, bass: 0.35 };

function moveVisitors(): void {
  const V = visitors;
  if (!V[0].on && !V[1].on) {
    if (--visitorIn <= 0) spawnVisitor();
    return;
  }
  const T = SN;
  let gone = true;
  for (let i = 0; i < 2; i++) {
    const v = V[i];
    if (!v.on) continue;
    v.age += 1;
    if (v.kind === "jelly") {
      v.y -= 0.15;
      v.x += T[((v.age >> 2) + v.y0 * 8) & 63] * 0.04;
      if (v.y > -6) gone = false;
      continue;
    }
    v.x += v.dir * SPEED[v.kind];
    if (v.kind === "seal") v.y = v.y0 + T[(v.age * 2) & 63] * 2;
    else if (v.kind === "lion") v.y = cl(v.y0 + T[((v.age * 3) >> 1) & 63] * 4, 0, 11);
    else if (v.kind === "otter") {

      const from = v.dir > 0 ? v.x + 12 : W - v.x;
      const p = (from - 26) / 34;
      v.y = p > 0 && p < 1 ? ri(T[(p * 32) | 0] * 9) : 0;
      if (v.y > 1 && v.age % 3 === 0) addBubble(ri(v.dir > 0 ? v.x : v.x + 11), v.y);
    }
    if (v.x > -VW[v.kind] - 1 && v.x < W + 1) gone = false;
  }
  if (gone) {
    V[0].on = false;
    V[1].on = false;
    visitorIn = rnd(120, 300);
    panelNow = true;
  }
}

function addBubble(x: number, y: number): void {
  for (let i = 0; i < 4; i++) {
    if (bubY[i] >= H) {
      bubX[i] = x;
      bubY[i] = y;
      return;
    }
  }
}

function moveSchool(): void {
  const S = school;
  const n = S.length;
  if (--turnIn <= 0) {

    schoolDir = -schoolDir;
    for (let i = 0; i < n; i++) {
      const lead = schoolDir < 0 ? S[i].x : W - S[i].x;
      S[i].turnAt = tick + 1 + ((cl(W - lead, 0, W) / 8) | 0);
    }
    turnShown = 40;
    turnIn = rnd(120, 220);
    panelNow = true;
  }
  if (turnShown > 0 && --turnShown === 0) panelNow = true;
  if (juvShown > 0 && --juvShown === 0) panelNow = true;
  const t = tick;
  const sd = schoolDir;
  const target = nearestFood(36);
  for (let i = 0; i < n; i++) {
    const f = S[i];
    if (f.turnAt && t >= f.turnAt) {
      f.dir = sd;
      f.turnAt = 0;
    }
    if (target && f.d > 0 && ab(f.x - target.x) < 18) {

      f.x += cl(target.x - f.x - 2, -0.3, 0.3);
      f.y += cl(target.y - f.y, -0.15, 0.15);
      f.dir = target.x > f.x + 2 ? 1 : target.x < f.x - 2 ? -1 : f.dir;
    } else f.x += f.dir * f.sp;
    if (f.x < -32 || f.x > 104 || (f.dir > 0 && f.x > 74) || (f.dir < 0 && f.x < -8)) placeFish(f, true);
  }
}

function moveSenorita(): void {

  const dart = (tick + 7) % 32 < 4;
  sen.x += sen.dir * (dart ? 0.5 : 0.08);
  sen.y = cl(sen.y + SN[((tick >> 1) + 21) & 63] * 0.05, 1, H - 3);
  if (rnd(1, 160) === 1) sen.dir = -sen.dir;
  if (sen.x < -6 || sen.x > W + 2) {
    sen.dir = rnd(0, 1) ? 1 : -1;
    sen.x = sen.dir > 0 ? -4 : W;
    sen.y = rnd(layout.fy[0] + 1, layout.fy[1]);
  }
}

function newLeg(): void {
  const L = layout;
  const mid = fish.x + FW / 2;
  let x1: number;
  const r = rnd(1, 6);
  if (r === 1) x1 = cl(fish.x + rnd(-6, 6), 0, W - FW);
  else if (r <= 3) x1 = mid < W / 2 ? W + 2 : -FW - 2;
  else x1 = mid < W / 2 ? rnd(W / 2, W - FW) : rnd(0, W / 2 - FW);
  let y1 = fish.y;
  for (let tries = 0; tries < 8 && ab(y1 - fish.y) < 2; tries++) y1 = rnd(L.gy[0], L.gy[1]);
  const dx = x1 - fish.x;
  const dy = y1 - fish.y;
  const nx = ab(dx) / 0.6;
  const ny = ab(dy) / 0.3;
  const n = ((nx > ny ? nx : ny) | 0) + 1;
  leg = { x0: fish.x, y0: fish.y, dx, dy, n: n < 6 ? 6 : n, k: 0 };
  if (ab(dx) >= 3) fish.dir = dx > 0 ? 1 : -1;
  fish.behind = rnd(1, 3) === 1;
}

function wander(): void {
  if (hover > 0) {
    hover -= 1;
    return;
  }
  if (!leg) newLeg();
  const l = leg as Leg;
  l.k += 1;
  const t = l.k / l.n;
  const e = t * t * (3 - 2 * t);
  fish.x = l.x0 + l.dx * e;
  fish.y = l.y0 + l.dy * e;
  if (l.k >= l.n) {
    leg = null;
    if (fish.x > W || fish.x < -FW) {

      fish.x = fish.x > W ? -FW - 1 : W + 1;
      fish.y = rnd(layout.gy[0], layout.gy[1]);
      if (baby) {
        baby.x = fish.x;
        baby.y = cl(fish.y + 1, 0, H - 4);
      }
    } else if (rnd(1, 4) === 1) hover = rnd(6, 16);
  }
}

function swimToward(f: Fish, tx: number, ty: number, speed: number): void {
  const dx = tx - f.x;
  const dy = ty - f.y;
  if (dx > 0.5 || dx < -0.5) {
    f.x += cl(dx, -speed, speed);
    f.dir = dx > 0 ? 1 : -1;
  }
  if (dy > 0.5 || dy < -0.5) f.y += cl(dy, -speed * 0.6, speed * 0.6);
}

function foodCount(): number {
  let n = 0;
  for (let i = 0; i < MAX_FOOD; i++) if (food[i].on) n++;
  return n;
}

function nearestFood(range = 999): Pellet | null {
  let best: Pellet | null = null;
  let bd = range;
  const mx = fish.x + FW / 2;
  for (let i = 0; i < MAX_FOOD; i++) {
    const p = food[i];
    if (!p.on) continue;
    const d = ab(p.x - mx);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function dropFood(): void {
  let slot = food[0];
  for (let i = 0; i < MAX_FOOD; i++) {
    if (!food[i].on) {
      slot = food[i];
      break;
    }
    if (food[i].age > slot.age) slot = food[i];
  }
  slot.on = true;
  slot.x = rnd(12, W - 12);
  slot.y = 0;
  slot.age = 0;
  fish.behind = false;
}

function syncDeadlines(now: number): void {
  if (now < lastNow) {
    autoAt += now - lastNow;
    if (card) card.until += now - lastNow;
    if (nextAt) nextAt += now - lastNow;
    if (playingUntil) playingUntil += now - lastNow;
    savedAt += now - lastNow;
    if (saveShotAt >= 0) saveShotAt += now - lastNow;
    lastNow = now;
  }
}

function step(): void {
  const t0 = PROF ? Date.now() : 0;
  ambient();
  tick += 1;
  if (buildAt >= 0 && tick >= buildAt) startBuild();
  if (buildStep >= 0) {
    buildPhase();
    if (buildStep < 0) panelNow = true;
  }
  const now = Date.now();
  syncDeadlines(now);

  let du = (now - lastNow) / 250;
  lastNow = now;
  if (!(du >= 1)) du = 1;
  else if (du > 4) du = 4;
  const u = units + du;
  units = u;
  offN = ((u * 0.3) | 0) % 144;
  offM = ((u * 0.12) | 0) % 144;
  offF = ((u * 0.05) | 0) % 144;
  swayPh = ((u / 3) | 0) & 15;
  if (shotIdx === 0 && now >= autoAt) {
    const passed = Math.floor((now - autoAt) / autoMs) + 1;
    autoIdx = (autoIdx + passed) % AUTO_LAYOUTS.length;
    autoAt += passed * autoMs;
    wheelTurned = false;
    readShot();
  } else if (tick % 24 === 0) readShot();
  if (saveShotAt >= 0 && now >= saveShotAt) persist(true);

  const floorY = layout.floor ? 11 : H - 2;
  for (let i = 0; i < MAX_FOOD; i++) {
    const p = food[i];
    if (!p.on) continue;
    if (p.y < floorY) p.y += 0.5;
    if (++p.age > 160) p.on = false;
  }

  const before = ri(fish.x);
  const target = nearestFood();
  if (flipTicks > 0) flipTicks -= 1;
  else if (target) {
    leg = null;
    hover = 0;
    const fromLeft = fish.x + FW / 2 < target.x;
    const tx = fromLeft ? target.x - FW : target.x + 1;
    swimToward(fish, tx, target.y - 2, 1.4);
    if (ab(fish.x - tx) <= 1.4) fish.dir = fromLeft ? 1 : -1;
    const mouthX = fish.dir > 0 ? fish.x + FW : fish.x - 1;
    if (ab(mouthX - target.x) <= 1.5 && ab(fish.y + 2 - target.y) <= 2.5) {
      addBubble(cl(ri(target.x), 1, W - 2), ri(target.y) - 1);
      target.on = false;
      meals += 1;
      totals.fed += 1;
      dirty = true;
      panelNow = true;
      if (meals === BABY_AFTER_MEALS && !baby) {
        baby = { x: fish.x, y: cl(fish.y + 2, 0, H - 4), dir: fish.dir, behind: false };
        juvShown = 80;
        if (settings.light_cues) painter.led("#FF6A1A");
        persist(true);
      } else if (meals % 3 === 0 && !foodCount()) flipTicks = 8;
    }
  } else wander();
  fish.x = target ? cl(fish.x, 0, W - FW) : cl(fish.x, -FW - 2, W + 2);
  fish.y = cl(fish.y, 0, H - FH);

  if (baby) {
    swimToward(baby, fish.dir > 0 ? fish.x - 7 : fish.x + FW + 1, fish.y + 1 + SN[(tick * 2) & 63] * 1.0, 1.0);
    baby.x = cl(baby.x, -8, W + 2);
    baby.y = cl(baby.y, 0, H - 4);
  }

  for (let i = 0; i < 4; i++) if (wakeA[i] < 5) wakeA[i] += 1;
  if (lightKey === "night" && (tick & 1) === 0 && ri(fish.x) !== before) {
    for (let i = 0; i < 4; i++) {
      if (wakeA[i] < 5) continue;
      wakeX[i] = cl(ri(fish.dir > 0 ? fish.x - 1 : fish.x + FW), 0, W - 1);
      wakeY[i] = fishY() + rnd(1, 3);
      wakeA[i] = 0;
      break;
    }
  }

  moveSchool();
  moveSenorita();
  moveVisitors();

  for (let i = 0; i < SNOW; i++) {
    snowX[i] += 0.05;
    snowY[i] += 0.03;
    if (snowX[i] >= 72 || snowY[i] >= 16) {
      snowX[i] = rnd(0, 62);
      snowY[i] = rnd(-2, 4);
    }
  }
  for (let i = 0; i < 4; i++) {
    if (bubY[i] < 16) bubY[i] -= 1;
    if (bubY[i] < 0) bubY[i] = 16;
  }

  if (tick % 47 === 0) addBubble(rnd(2, W - 3), H - 3);

  if (card && now >= card.until) card = null;
  if (dirty) persist(false);
  if (PROF) {
    pA += Date.now() - t0;
    pN += 1;
    if (pN >= 20) {
      const f = (v: number) => (v / pN).toFixed(1);
      console.error(`kelp prof: tick ${f(pA)} compose ${f(pB)} bands+back ${f(pC)} draw ${f(pD)} ms avg over ${pN}`);
      pA = pB = pC = pD = pN = 0;
    }
  }

  ambient();
  alignTick();
}

class KelpPainter extends Painter {

  snapshot(): Element[] {
    const marker = sceneReceipt[0];
    return marker && this.hasElement(marker.id) ? sceneReceipt : [];
  }

  draw(elements: Element[]): void {
    if (waiting && !eager) return;
    eager = false;
    const t = PROF ? Date.now() : 0;
    super.draw(elements);
    if (PROF) pD += Date.now() - t;
  }
}

const painter = new KelpPainter(APP, {
  hold: true,
  onAccepted: acceptScene,
  onInvalidated: () => { radioReady = false; },
});

function main(): void {
  seed = (Date.now() % 65000) + 1;
  const minutes = Number(settings.auto);

  autoMs = (minutes === 1 || minutes === 10 ? minutes : 5) * 60000;
  const saved = load(SAVE_KEY, { fed: 0, seen: 0, shot: 0, muted: false });
  const count = (v: unknown) => typeof v === "number" && v > 0 && v < 1e9 ? Math.floor(v) : 0;
  totals.fed = count(saved.fed);
  totals.seen = count(saved.seen);
  if (typeof saved.shot === "number" && saved.shot >= 0 && saved.shot < SHOTS.length) shotIdx = Math.floor(saved.shot);
  muted = saved.muted === true;
  autoAt = Date.now() + autoMs;
  readShot();
  startBuild();
  while (buildStep >= 0) buildPhase();
  for (let i = 0; i < SCHOOL_DEPTH.length; i++) {
    const f: SFish = { x: 0, y: 0, d: SCHOOL_DEPTH[i], dir: 1, sp: 0, ph: 0, turnAt: 0 };
    placeFish(f, false);
    school.push(f);
  }
  sen.x = rnd(5, 60);
  sen.y = rnd(3, 10);
  for (let i = 0; i < SNOW; i++) {
    snowX[i] = rnd(0, W - 1);
    snowY[i] = rnd(0, H - 1);
  }
  for (let i = 0; i < 4; i++) {
    bubY[i] = H;
    wakeA[i] = 9;
  }
  visitorIn = rnd(80, 140);
  turnIn = rnd(120, 220);
  lastNow = Date.now();

  app = runApp({
    app: APP,
    tickMs: TICK_MS,
    painter,
    drawOnInput: true,
    frame,
    tick: step,
    onExit: () => {
      persist(true);
      hush();
    },
    input: (e) => {
      syncDeadlines(Date.now());
      panelNow = true;
      eager = true;
      if (e.key === "encoder") {
        shotIdx = (shotIdx + (e.delta > 0 ? 1 : SHOTS.length - 1)) % SHOTS.length;
        if (shotIdx === 0) autoAt = Date.now() + autoMs;
        readShot();
        radio.dial = false;
        wheelTurned = soundOn() && radioOn();

        const fixed = SHOTS[shotIdx];
        const tune = fixed.layout && fixed.light && radioOn() && soundOn() ? TUNES[tuneOf(fixed.layout.name, fixed.light === "night" ? 2 : fixed.light === "dusk" ? 1 : 0)][1] : "";
        say(fixed.name, shotIdx === 0 ? `EVERY ${autoMs / 60000} MIN` : tune);
        if (!visitors[0].on && visitorIn > 48) visitorIn = rnd(24, 48);
        saveShotAt = Date.now() + 10000;
        return;
      }
      if (e.key !== "ok" && e.key !== "start") return;
      if (e.action === "short") dropFood();
      else if (e.action === "long" && e.key === "start") {
        if (!settings.sound) {
          say("SOUND OFF", "IN SETTINGS");
          return;
        }
        muted = !muted;
        if (muted) hush();
        else nextAt = Date.now() + 250;
        say(muted ? "SOUND OFF" : "SOUND ON");
        persist(true);
      }
    },
  });
}

readSettings(APP, DEFAULTS).then((s) => {
  settings = s;
  main();
});
