import { TUNES, SURGES, CALMS, SURGE_MS, CALM_MS, DIAL_MS, LEVELS } from "./radio.ts";

export interface Programme {
  name: string;
  ms: number;
  tune: number;
  bar: number[];
  pos: number[];
  dir: number[];
  held: boolean;
  fresh: boolean;
  sunk: boolean;
  plan: number;
  opening: boolean;
  song: number;
  step: number;
  ended: boolean;
  set: number;
  gap: number;
  lastW: number;
  lastS: number;
  lastC: number;
  sea: number;
  seaLeft: number;
  calms: number;
  dial: boolean;
}

export const CHANNEL = 0, FROND = 1, CANOPY = 2, FLOOR = 3, DUSK = 4, NIGHT = 5;

const ORDER4 = [3, 1, 2, 0];

const PLANS4 = ["mmmm", "mmss", "ssss", "mmmr", "ssmm", "rrrr", "xxxx"];
const PLANS2 = ["mm", "ms", "ss", "mr", "sm", "rr", "xxxx"];

const SONGS = [
  [0, 1, 3, 6, 5, 4],
  [0, 3, 2, 6, 1, 5],
  [0, 1, 6, 3, 2, 4],
];

const OUTRO = 2;

const BRIDGE = 6;
const BRIDGE_BARS = 4;

/** Starts a station with its opening wave. */
export function programme(): Programme {
  const n = TUNES.length;
  const bar: number[] = [], pos: number[] = [], dir: number[] = [];
  for (let i = 0; i < n; i++) {
    bar.push(0);
    pos.push(0);
    dir.push(1);
  }
  return { name: "", ms: 0, tune: -1, bar, pos, dir, held: false, fresh: true, sunk: false, plan: 0, opening: true, song: 0, step: 0, ended: false, set: 0, gap: 1, lastW: 0, lastS: -1, lastC: -1, sea: 1, seaLeft: 4, calms: 1, dial: false };
}

export function tuneOf(layout: string, light: number): number {
  if (layout === "CHANNEL") return light === 0 ? CHANNEL : DUSK;
  if (layout === "FLOOR") return light === 2 ? NIGHT : FLOOR;
  return layout === "FROND" ? FROND : CANOPY;
}

export function levelAt(chords: number, pos: number, slot: number): number {
  let lv = 0;
  for (let k = 0; k < pos; k++) if ((chords === 4 ? ORDER4[k % 4] : chords - 1 - (k % chords)) === slot) lv++;
  return lv;
}

export function tuneTo(p: Programme, tune: number, byWheel: boolean): boolean {
  if (tune === p.tune || tune < 0 || tune >= TUNES.length) return false;
  const first = p.tune < 0;
  p.tune = tune;
  p.bar[tune] = 0;
  p.fresh = true;
  p.sunk = false;
  p.ended = false;
  p.set = TUNES[tune][5];
  if (first) return false;
  p.dial = byWheel;
  p.gap = byWheel ? 0 : 1;
  return byWheel;
}

function drift(p: Programme, rnd: (a: number, b: number) => number): void {
  p.seaLeft -= 1;
  if (p.seaLeft > 0) return;
  p.seaLeft = rnd(4, 8);
  p.sea = p.sea === 1 ? (rnd(0, 1) === 0 ? 0 : 2) : 1;
}

/** Chooses a different wave or calm segment. */
function sea(p: Programme, rnd: (a: number, b: number) => number, wave: boolean): void {
  const n = wave ? SURGES : CALMS;
  let k = rnd(0, n - 1);
  if (k === (wave ? p.lastS : p.lastC)) k = (k + rnd(1, n - 1)) % n;
  if (wave) p.lastS = k;
  else p.lastC = k;
  p.name = (wave ? "surge" : "calm") + (k + 1);
  p.ms = wave ? SURGE_MS : CALM_MS;
}

export function nextClip(p: Programme, rnd: (a: number, b: number) => number, radio: boolean, light: number, guest = 0): void {
  if (!radio || p.tune < 0) {
    const wave = p.calms <= 0;
    if (wave) {
      drift(p, rnd);
      const q = rnd(1, 20);
      p.calms = p.sea === 0 ? (q <= 10 ? 2 : 3) : p.sea === 2 ? (q <= 14 ? 1 : 2) : q <= 7 ? 1 : q <= 16 ? 2 : 3;
    } else p.calms -= 1;
    sea(p, rnd, wave);
    return;
  }
  const i = p.tune;
  const t = TUNES[i];
  if (p.dial) {
    p.dial = false;
    p.name = "dial_" + t[0];
    p.ms = DIAL_MS;
    return;
  }
  if (p.gap > 0) {
    p.gap -= 1;
    if (p.gap > 0) {
      sea(p, rnd, false);
      return;
    }

    let k = 2;
    if (!p.fresh) {
      drift(p, rnd);
      if (p.sea === 1) {
        k = rnd(1, 3);
        if (k === p.lastW) k = 1 + ((k - 1 + rnd(1, 2)) % 3);
      } else {
        const own = p.sea === 0 ? 3 : 1;
        k = p.lastW === own ? 2 : own;
      }
      if (t[11] > 0 && p.sea < 2 && p.lastW !== 4 && rnd(1, t[11]) === 1) k = 4;
    }
    p.lastW = k;
    p.set = t[5];
    p.name = "fm_" + t[0] + "_w" + k;
    p.ms = k === 1 ? t[9] : k >= 3 ? t[10] : t[2];
    return;
  }
  const chords = t[3];
  const slot = p.bar[i];
  if (slot === 0) {

    p.sunk = !p.fresh && !p.sunk && t[8] !== 0 && rnd(0, 2) === 0;

    let plan = 0;
    if (p.fresh) p.step = 0;
    else if (!p.sunk) {
      p.step += 1;
      if (p.step >= SONGS[p.song].length) {

        p.step = 0;
        let k = rnd(0, SONGS.length - 1);
        if (k === p.song) k = (k + 1) % SONGS.length;
        p.song = k;
      }
      plan = SONGS[p.song][p.step];
    }
    p.plan = plan;
    p.opening = p.fresh;
    p.fresh = false;
  }

  const g = p.opening || p.plan === BRIDGE ? 0 : guest;
  const part = g === 1 ? "s" : g === 2 ? "m" : (chords === 4 ? PLANS4 : PLANS2)[p.plan].charAt(slot);
  p.name = "fm_" + t[0] + "_" + slot + (g === 0 && p.sunk && ((t[8] >> slot) & 1) === 1 ? "u" : part === "m" ? LEVELS.charAt(g === 2 ? t[4] - 1 : levelAt(chords, p.pos[i], slot)) : part);
  p.ms = t[2];
  if (slot + 1 < (p.plan === BRIDGE ? BRIDGE_BARS : chords)) p.bar[i] = slot + 1;
  else {

    p.bar[i] = 0;
    p.ended = !p.sunk && p.step === SONGS[p.song].length - 1;
    if (!p.held && rnd(0, 3) === 0) p.held = true;
    else {
      p.held = false;
      let k = p.pos[i] + p.dir[i];
      if (k < 0 || k > chords * (t[4] - 1)) {
        p.dir[i] = -p.dir[i];
        k = p.pos[i] + p.dir[i];
      }
      p.pos[i] = k;
    }
  }
  p.set -= 1;

  if (p.set <= 0) {
    p.gap = rnd(t[6], t[7]) + (i >= DUSK || light === 0 ? 0 : light === 2 ? 1 : rnd(0, 1)) + (p.ended ? OUTRO : 0);
    p.ended = false;
  }
}
