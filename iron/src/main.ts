import { Painter, runApp, back, anim, countdown, segs, deferSound, stopSound, txt, terminal, textWidth, readSettings, load, save, today, shade, c, clamp, grey, NEON, type Element } from "@shared/painter";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const TICK_MS = 1000;
const BIAS = 60;
const GUARD_MS = 1000;
const READY_MS = 5000;
const WARM_REST = 60;
const OK_GUARD_MS = 1000;
const NOTE_MS = 2000;
const GAP_MS = 15000;
const STORE = "iron";

const DEFAULTS = { sound: true, count_beeps: true, light_cues: true, heads_up: true };
let settings = DEFAULTS;

const painter = new Painter(APP, { hold: true });

type Kind = "sets" | "pairs" | "lifts" | "reps" | "intervals" | "every" | "emomReps" | "rest" | "warm" | "minutes" | "work" | "off" | "rounds";
type Plan = Partial<Record<Kind, number>>;

const SPEC: Record<Kind, number[]> = {
  sets: [0, 10, 1],
  pairs: [0, 10, 1],
  lifts: [0, 8, 1],
  reps: [0, 20, 1],
  intervals: [1, 60, 1],
  every: [30, 180, 15],
  emomReps: [0, 30, 1],
  rest: [30, 300, 15],
  warm: [0, 5, 1],
  minutes: [1, 60, 1],
  work: [5, 60, 5, 180, 15],
  off: [5, 60, 5, 180, 15],
  rounds: [1, 30, 1],
};

function values(kind: Kind): number[] {
  const r = SPEC[kind];
  const out: number[] = [];
  for (let k = 1, v = r[0]; k < r.length; v = r[k] + r[k + 3], k += 2) for (; v <= r[k]; v += r[k + 1]) out.push(v);
  return out;
}

interface Program {
  name: string;
  about: string;
  steps: Kind[];
  def: Plan;
  superset?: boolean;
  emom?: boolean;
  tabata?: boolean;
  amrap?: boolean;
}

const PROGRAMS: Program[] = [
  { name: "CLASSIC", about: "general strength, 3 sets a lift", steps: ["sets", "lifts", "rest", "warm"], def: { sets: 3, lifts: 4, rest: 150, warm: 1 } },
  { name: "HEAVY", about: "open heavy sets, long rests", steps: ["sets", "lifts", "rest", "warm"], def: { sets: 0, lifts: 3, rest: 180, warm: 2 } },
  { name: "5X5", about: "strength: sets of 5, ramp up first", steps: ["sets", "lifts", "reps", "rest", "warm"], def: { sets: 5, lifts: 3, reps: 5, rest: 180, warm: 2 } },
  { name: "EXPRESS", about: "a short session, short rests", steps: ["sets", "lifts", "rest", "warm"], def: { sets: 3, lifts: 3, rest: 90, warm: 1 } },
  { name: "PUMP", about: "volume: sets of 10, 90 s rests", steps: ["sets", "lifts", "reps", "rest", "warm"], def: { sets: 4, lifts: 4, reps: 10, rest: 90, warm: 1 } },
  { name: "SUPERSET", about: "A then B back to back, then rest", steps: ["pairs", "lifts", "rest", "warm"], def: { pairs: 3, lifts: 3, rest: 90, warm: 0 }, superset: true },
  { name: "EMOM", about: "a set at the top of every interval", steps: ["intervals", "every", "emomReps"], def: { intervals: 20, every: 60, emomReps: 0 }, emom: true },
  { name: "TABATA", about: "all out, a short rest, in rounds", steps: ["work", "off", "rounds"], def: { work: 20, off: 10, rounds: 8 }, tabata: true },
  { name: "AMRAP", about: "as many rounds as fit in the time", steps: ["minutes"], def: { minutes: 12 }, amrap: true },
];

const OLD_STEPS: Record<string, string> = {
  CLASSIC: "sets rest", HEAVY: "sets rest", "5X5": "sets reps rest", EXPRESS: "sets rest", PUMP: "sets reps rest",
  SUPERSET: "pairs rest", EMOM: "intervals emomReps", TABATA: "work off rounds", AMRAP: "minutes",
};

const WORK = NEON.mint;
const REST = NEON.cyan;
const HOT = NEON.magenta;
const WHITE = c(NEON.white);
const GRAY = c("#A0A0A0");
const X0 = 17;

type Mode = "list" | "setup" | "ready" | "lift" | "rest" | "done";

let mode: Mode = "list";
let prog = 0;
let stepIdx = 0;
let plan: Plan[] = [];
let restSec = 150;
let restLen = 0;
let paused = false;
let clockMs = 0;
let lastReal = 0;
let sessionWall = 0;
let phaseStart = 0;
let liftStart = 0;
let restStart = 0;
let restEnd = 0;
let readyEnd = 0;
let restTotal = 0;
let restCount = 0;
let restIsWork = false;
let sets = 0;
let warmDone = 0;
let warmTotal = 0;
let sideB = false;
let rounds = 0;
let emomDone = -1;
let lastMinute = 0;
let lastTabataRound = 0;
let skippedTabataWork = 0;
let hasWork = false;
let launchParent: "list" | "setup" = "list";
let lastWork = true;
let completed = false;
let sessionSec = 0;
let doneAt = 0;
let doneClock = 0;
let lastBeep = "";
let headsKey = -1;
let amrapMinute = 0;
let amrapHalf = false;
let amrapLast = false;
let okGuard = 0;
let noteL1 = "";
let noteL2 = "";
let noteUntil = 0;
let app: ReturnType<typeof runApp> | null = null;

interface Snap {
  mode: Mode; sets: number; warmDone: number; warmTotal: number; sideB: boolean; liftStart: number; restStart: number; restEnd: number;
  restLen: number; restTotal: number; restCount: number; rounds: number; emomDone: number; phaseStart: number; skipped: number;
  lastWork: boolean; lastTabataRound: number; setsToday: number; day: string;
}
let undoSnap: Snap | null = null;

interface Rec { k: string; l: number; t: number; b: number }

const stats = load(STORE, { prog: 0, plan: {} as Record<string, unknown>, rest: [] as unknown[], sessions: 0, day: "", setsToday: 0, week: 0, weekOf: "", rec: {} as Record<string, Rec> });

const P = (): Program => PROGRAMS[prog];
const timed = (p: Program) => !!(p.emom || p.tabata || p.amrap);
const two = (n: number) => (n < 10 ? "0" : "") + n;
const mmss = (s: number) => `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`;
const clock2 = (s: number) => `${two(Math.floor(s / 60))}:${two(Math.floor(s % 60))}`;

const long = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(Math.floor(s % 60))}` : mmss(s));
const secs = (ms: number) => Math.max(0, Math.ceil(ms / 1000 - 0.001));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "S"}`;

function val(p: Program, kind: Kind): number {
  return plan[PROGRAMS.indexOf(p)][kind] ?? 0;
}
const setsPerLift = (p: Program) => (p.superset ? val(p, "pairs") : val(p, "sets"));
const repsOf = (p: Program) => (p.emom ? val(p, "emomReps") : val(p, "reps"));
const tabataOf = (p: Program) => ({ work: val(p, "work"), off: val(p, "off"), rounds: val(p, "rounds") });

const tabataSec = (p: Program) => {
  const tb = tabataOf(p);
  return tb.rounds * (tb.work + tb.off) - tb.off;
};

const totalMin = (p: Program) => (p.tabata ? tabataSec(p) / 60 : p.emom ? (val(p, "intervals") * val(p, "every")) / 60 : val(p, "minutes"));

const everyMs = (p: Program) => val(p, "every") * 1000;
const emomUnit = (p: Program) => (val(p, "every") === 60 ? "MIN" : "RNDS");

const emomName = (every: number) => (every === 60 ? "EMOM" : every % 60 === 0 ? `E${every / 60}MOM` : `E${every}S`);

const title = (p: Program) => (p.name === "5X5" && val(p, "sets") && val(p, "reps") ? `${val(p, "sets")}X${val(p, "reps")}` : p.name);

const stepsOf = (p: Program): Kind[] => p.steps.filter((k) => k !== "lifts" || setsPerLift(p) > 0);

const planned = (p: Program) => (setsPerLift(p) ? setsPerLift(p) * val(p, "lifts") : 0);

function monday(): string {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return `${m.getFullYear()}-${two(m.getMonth() + 1)}-${two(m.getDate())}`;
}
const setsToday = () => (stats.day === today() ? stats.setsToday : 0);
const weekNow = () => (stats.weekOf === monday() ? stats.week : 0);

function planKey(p: Program): string {
  if (p.tabata) return `${val(p, "work")}/${val(p, "off")}x${val(p, "rounds")}`;
  if (p.emom) return `E${val(p, "every")}x${val(p, "intervals")}`;
  if (p.amrap) return `A${val(p, "minutes")}`;
  return `${setsPerLift(p)}x${val(p, "lifts")}x${val(p, "reps")}`;
}

const countOf = (p: Program) => (timed(p) ? rounds : sets);
const recUnit = (p: Program) => (timed(p) ? (p.emom ? emomUnit(p) : "RNDS") : p.superset ? "PAIRS" : "SETS");

function recOf(p: Program): Rec | null {
  const r = stats.rec[p.name];
  return r && r.k === planKey(p) ? r : null;
}
let prevRec: Rec | null = null;

function recLine(p: Program): string {
  const r = recOf(p);
  if (r) return `LAST ${r.l} ${recUnit(p)} ${long(r.t)}  BEST ${r.b}`;
  return stats.rec[p.name] ? "NEW PLAN: NO LAST YET" : "";
}

function compareLine(p: Program): string {
  const n = countOf(p);
  const r = prevRec;
  if (!r) return "FIRST RECORD FOR THIS PLAN";
  if (n > r.b) return `NEW BEST: ${n}, BEST WAS ${r.b}`;
  const d = n - r.l;
  return `LAST ${r.l}, NOW ${n}: ${d > 0 ? "+" : ""}${d}  BEST ${r.b}`;
}

function restoreRecs(): void {
  const raw = stats.rec && typeof stats.rec === "object" && !Array.isArray(stats.rec) ? (stats.rec as Record<string, unknown>) : {};
  const out: Record<string, Rec> = {};
  const n = (v: unknown) => typeof v === "number" && v >= 0 && v < 1e6 && Math.floor(v) === v;
  for (const p of PROGRAMS) {
    const r = raw[p.name] as Partial<Rec> | undefined;
    if (r && typeof r === "object" && typeof r.k === "string" && r.k.length <= 24 && n(r.l) && n(r.t) && n(r.b) && (r.b as number) >= (r.l as number)) {
      out[p.name] = { k: r.k, l: r.l as number, t: r.t as number, b: r.b as number };
    }
  }
  stats.rec = out;
}

function restorePlans(): void {
  const saved = stats.plan && typeof stats.plan === "object" ? stats.plan : {};
  const oldRest = Array.isArray(stats.rest) ? stats.rest : [];
  plan = PROGRAMS.map((p, i) => {
    const raw = (saved as Record<string, unknown>)[p.name];
    const out: Plan = {};
    for (const kind of p.steps) {
      let v: unknown;
      if (Array.isArray(raw)) {
        const k = (OLD_STEPS[p.name] || "").split(" ").indexOf(kind);
        v = k >= 0 ? raw[k] : undefined;
      } else if (raw && typeof raw === "object") {
        v = (raw as Record<string, unknown>)[kind];
        if (v === undefined && kind === "intervals") v = (raw as Record<string, unknown>).minutes;
      }
      if (v === undefined && kind === "rest") v = oldRest[i];
      out[kind] = typeof v === "number" && values(kind).indexOf(v) >= 0 ? v : (p.def[kind] as number);
    }
    return out;
  });
}

function persist(): void {
  stats.prog = prog;
  const p = P();
  if (p.steps.indexOf("rest") >= 0 && (mode === "lift" || mode === "rest" || mode === "done")) plan[prog].rest = restSec;
  const out: Record<string, Plan> = {};
  for (let i = 0; i < PROGRAMS.length; i++) out[PROGRAMS[i].name] = plan[i];
  stats.plan = out;
  stats.rest = [];
  save(STORE, stats);
}

function logSets(n: number): void {
  const d = today();
  if (stats.day !== d) {
    stats.day = d;
    stats.setsToday = 0;
  }
  stats.setsToday += n;
}

function snapshot(): void {
  undoSnap = {
    mode, sets, warmDone, warmTotal, sideB, liftStart, restStart, restEnd, restLen, restTotal, restCount, rounds, emomDone, phaseStart,
    skipped: skippedTabataWork, lastWork, lastTabataRound, setsToday: stats.setsToday, day: stats.day,
  };
}

function restore(u: Snap): void {
  mode = u.mode; sets = u.sets; warmDone = u.warmDone; warmTotal = u.warmTotal; sideB = u.sideB; liftStart = u.liftStart;
  restStart = u.restStart; restEnd = u.restEnd; restLen = u.restLen; restTotal = u.restTotal; restCount = u.restCount;
  rounds = u.rounds; emomDone = u.emomDone; phaseStart = u.phaseStart; skippedTabataWork = u.skipped; lastWork = u.lastWork;
  lastTabataRound = u.lastTabataRound; stats.setsToday = u.setsToday; stats.day = u.day;
}

function say(l1: string, l2 = ""): void {
  noteL1 = l1;
  noteL2 = l2;
  noteUntil = clockMs + NOTE_MS;
}

const warmOf = (p: Program) => val(p, "warm");

const isWarm = (p: Program) => warmDone < warmOf(p) && (setsPerLift(p) ? sets % setsPerLift(p) === 0 : sets === 0);

const liftNo = (p: Program) => (setsPerLift(p) ? Math.floor(sets / setsPerLift(p)) + 1 : 1);

const liftOf = (p: Program) => `LIFT ${liftNo(p)}${val(p, "lifts") ? `/${val(p, "lifts")}` : ""}`;

const lastSet = (p: Program) => planned(p) > 0 && sets === planned(p) - 1 && !isWarm(p);

const firstOfLift = (p: Program) => !isWarm(p) && (setsPerLift(p) ? sets % setsPerLift(p) === 0 : sets === 0) && (sets > 0 || warmOf(p) > 0);

const newLift = (p: Program) => setsPerLift(p) > 0 && sets > 0 && sets % setsPerLift(p) === 0 && warmDone === 0;

function setLabel(p: Program, b = sideB): string {
  const ab = p.superset ? (b ? "B" : "A") : "";
  if (isWarm(p)) return `WARM ${warmDone + 1}${ab}/${warmOf(p)}`;
  const reps = repsOf(p) ? ` x${repsOf(p)}` : "";
  if (p.superset) return `SET ${sets + 1}${ab}${setsPerLift(p) ? ` OF ${setsPerLift(p)}` : ""}${reps}`;
  const spl = setsPerLift(p);
  return spl ? `SET ${(sets % spl) + 1}/${spl}${reps}` : `SET ${sets + 1}${reps}`;
}

function setShort(p: Program, b = sideB): string {
  if (isWarm(p)) return "WARM";
  const spl = setsPerLift(p);
  if (p.superset) return `SET ${(spl ? sets % spl : sets) + 1}${b ? "B" : "A"}`;
  return `SET ${spl ? (sets % spl) + 1 : sets + 1}`;
}

function setUnder(p: Program): string {
  if (isWarm(p)) return `${warmDone + 1}${p.superset ? (sideB ? "B" : "A") : ""} OF ${warmOf(p)}`;
  return setsPerLift(p) ? `OF ${setsPerLift(p)}` : "OPEN";
}

function tabataState() {
  const tb = tabataOf(P());
  const t = (clockMs - phaseStart) / 1000;
  const cycle = tb.work + tb.off;
  const round = Math.floor(t / cycle);
  const inCycle = t - round * cycle;
  const work = inCycle < tb.work;
  return { round: round + 1, work, left: (work ? tb.work : cycle) - inCycle };
}

function emomNow() {
  const t = clockMs - phaseStart;
  const ms = everyMs(P());
  const minute = Math.floor(t / ms);
  return { minute, left: secs(ms - (t - minute * ms)) };
}

const KINDS: Record<Kind, string> = {
  sets: "SETS|sets|sets per lift: OPEN or 1-10",
  pairs: "PAIRS|pairs|A+B pairs per lift: OPEN or 1-10",
  lifts: "LIFTS|lifts|lifts in the session: OPEN or 1-8",
  reps: "REPS|reps|reps per set (a target): OPEN, 1-20",
  intervals: "ROUNDS|rounds|intervals in the session: 1 to 60",
  every: "EVERY|interval|each interval: 0:30 to 3:00 (EMOM 1:00)",
  emomReps: "REPS|reps|reps each interval (a target): OPEN, 1-30",
  rest: "REST|rest|rest between sets: 0:30 to 5:00",
  warm: "WARM|warm|warm-up sets before each lift: 0-5",
  minutes: "MINUTES|min|the session's length: 1 to 60 min",
  work: "WORK|work|each work interval: 0:05 to 3:00",
  off: "REST|rest|each rest interval: 0:05 to 3:00",
  rounds: "ROUNDS|rounds|rounds of work and rest: 1 to 30",
};

const kindText = (kind: Kind, i: number) => KINDS[kind].split("|")[i];

function hint(kind: Kind, v: number, p: Program): string {
  if (kind === "sets" || kind === "pairs") return "PER LIFT";
  if (kind === "lifts") return v ? `${v * setsPerLift(p)} ${p.superset ? "PAIRS" : "SETS"}` : "OPEN";
  if (kind === "reps") return "PER SET";
  if (kind === "intervals") return long(v * val(p, "every"));
  if (kind === "every") return emomName(v);
  if (kind === "emomReps") return val(p, "every") === 60 ? "EACH MIN" : "EACH RND";
  if (kind === "rest") return v < 60 ? "LIGHT" : v < 120 ? "PUMP" : "HEAVY";
  if (kind === "warm") return p.superset ? "PAIRS" : "SETS";
  if (kind === "minutes") return "AMRAP";
  if (kind === "work") return "HARD";
  if (kind === "off") return "EASY";
  return long(tabataSec(p));
}
const isTime = (k: Kind) => k === "rest" || k === "work" || k === "off" || k === "every";
const isOpen = (k: Kind) => k === "sets" || k === "pairs" || k === "lifts" || k === "reps" || k === "emomReps";

const digits = (k: Kind, v: number) => (isTime(k) ? mmss(v) : isOpen(k) && v === 0 ? "--" : String(v));

const words = (k: Kind, v: number) => (isTime(k) ? mmss(v) : isOpen(k) && v === 0 ? "OPEN" : String(v));

function planText(p: Program): string {
  if (p.tabata) {
    const tb = tabataOf(p);
    return `${tb.rounds} x ${mmss(tb.work)} / ${mmss(tb.off)} = ${long(tabataSec(p))}`;
  }
  if (p.emom) return `${val(p, "intervals")} x ${mmss(val(p, "every"))} = ${long(val(p, "intervals") * val(p, "every"))}${repsOf(p) ? `, ${repsOf(p)} REPS EACH` : ""}`;
  if (p.amrap) return `${val(p, "minutes")} MIN, count the rounds`;
  const spl = setsPerLift(p);
  const lifts = val(p, "lifts");
  const each = p.superset ? `${spl} PAIRS` : repsOf(p) ? `${spl}x${repsOf(p)}` : lifts ? String(spl) : `${spl} SETS`;
  const scheme = !spl ? (p.superset ? "OPEN PAIRS" : "OPEN SETS") : lifts ? `${plural(lifts, "LIFT")} x ${each}` : `${each} A LIFT`;
  return `${scheme}, REST ${mmss(val(p, "rest"))}${warmOf(p) ? `, WARM ${warmOf(p)}` : ""}`;
}

const SET_SEC = 45;

function estimate(p: Program): number {
  if (timed(p)) return Math.round(totalMin(p) * 60);
  const n = setsPerLift(p);
  const lifts = val(p, "lifts");
  if (!n || !lifts) return 0;
  const w = warmOf(p);
  const rest = val(p, "rest");
  const set = p.superset ? 2 * SET_SEC : SET_SEC;
  const perLift = (w + n) * set + Math.max(0, w - 1) * Math.min(WARM_REST, rest) + (w ? rest : 0) + (n - 1) * rest;
  return lifts * perLift + (lifts - 1) * rest;
}

function reason(p: Program): string {
  if (p.tabata) {
    const tb = tabataOf(p);
    return tb.work >= 2 * tb.off ? "2:1 WORK IS HARD; BEGIN AT 1:1" : tb.work <= tb.off ? "1:1 OR EASIER: A GOOD START" : "BETWEEN 1:1 AND 2:1 WORK TO REST";
  }
  if (p.emom) return `REPS IN ABOUT ${mmss(Math.round((val(p, "every") * 2) / 3))}, THEN REST`;
  if (p.amrap) {
    const r = recOf(p);
    return r ? `TO BEAT: ${r.l} ROUNDS (BEST ${r.b})` : "A STEADY PACE; OK FOR EVERY ROUND";
  }
  const rest = val(p, "rest");
  const r = mmss(rest);
  const reps = repsOf(p);
  if (reps && reps <= 5) return rest < 120 ? `${r} IS SHORT FOR ${reps} REPS (2-5 MIN)` : `${r} SUITS ${reps} REPS (2-5 MIN)`;
  if (reps && reps <= 12) return rest < 60 ? `${r} IS SHORT FOR ${reps} REPS (1-2 MIN)` : `${r} SUITS ${reps} REPS (1-2 MIN)`;
  if (reps) return rest > 90 ? `${r} IS LONG FOR ${reps} REPS (UNDER 1:30)` : `${r} SUITS ${reps} REPS (UNDER 1:30)`;
  return rest < 60 ? `${r} REST: CONDITIONING PACE` : rest < 120 ? `${r} REST: VOLUME WORK (1-2 MIN)` : `${r} REST: HEAVY WORK (2-5 MIN)`;
}

function estLine(p: Program): string {
  if (p.tabata) {
    const tb = tabataOf(p);
    return `WORK ${long(tb.rounds * tb.work)}  REST ${long((tb.rounds - 1) * tb.off)}`;
  }
  if (timed(p)) return long(estimate(p));
  const e = estimate(p);
  return e ? `EST ${Math.round(e / 60)} MIN` : "OPEN: BACK ENDS IT";
}

function info(p: Program): string {
  if (p.tabata) {
    const tb = tabataOf(p);
    return `${tb.rounds} x ${tb.work}/${tb.off} s`;
  }
  if (p.emom) return `${val(p, "intervals")} x ${mmss(val(p, "every"))}`;
  if (p.amrap) return `${val(p, "minutes")} MIN`;
  const spl = setsPerLift(p);

  const lifts = val(p, "lifts");
  const scheme = !spl ? "OPEN" : p.name === "5X5" && repsOf(p) ? (lifts ? plural(lifts, "LIFT") : "") : repsOf(p) ? `${spl}x${repsOf(p)}` : plural(spl, p.superset ? "PAIR" : "SET");
  return `${scheme}${scheme ? "  " : ""}${mmss(val(p, "rest"))}`;
}

function turn(d: number): boolean {
  const kind = stepsOf(P())[stepIdx];
  const list = values(kind);
  const cur = plan[prog][kind] as number;
  let i = list.indexOf(cur);
  if (i < 0) i = 0;
  const j = clamp(i + d, 0, list.length - 1);
  if (j === i) return false;
  plan[prog][kind] = list[j];
  return true;
}

// Front

type Fig = "rack" | "lift" | "rest" | "plift" | "prest" | "done" | "ended";
const FIG_X = 2;

const lifter = (section: Fig): Element => anim("fig", FIG_X, 0, "lifter.anim", { section, loop: true });

const pose = (resting: boolean): Fig => (paused ? (resting ? "prest" : "plift") : resting ? "rest" : "lift");

const GHOST = 0.36;

function clockRow(text: string, rgb: string, fig: Fig, ghost = GHOST): Element[] {
  if (text.length >= 5) return [segs("num", 1, 2, text, rgb, { ghost })];
  return [segs("num", X0, 2, text, rgb, { ghost }), lifter(fig)];
}

function lines(l1: string, l2: string, l2c = GRAY): Element[] {
  if (noteL1 && !paused && clockMs < noteUntil && (mode === "lift" || mode === "rest")) {
    l1 = noteL1;
    if (noteL2) l2 = noteL2;
  }
  return [txt("l1", 71, 0, l1, "small", WHITE, "top_right"), txt("l2", 71, 7, l2, "small", l2c, "top_right")];
}

const left2 = (s: number) => (s >= 60 ? mmss(s) : String(s));

function restNext(p: Program): string {
  if (lastSet(p)) return "LAST";
  if (newLift(p)) return `LIFT ${liftNo(p)}`;
  return setShort(p, false);
}

function resultLine(p: Program): string {
  if (p.tabata) return `ROUNDS ${rounds}/${val(p, "rounds")}`;
  if (p.emom) return `${emomUnit(p)} ${rounds}/${val(p, "intervals")}`;
  if (p.amrap) return `ROUNDS ${rounds}  ${long(sessionSec)}`;
  const unit = p.superset ? "PAIRS" : "SETS";
  return planned(p) ? `${unit} ${sets}/${planned(p)}` : `${unit} ${sets}  ${long(sessionSec)}`;
}

function front(): Element[] {
  const p = P();
  if (mode === "list") {
    return [txt("name", X0, 0, title(p), "small", WHITE), txt("info", X0, 7, info(p), "small", GRAY), lifter("rack")];
  }
  if (mode === "setup") {
    const kind = stepsOf(p)[stepIdx];
    const v = plan[prog][kind] as number;
    return clockRow(digits(kind, v), NEON.white, "rack", 0).concat(lines(kindText(kind, 0), hint(kind, v, p)));
  }
  if (mode === "done") {
    return [txt("word", X0, -1, completed ? "DONE" : "ENDED", "bold", c(WORK)), txt("stat", X0, 8, resultLine(p), "small", GRAY), lifter(completed ? "done" : "ended")];
  }
  const dim = shade(NEON.white, 0.55);
  if (mode === "ready") {
    return clockRow(String(clamp(secs(readyEnd - clockMs), 0, 9)), paused ? dim : NEON.white, paused ? "plift" : "rack", 0).concat(lines(paused ? "PAUSE" : title(p), "GET READY"));
  }
  if (p.emom) {
    const m = emomNow();
    const resting = emomDone === m.minute;
    const rgb = paused ? dim : m.left <= 3 ? HOT : resting ? REST : WORK;
    const n = val(p, "intervals");
    return clockRow(left2(m.left), rgb, pose(resting)).concat(lines(paused ? "PAUSE" : resting ? "REST" : "WORK", `${Math.min(n, m.minute + 1)}/${n}`));
  }
  if (p.tabata) {
    const s = tabataState();
    const left = secs(s.left * 1000);
    const rgb = paused ? dim : left <= 3 ? HOT : s.work ? WORK : REST;
    const n = val(p, "rounds");
    return clockRow(left2(left), rgb, pose(!s.work)).concat(lines(paused ? "PAUSE" : s.work ? "WORK" : "REST", `${Math.min(s.round, n)}/${n}`));
  }
  if (p.amrap) {
    const left = secs(val(p, "minutes") * 60000 - (clockMs - phaseStart));
    return clockRow(mmss(left), paused ? dim : left <= 3 ? HOT : WORK, pose(false)).concat(lines(paused ? "PAUSE" : "AMRAP", `${rounds} RND${rounds === 1 ? "" : "S"}`));
  }
  if (mode === "rest") {
    const left = secs(restEnd - clockMs);
    return clockRow(mmss(left), paused ? dim : left <= 3 ? HOT : REST, pose(true)).concat(lines(paused ? "PAUSE" : "REST", restNext(p)));
  }
  return clockRow(mmss((clockMs - liftStart) / 1000), paused ? dim : WORK, pose(false)).concat(lines(paused ? "PAUSE" : setShort(p), setUnder(p)));
}

const CLOCK_X = 2 + textWidth("TIME ");
const CLOCK_Y = 57;

function totals(): string {
  const n = setsToday();
  return `TODAY ${n} SET${n === 1 ? "" : "S"}  WEEK ${weekNow()}  ALL ${stats.sessions}`;
}

const undoHint = () => (undoSnap && !paused ? "HOLD OK undo the last OK" : "");

type Term = Parameters<typeof terminal>[0];

function term(o: Term): Element[] {
  o.keysFont = "small";
  return terminal(o);
}

function backPanel(): Element[] {
  const p = P();
  let out: Element[];
  let clock = false;
  const timeLine = () => (paused ? `TIME ${clock2(clockMs / 1000)}` : "TIME");
  if (mode === "list") {
    out = term({
      title: "IRON FIST",
      right: `${prog + 1}/${PROGRAMS.length}`,
      lines: [`> ${title(p)}  ${estLine(p)}`, planText(p), p.about, reason(p), recLine(p), totals()],
      keys: "WHEEL program  OK setup  START go",
    });
  } else if (mode === "setup") {
    const steps = stepsOf(p);
    const kind = steps[stepIdx];
    const word = kindText(kind, 1);
    const v = plan[prog][kind] as number;
    const last = stepIdx === steps.length - 1;
    out = term({
      title: title(p),
      right: `SETUP ${stepIdx + 1}/${steps.length}`,
      big: `${kindText(kind, 0)} ${words(kind, v)}`,
      lines: [`> ${kindText(kind, 2)}`, kind === "warm" ? "lighter ramp sets, 1:00 rests; not counted" : kind === "lifts" ? (v ? "DONE after the last set of the last lift" : "open: BACK ends the session") : reason(p), planText(p), estLine(p)],
      keys: last ? `WHEEL ${word}  OK/START go  BACK back` : `WHEEL ${word}  OK next  START go`,
    });
  } else if (mode === "done") {
    const avg = restCount ? `REST AVG ${mmss(Math.round(restTotal / restCount))}` : "";
    const warm = warmTotal ? `WARM ${warmTotal} not counted` : "";
    const spl = setsPerLift(p);
    const head = timed(p) || !spl ? resultLine(p).split("  ")[0] : `LIFTS ${Math.floor(sets / spl)}${val(p, "lifts") ? `/${val(p, "lifts")}` : ""}  ${resultLine(p)}`;
    out = term({
      title: title(p),
      right: completed ? "COMPLETE" : "ENDED",
      big: `TIME ${long(sessionSec)}`,
      lines: [`> ${head}`, avg && warm ? `${avg}  ${warm}` : avg || warm || planText(p), countOf(p) > 0 ? compareLine(p) : planText(p), totals()],
      keys: "START again  OK list",
    });
  } else if (mode === "ready") {
    clock = !paused;
    out = term({
      title: title(p),
      right: paused ? "PAUSED" : "READY",
      big: `GET READY ${Math.max(1, secs(readyEnd - clockMs))}`,
      lines: [`> ${planText(p)}`, p.about, `BACK ${launchParent === "setup" ? "setup" : "list"}`, timeLine()],
      keys: paused ? "OK/START resume  BACK back" : "START pause  OK skip  BACK back",
    });
  } else {
    clock = !paused;
    const keys = (ok: string) => (paused ? "OK/START resume  BACK end" : `START pause  ${ok ? `OK ${ok}  ` : ""}BACK end`);
    if (p.emom) {
      const m = emomNow();
      const n = val(p, "intervals");
      const round = Math.min(n, m.minute + 1);
      const reps = repsOf(p) ? `  x${repsOf(p)} REPS` : "";
      const unit = emomUnit(p) === "MIN" ? "MIN" : "ROUND";
      const resting = emomDone === m.minute;
      out = term({
        title: emomName(val(p, "every")),
        right: `${round}/${n}`,
        big: paused ? "PAUSED" : `${resting ? "REST" : "WORK"} ${mmss(m.left)}`,
        lines: [`> ${unit} ${round}/${n}  DONE ${m.minute}${reps}`, round < n ? `NEXT ${unit.toLowerCase()} ${round + 1} in ${mmss(m.left)}` : "NEXT the finish", undoHint() || (paused || resting ? "" : "OK when the reps are done: rest"), timeLine()],
        keys: keys(resting ? "" : "reps done"),
      });
    } else if (p.tabata) {
      const tb = tabataOf(p);
      const s = tabataState();
      const round = Math.min(s.round, tb.rounds);
      out = term({
        title: p.name,
        right: `${round}/${tb.rounds}`,
        big: paused ? "PAUSED" : `${s.work ? "WORK" : "REST"} ${mmss(secs(s.left * 1000))}`,
        lines: [`> ROUND ${round}/${tb.rounds}`, s.work ? (round < tb.rounds ? `NEXT rest ${mmss(tb.off)}` : "NEXT the finish") : `NEXT work ${mmss(tb.work)}, round ${round + 1}`, undoHint(), timeLine()],
        keys: keys("next"),
      });
    } else if (p.amrap) {
      const left = secs(val(p, "minutes") * 60000 - (clockMs - phaseStart));
      out = term({
        title: p.name,
        right: `${rounds} RND${rounds === 1 ? "" : "S"}`,
        big: paused ? "PAUSED" : `LEFT ${mmss(left)}`,
        lines: [`> ROUNDS ${rounds}`, "NEXT the finish at 0:00", undoHint(), timeLine()],
        keys: keys("round done"),
      });
    } else {
      const warm = isWarm(p);
      const right = warm ? "WARM-UP" : setsPerLift(p) ? liftOf(p) : "OPEN";
      const unit = p.superset ? "PAIRS" : "SETS";
      const done = planned(p) ? `${unit} ${sets}/${planned(p)}, ${planned(p) - sets} LEFT` : `${unit} ${sets}${warmTotal ? `  WARM ${warmTotal}` : ""}`;
      if (mode === "rest") {
        const left = secs(restEnd - clockMs);
        out = term({
          title: title(p),
          right,
          big: paused ? "PAUSED" : `REST ${mmss(left)}`,
          lines: [lastSet(p) ? `> NEXT THE LAST SET, ${setLabel(p, false)}` : newLift(p) ? `> NEXT ${liftOf(p)}, ${setLabel(p, false)}` : `> NEXT ${setLabel(p, false)}`, done, paused ? `REST ${mmss(left)} of ${mmss(restLen)} remaining` : `WHEEL this rest +-15 s${undoSnap ? "  HOLD OK undo" : ""}`, timeLine()],
          keys: keys("skip"),
        });
      } else {
        out = term({
          title: title(p),
          right,
          big: paused ? "PAUSED" : `${setShort(p)}  ${mmss((clockMs - liftStart) / 1000)}`,
          lines: [`> ${setLabel(p)}${setsPerLift(p) && !warm ? `  ${liftOf(p)}` : ""}`, p.superset && !sideB ? "NEXT set B" : planned(p) && sets === planned(p) - 1 && !warm ? "NEXT DONE" : `NEXT rest ${mmss(warm && warmDone + 1 < warmOf(p) ? Math.min(WARM_REST, restSec) : restSec)}${paused ? "" : "  WHEEL +-15 s"}`, paused ? done : `${done}${undoSnap ? "  HOLD OK undo" : ""}`, timeLine()],
          keys: keys("set done"),
        });
      }
    }
  }

  out.push(back(countdown("b_clock", CLOCK_X, CLOCK_Y, clock ? sessionWall : 0, { up: clock, color: clock ? grey(9) : "#000000FF", z: clock ? 5 : 0 })));
  return out;
}

function frame(): Element[] {
  return front().concat(backPanel());
}

function resync(): void {
  if (app) app.restartTick();
}

function blink(rgb: string): void { if (settings.light_cues) painter.led(rgb); }

function play(name: string): void {
  if (settings.sound) deferSound(APP, name);
}

function count(msLeft: number, key: string): void {
  const s = secs(msLeft);
  if (s < 1 || s > 3) return;
  const k = `${key}:${s}`;
  if (k === lastBeep) return;
  lastBeep = k;
  blink(HOT);
  if (settings.count_beeps) play("beep");
}

function headsUp(msLeft: number, key: number): void {
  const s = secs(msLeft);
  if (s > 10 || s <= 3 || headsKey === key) return;
  headsKey = key;
  if (!settings.heads_up) return;
  blink(REST);
  play("soon");
}

function go(): void {
  if (mode === "ready" || mode === "lift" || mode === "rest") return;
  launchParent = mode === "setup" ? "setup" : "list";
  const p = P();
  if (p.steps.indexOf("rest") >= 0) restSec = val(p, "rest");
  mode = "list";
  persist();
  sets = 0;
  warmDone = 0;
  warmTotal = 0;
  rounds = 0;
  sideB = false;
  emomDone = -1;
  lastMinute = 0;
  lastWork = true;
  lastTabataRound = 0;
  skippedTabataWork = 0;
  hasWork = false;
  restTotal = 0;
  restCount = 0;
  completed = false;
  paused = false;
  lastBeep = "";
  okGuard = 0;
  noteL1 = "";
  undoSnap = null;
  prevRec = null;
  headsKey = -1;
  amrapMinute = 0;
  amrapHalf = false;
  amrapLast = false;
  clockMs = BIAS;
  lastReal = Date.now();
  sessionWall = lastReal - clockMs;
  if (timed(p)) {
    mode = "ready";
    readyEnd = READY_MS;
    play("soon");
  } else begin(0);
  resync();
}

function begin(at: number, quiet = false): void {
  if (P().tabata) { lastTabataRound = 1; lastWork = true; }
  if (mode === "ready") okGuard = at + OK_GUARD_MS;
  phaseStart = at;
  liftStart = at;
  mode = "lift";
  if (!quiet) {
    blink(WORK);
    play("go");
  }
}

function closeRest(at: number): void {
  if (mode !== "rest") return;
  if (restIsWork) {
    restTotal += Math.max(0, (at - restStart) / 1000);
    restCount += 1;
  }
  mode = "lift";
  liftStart = at;
}

function restOver(at: number): void {
  const cue = restCue(P());
  closeRest(at);
  okGuard = at + OK_GUARD_MS;
  blink(WORK);
  play(cue);
}

const restCue = (p: Program) => (lastSet(p) && planned(p) > 1 ? "last" : firstOfLift(p) ? "round" : "go");

function logSet(p: Program, at: number): void {
  sideB = false;
  let rest = restSec;
  restIsWork = !isWarm(p);
  if (isWarm(p)) {
    warmDone += 1;
    warmTotal += 1;
    if (warmDone < warmOf(p)) rest = Math.min(WARM_REST, restSec);
  } else {
    sets += 1;
    logSets(p.superset ? 2 : 1);
    if (planned(p) && sets >= planned(p)) return finish(true);
    if (setsPerLift(p) && sets % setsPerLift(p) === 0) warmDone = 0;
  }
  restStart = at;
  restLen = rest;
  restEnd = restStart + rest * 1000;
  mode = "rest";
  okGuard = at + OK_GUARD_MS;
  persist();
  blink(REST);
  play("settle");
}

function finish(ran: boolean): void {
  if (mode !== "ready" && mode !== "lift" && mode !== "rest") return;
  const p = P();
  restIsWork = false;
  closeRest(clockMs);
  sessionSec = Math.floor(clockMs / 1000);
  completed = ran || (!timed(p) && !planned(p) && sets > 0);
  paused = false;
  if (p.emom) {

    const m = emomNow();
    rounds = ran ? val(p, "intervals") : Math.min(val(p, "intervals"), m.minute + (emomDone === m.minute ? 1 : 0));
    if (rounds > 0) logSets(rounds);
  }
  if (p.tabata) {
    const tb = tabataOf(p);
    const passed = ran ? tb.rounds : Math.min(tb.rounds, Math.floor(((clockMs - phaseStart) / 1000 + tb.off) / (tb.work + tb.off)));
    rounds = Math.max(0, passed - skippedTabataWork);
    if (rounds > 0) logSets(rounds);
    else completed = false;
  }
  mode = "done";
  undoSnap = null;
  doneAt = doneClock = Date.now();
  if (sets + rounds > 0 || (ran && !p.tabata)) {
    const wk = monday();
    if (stats.weekOf !== wk) {
      stats.weekOf = wk;
      stats.week = 0;
    }
    stats.week += 1;
    stats.sessions += 1;

    const key = planKey(p);
    const n = countOf(p);
    prevRec = recOf(p);
    stats.rec[p.name] = { k: key, l: n, t: sessionSec, b: prevRec ? Math.max(prevRec.b, n) : n };
  }
  persist();
  blink(WORK);
  play("done");
}

function tabataEnter(): void {
  const s = tabataState();
  const n = val(P(), "rounds");
  lastWork = s.work;
  lastTabataRound = s.round;
  okGuard = clockMs + OK_GUARD_MS;
  blink(s.work ? WORK : REST);
  play(s.work ? (s.round === n && n > 1 ? "last" : "go") : "settle");
}

function resultGuarded(): boolean {
  const now = Date.now();
  if (now < doneClock) doneAt += now - doneClock;
  doneClock = now;
  return now - doneAt < GUARD_MS;
}

function tick(): void {
  if (mode === "done") { resultGuarded(); return; }
  if (mode !== "ready" && mode !== "lift" && mode !== "rest") return;
  const r = Date.now();
  const d = Math.max(0, r - lastReal);
  if (r < lastReal) sessionWall = r - clockMs;
  lastReal = r;
  if (paused) return;
  if (d > GAP_MS) {

    paused = true;
    stopSound(APP);
    return;
  }
  clockMs += d;
  if (mode === "ready" ? clockMs > readyEnd : d > 0) hasWork = true;
  const p = P();
  const entered = mode === "ready";
  if (entered) {
    if (clockMs < readyEnd) return count(readyEnd - clockMs, "ready");
    begin(readyEnd, true);
  }
  if (p.emom) {
    const m = emomNow();
    if (m.minute >= val(p, "intervals")) {
      clockMs = phaseStart + val(p, "intervals") * everyMs(p);
      return finish(true);
    }
    if (entered || m.minute > lastMinute) {
      lastMinute = m.minute;
      undoSnap = null;
      okGuard = phaseStart + m.minute * everyMs(p) + OK_GUARD_MS;
      blink(WORK);
      play(m.minute === val(p, "intervals") - 1 && m.minute > 0 ? "last" : "go");
    } else count(m.left * 1000, `em${m.minute}`);
    return;
  }
  if (p.tabata) {

    if (clockMs - phaseStart >= tabataSec(p) * 1000) {
      clockMs = phaseStart + tabataSec(p) * 1000;
      return finish(true);
    }
    const s = tabataState();
    if (entered || s.work !== lastWork || s.round !== lastTabataRound) {
      undoSnap = null;
      tabataEnter();
    } else {
      count(s.left * 1000, `tb${s.round}${s.work ? "w" : "r"}`);
      if (!s.work && val(p, "off") >= 30) headsUp(s.left * 1000, s.round);
    }
    return;
  }
  if (p.amrap) {
    const left = val(p, "minutes") * 60000 - (clockMs - phaseStart);
    if (left <= 0) {
      clockMs = phaseStart + val(p, "minutes") * 60000;
      return finish(true);
    }
    if (entered) {
      blink(WORK);
      play("go");
      return;
    }
    count(left, "amrap");

    const total = val(p, "minutes") * 60000;
    const t = total - left;
    const minute = Math.floor(t / 60000);
    let cue = "";
    if (!amrapLast && total >= 120000 && left <= 60000) { amrapLast = true; cue = "soon"; }
    else if (!amrapHalf && total >= 240000 && t >= total / 2) { amrapHalf = true; cue = "round"; }
    else if (minute > amrapMinute && left > 60000) cue = "mark";
    amrapMinute = Math.max(amrapMinute, minute);
    if (cue && settings.heads_up) {
      if (cue !== "mark") blink(NEON.white);
      play(cue);
    }
    return;
  }

  if (mode === "rest") {
    if (clockMs >= restEnd) {
      undoSnap = null;
      restOver(restEnd);
    } else {
      count(restEnd - clockMs, `rest${restStart}`);
      if (restLen > 15) headsUp(restEnd - clockMs, restStart);
    }
  }
}

function undo(): void {
  if (!undoSnap) {
    say("UNDO", "NONE");
    play("click");
    return;
  }
  restore(undoSnap);
  undoSnap = null;
  okGuard = clockMs + OK_GUARD_MS;
  persist();
  say("UNDO");
  blink(NEON.white);
  play("undo");
}

function pauseOrResume(): void {
  tick();
  if (mode !== "ready" && mode !== "lift" && mode !== "rest") return;
  paused = !paused;
  if (paused) { stopSound(APP); return; }
  lastReal = Date.now();

  sessionWall = lastReal - clockMs;
  resync();
}

function main(): void {
  if (typeof stats.prog === "number" && stats.prog >= 0 && stats.prog < PROGRAMS.length) prog = Math.floor(stats.prog);
  for (const key of ["sessions", "setsToday", "week"] as const) {
    if (typeof stats[key] !== "number" || !(stats[key] >= 0 && stats[key] < 1e9)) stats[key] = 0;
    else stats[key] = Math.floor(stats[key]);
  }
  if (typeof stats.day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(stats.day)) stats.day = "";
  if (typeof stats.weekOf !== "string" || !/^\d{4}-\d\d-\d\d$/.test(stats.weekOf)) stats.weekOf = "";
  const old = stats as unknown as Record<string, unknown>;
  delete old.streak;
  delete old.lastDay;
  restoreRecs();
  restorePlans();
  app = runApp({
    app: APP,
    tickMs: TICK_MS,
    painter,
    frame,
    tick,
    drawOnInput: true,
    onExit: persist,
    onBack: () => {
      const before = mode;
      tick();
      if (before !== "done" && mode === "done") return true;
      if (mode === "list") return false;
      if (mode === "setup") {
        if (stepIdx > 0) stepIdx -= 1;
        else mode = "list";
        play("click");
        return true;
      }
      if (mode === "lift" || mode === "rest") {
        if (hasWork || sets + rounds + warmTotal > 0) { finish(false); return true; }
        else mode = launchParent;
      } else if (mode === "ready") mode = launchParent;
      else mode = "list";
      stopSound(APP);
      paused = false;
      return true;
    },
    input: (e) => {
      const wasPaused = paused;
      if (e.key === "encoder" || e.action === "short" || e.action === "long") tick();
      if (!wasPaused && paused) return;
      const p = P();
      if (mode === "done" && resultGuarded()) return;
      if (e.key === "encoder") {
        if (mode === "done") { mode = "list"; play("click"); return; }
        const d = e.delta > 0 ? 1 : -1;
        if (mode === "list") {
          prog = (prog + (d > 0 ? 1 : PROGRAMS.length - 1)) % PROGRAMS.length;
          mode = "list";
        } else if (mode === "setup") {
          if (!turn(d)) return;
        } else if (!timed(p) && mode === "rest" && !paused) {

          const before = restLen;
          restLen = clamp(restLen + d * 15, 30, 300);
          if (restLen === before) return;
          restEnd = Math.max(clockMs + 1000, restEnd + (restLen - before) * 1000);
        } else if (!timed(p) && mode === "lift" && !paused) {

          const before = restSec;
          restSec = clamp(restSec + d * 15, 30, 300);
          if (restSec === before) return;
          say("REST", mmss(restSec));
        } else return;
        play("click");
        return;
      }
      if (e.key !== "ok" && e.key !== "start") return;
      if (e.action === "long") {

        if (e.key === "ok" && !paused && (mode === "lift" || mode === "rest")) undo();
        return;
      }
      if (e.action !== "short") return;
      if (paused && (mode === "ready" || mode === "lift" || mode === "rest")) { pauseOrResume(); return; }
      if (mode === "done") {
        if (resultGuarded()) return;
        if (e.key === "start") go();
        else mode = "list";
      } else if (mode === "list") {
        if (e.key === "start") go();
        else {
          mode = "setup";
          stepIdx = 0;
          play("click");
        }
      } else if (mode === "setup") {
        if (e.key === "start" || stepIdx === stepsOf(p).length - 1) go();
        else {
          stepIdx += 1;
          play("click");
        }
      } else if (e.key === "start") pauseOrResume();
      else if (clockMs < okGuard) return;
      else if (mode === "ready") {
        begin(clockMs - BIAS);
        resync();
      } else if (p.emom) {
        const m = emomNow();
        if (emomDone !== m.minute) {

          snapshot();
          okGuard = clockMs + OK_GUARD_MS;
          emomDone = m.minute;
          blink(REST);
          play("settle");
        }
      } else if (p.amrap) {
        snapshot();
        okGuard = clockMs + OK_GUARD_MS;
        rounds += 1;
        logSets(1);
        play("click");
      } else if (p.tabata) {

        const interval = tabataState();
        snapshot();
        okGuard = clockMs + OK_GUARD_MS;
        if (interval.work) skippedTabataWork++;
        phaseStart -= Math.round(interval.left * 1000) + BIAS;
        if (clockMs - phaseStart >= tabataSec(p) * 1000) finish(true);
        else tabataEnter();
        resync();
      } else if (mode === "lift") {
        snapshot();
        if (p.superset && !sideB) {
          okGuard = clockMs + OK_GUARD_MS;
          sideB = true;
          liftStart = clockMs - BIAS;
          blink(WORK);
          play("go");
          resync();
          return;
        }
        logSet(p, clockMs - BIAS);
        resync();
      } else {

        snapshot();
        restOver(clockMs - BIAS);
        resync();
      }
    },
  });
}

readSettings(APP, DEFAULTS).then((s) => {
  settings = s;
  main();
}).catch((error: unknown) => console.error(`${APP}: startup: ${String(error)}`));
