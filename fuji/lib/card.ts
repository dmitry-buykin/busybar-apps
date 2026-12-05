import { MUSIC } from "./music.ts";
import { VIEWS } from "./views.ts";

const NAME_MS = 3000;
const PART_MS = 1000;

function charW(ch: string): number {
  if ("mwMW".indexOf(ch) >= 0) return 6;
  if ("ilI.,:;!'".indexOf(ch) >= 0) return 2;
  if (ch === " ") return 3;
  return ch >= "a" && ch <= "z" ? 4 : 5;
}
function textW(s: string): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) w += charW(s.charAt(i));
  return w;
}

export function splitName(name: string): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of name.split(" ")) {
    const next = line ? line + " " + word : word;
    if (line && textW(next) > 68) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function naturalEnds(parts: string[]): number[] {
  const ends: number[] = [];
  let t = 0;
  if (parts.length === 1) t = NAME_MS;
  for (let i = 0; i < parts.length; i++) {
    if (parts.length > 1) t += i === parts.length - 1 ? 2 * PART_MS : PART_MS;
    ends.push(t);
  }
  return ends;
}

export function naturalMs(name: string): number {
  const ends = naturalEnds(splitName(name));
  return ends[ends.length - 1];
}

export function roundCard(min: number, titles: number, bar: number): number {
  let c = Math.ceil(min / 10) * 10;
  while ((c + titles) % bar) c += 10;
  return c;
}

function playedMs(name: string, min: number): number {
  for (let i = 0; i < VIEWS.length; i++) {
    if (VIEWS[i][0] !== name) continue;
    const p = MUSIC.pieces[i], intro = p ? p["intro"] : undefined;
    return intro && intro.ms > min ? intro.ms : min;
  }
  return min;
}

export function partEnds(parts: string[]): number[] {
  const ends = naturalEnds(parts);
  ends[ends.length - 1] = playedMs(parts.join(" "), ends[ends.length - 1]);
  return ends;
}

export function cardMs(name: string): number {
  return playedMs(name, naturalMs(name));
}
