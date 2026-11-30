import type { BusyInfo } from "./busy";
import { MIN_MIN, MAX_MIN } from "./circuits";

export interface LengthChoice {
  ms: number;
  from: string;
  live: boolean;
}

export function sessionLength(setting: string, busy: BusyInfo, now: number, snapshot = true): LengthChoice {
  const fixed = /^\d+$/.test(setting) ? +setting : 0;
  if ((fixed === 3 || fixed >= 5) && fixed <= MAX_MIN) return { ms: fixed * 60000, from: "from the settings", live: false };
  const max = MAX_MIN * 60000;
  if (snapshot && busy.phase === "rest") {
    const age = busy.paused ? 0 : Math.max(0, now - busy.at);
    const ms = Math.max(0, Math.min(max, busy.leftMs - age));
    return { ms, from: !ms ? "Busy break ended; wheel sets minutes" : busy.paused ? "paused Busy break at launch" : ms < MIN_MIN * 60000 ? "Busy remainder: bell down, breathe" : "left of the Busy break", live: true };
  }
  if (busy.restMs > 0) return { ms: Math.min(max, busy.restMs), from: busy.restMs > max ? "Busy break, 20 min maximum" : "the Busy timer profile", live: false };
  return { ms: 300000, from: busy.type ? "Busy timer has no break" : "Busy timer unread", live: false };
}
