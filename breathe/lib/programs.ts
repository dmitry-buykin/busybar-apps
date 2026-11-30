export type Kind = "in" | "hold" | "out" | "rest";

export interface Phase {
  kind: Kind;
  sec: number;
  open: number;
  label: string;
}

export type StepType = "pat" | "pace" | "fast" | "hold" | "in" | "out" | "count" | "easy";
export interface Step {
  t: StepType;
  ms: number;
  unit: number;
  word: string;
  round: number;
  at: number;
  phases?: Phase[];
  cyc?: number;
  style?: string;
  full?: boolean;
  lift?: boolean;
  fig?: string;
}

export interface Program {
  name: string;
  stage: number;
  about: string;
  how: string;
  caution?: string;
  phases?: Phase[];
  minutes?: number[];
  cycles?: number[];
  rounds?: number[];
  round?: (i: number, n: number) => Step[];
  fast?: boolean;
  style?: string;
}

export const STAGES = ["", "SETTLE", "COUNT", "RHYTHM", "FIRE", "DEEP"];

const IN = (sec: number, open = 1, label = "IN"): Phase => ({ kind: "in", sec, open, label });
const HOLD = (sec: number): Phase => ({ kind: "hold", sec, open: 1, label: "HOLD" });
const OUT = (sec: number, label = "OUT", open = 0): Phase => ({ kind: "out", sec, open, label });
const REST = (sec: number, label = "HOLD"): Phase => ({ kind: "rest", sec, open: 0, label });

const S = (t: StepType, ms: number, word: string, extra: Partial<Step> = {}): Step =>
  Object.assign({ t, ms, unit: ms, word, round: 0, at: 0 }, extra);

const pace = (sec: number, cyc: number, word: string, style = "rh"): Step => {
  const n = Math.max(1, Math.round((sec * 1000) / cyc));
  return S("pace", n * cyc, word, { unit: cyc, cyc, style });
};

const fast = (sec: number, cyc: number, word: string, style: string): Step => {
  const per = Math.max(1, Math.round(2000 / cyc));
  const phrases = Math.max(1, Math.round((sec * 1000) / (cyc * per)));
  return S("fast", phrases * per * cyc, word, { unit: per * cyc, cyc, style });
};

const pat = (phases: Phase[], n: number, word = "", style = "", fig = ""): Step => {
  let cycle = 0;
  for (const ph of phases) cycle += ph.sec * 1000;
  return S("pat", n * cycle, word, { unit: cycle, phases, style, fig });
};
const hold = (sec: number, full: boolean, lift = false): Step => S("hold", sec * 1000, full ? "HOLD" : "REST", { full, lift });
const bigIn = (word = "IN"): Step => S("in", 3000, word);
const letOut = (word = "OUT"): Step => S("out", 3000, word);
const count = (): Step => S("count", 3000, "READY");
const easy = (sec: number, word = "EASY"): Step => S("easy", sec * 1000, word, { unit: 5000 });

export const PROGRAMS: Program[] = [

  { name: "BOX", stage: 1, phases: [IN(4), HOLD(4), OUT(4), REST(4)], minutes: [4, 2, 15],
    about: "Four equal sides of 4, to steady attention. Skip a hold if it strains.",
    how: "EVEN SIDES, SOFT HOLDS" },
  { name: "CALM", stage: 1, phases: [IN(4), OUT(6)], minutes: [3, 2, 10],
    about: "Six slow breaths a minute, the out-breath longer: the base of calm breathing.",
    how: "SLOW AND LOW, GENTLE, NOT BIG" },
  { name: "SIGH", stage: 1, phases: [IN(2, 0.75), IN(1, 1, "+IN"), OUT(6)], minutes: [3, 1, 10],
    about: "Two sniffs in, one long sigh out. Cyclic sighing pacing, adapted from Balban 2023.",
    how: "IN BY THE NOSE, SIGH OUT BY MOUTH" },
  { name: "HUM", stage: 1, phases: [IN(4), OUT(8, "HUM")], minutes: [4, 2, 10],
    about: "Breathe in, then hum the breath out with lips closed, like a bee (bhramari).",
    how: "HUM SOFTLY, LIPS CLOSED" },
  { name: "COHERENT", stage: 1, phases: [IN(5.5), OUT(5.5)], minutes: [5, 3, 15],
    about: "5.5 even breaths a minute, the pace that raises heart-rate variability most.",
    how: "EVEN AND SMOOTH, NO PAUSE" },

  { name: "4-7-8", stage: 2, phases: [IN(4), HOLD(7), OUT(8)], cycles: [4, 4, 8],
    about: "In by the nose, hold, whoosh out by the mouth (Weil). Four cycles at first.",
    caution: "4 CYCLES AT A TIME AT FIRST", how: "TONGUE BEHIND TEETH, WHOOSH OUT" },
  { name: "NOSTRIL", stage: 2, phases: [IN(4, 1, "IN L"), OUT(4, "OUT R"), IN(4, 1, "IN R"), OUT(4, "OUT L")], minutes: [5, 3, 15], style: "ns",
    about: "Close one nostril with a finger: in on one side, out on the other (nadi shodhana).",
    how: "THE FRONT SAYS WHICH SIDE" },
  { name: "REVERSE", stage: 2, phases: [IN(4, 1, "IN"), OUT(6)], minutes: [4, 2, 10], style: "rv",
    about: "Reverse belly breathing (qigong): draw the belly in as you breathe in, let it out as you breathe out.",
    caution: "GENTLY. NOT WITH A HERNIA", how: "BELLY IN ON THE IN-BREATH" },

  { name: "UNWIND", stage: 3, rounds: [2, 1, 3],
    about: "In by the nose, slowly out through pursed lips; each round ends in a short rest on empty.",
    how: "OUT THROUGH PURSED LIPS, SLOWLY",
    round: () => [pat([IN(4), OUT(6, "OUT")], 15, "UNWIND", "", "a"), hold(20, false), bigIn(), S("out", 4000, "SIGH")] },
  { name: "WAKE", stage: 3, rounds: [3, 2, 4],
    about: "In by the nose, out by the mouth to the beat, then twice as fast; a short hold on full.",
    caution: "SIT. STOP IF DIZZY OR TINGLING", how: "NOSE IN, MOUTH OUT, ON THE BEAT",
    round: () => [count(), pace(45, 2640, "BEAT"), pace(20, 1320, "2X"), bigIn("FULL"), hold(15, true, true), letOut(), easy(20)] },
  { name: "YIN", stage: 3, rounds: [3, 2, 4],
    about: "Round one 4 in, 4 out; then 4 in, 8 out through beak lips. A short rest on empty.",
    how: "OUT SLOWLY THROUGH BEAK LIPS",
    round: (i) => [count(), i === 0 ? pat([IN(4), OUT(4)], 11, "YIN", "", "b") : pat([IN(4), OUT(8, "OUT")], 7, "YIN", "", "c"),
      hold(30, false), bigIn(), hold(10, true), letOut()] },
  { name: "MORNING", stage: 3, rounds: [3, 2, 4],
    about: "Breathe to the beat, then at double speed; rest on empty, then a full breath and a gentle lift.",
    caution: "SIT. NEVER IN WATER OR DRIVING", how: "BELLY, THEN CHEST, OUT BY MOUTH",
    round: (i) => [count(), pace(75, 4000, "BEAT"), pace(24, 2000, "2X"), letOut(), hold(i === 0 ? 30 : 45, false),
      bigIn(), hold(12, true, true), letOut(), easy(30)] },
  { name: "NIGHT", stage: 3, rounds: [3, 2, 4],
    about: "Slow, quiet breathing to a soft beat, then a gentle hold on a deep breath, longer each round.",
    how: "SLOW AND QUIET, NOTHING SHARP",
    round: (i) => [count(), pace(120, 4400, "SLOW"), S("in", 4000, "IN"), hold(20 + Math.min(i, 2) * 10, true), S("out", 4000, "OUT"), easy(20)] },

  { name: "BELLOWS", stage: 4, rounds: [3, 2, 3], fast: true,
    about: "Bhastrika: strong breaths in and out by the nose, at one, two and three speeds.",
    caution: "NOT IF PREGNANT, HEART, EPILEPSY", how: "STRONG IN AND OUT BY THE NOSE",
    round: () => [count(), fast(20, 1680, "PUMP", "be"), fast(16, 840, "2X", "be"), fast(16, 560, "3X", "be"),
      bigIn("FULL"), hold(15, true, true), letOut(), easy(30)] },
  { name: "FIRE", stage: 4, rounds: [3, 2, 3], fast: true,
    about: "Breath of fire: short sharp puffs out from the belly, the air comes back by itself.",
    caution: "NOT IF PREGNANT, HEART, EPILEPSY", how: "PUFF OUT FROM THE BELLY",
    round: (i) => [count(), fast(60, i === 0 ? 1040 : 520, "FIRE", "fi"), bigIn("FULL"), hold(15, true, true), letOut(), easy(30)] },
  { name: "STRAW", stage: 4, rounds: [3, 2, 3], fast: true,
    about: "Power breaths, breath of fire, then slow sips through pursed lips as if through a straw.",
    caution: "NOT IF PREGNANT, HEART, EPILEPSY", how: "SIP IN THROUGH A STRAW, OUT BY NOSE",
    round: () => [count(), pace(40, 2000, "DEEP", "pw"), fast(28, 520, "FIRE", "fi"), pace(32, 4000, "SIP", "st"),
      bigIn("FULL"), hold(15, true, true), letOut(), hold(30, false), bigIn(), letOut(), easy(30)] },
  { name: "CLARITY", stage: 4, rounds: [3, 2, 3], fast: true,
    about: "Power breaths by the mouth, breath of fire, bellows; a rest on empty, then hum the breath out.",
    caution: "NOT IF PREGNANT, HEART, EPILEPSY", how: "BELLY, CHEST, OUT; THEN FIRE",
    round: (i) => [count(), pace(40, 4000, "DEEP", "pw"), fast(28, 520, "FIRE", "fi"), fast(20, 840, "PUMP", "be"),
      letOut(), hold(i === 0 ? 30 : 45, false), bigIn(), hold(15, true, true), S("out", 6000, "HUM"), easy(30)] },

  { name: "BURST", stage: 5, rounds: [4, 2, 4], fast: true,
    about: "Strong breaths in, blown out like a candle; the holds alternate, on empty and on full.",
    caution: "SIT OR LIE DOWN. NEVER IN WATER", how: "STRONG IN, BLOW OUT LIKE A CANDLE",
    round: (i) => [count(), pace(30, 2000, "BURST", "pw"), pace(13, 1320, "FAST", "pw")].concat(i % 2 === 0
      ? [letOut(), hold(i === 0 ? 45 : 60, false), bigIn(), hold(10, true, true), letOut(), easy(40)]
      : [bigIn("FULL"), hold(20, true, true), letOut(), easy(40)]) },
  { name: "POWER", stage: 5, rounds: [3, 2, 3], fast: true,
    about: "Thirty deep breaths, a rest on empty for as long as is easy, a full breath and a gentle lift.",
    caution: "SIT OR LIE DOWN. NEVER IN WATER", how: "DEEP IN, LET GO; BREATHE ANY TIME",
    round: (i) => [count(), pace(120, 4000, "DEEP", "pw"), letOut(), hold([45, 60, 75][Math.min(i, 2)], false), bigIn(),
      hold(15, true, true), letOut(), easy(45)] },
  { name: "ZONES", stage: 5, rounds: [2, 1, 3], fast: true,
    about: "Breathe into three zones: slow and full into the belly, fast into the heart, quick and shallow up to the head.",
    caution: "SIT OR LIE DOWN. NEVER IN WATER", how: "MOUTH OPEN, NONSTOP, SIGH BETWEEN",
    round: () => [count(), pace(60, 3000, "BELLY", "z0"), bigIn(), S("out", 4000, "SIGH"), pace(45, 1520, "HEART", "z1"), bigIn(),
      S("out", 4000, "SIGH"), pace(30, 760, "HEAD", "z2"), bigIn("FULL"), hold(15, true, true), letOut(), hold(60, false), bigIn(),
      hold(15, true, true), letOut(), easy(60)] },
];

export const RENAMED: Record<string, string> = {
  HUMMING: "HUM", "PURSED LIP": "UNWIND", OCEAN: "COHERENT", TRIANGLE: "BOX", LIFT: "FIRE", PUMP: "FIRE",
  ENERGIZE: "WAKE", STAIRS: "SIGH", "LONG OUT": "UNWIND", DROWSY: "NIGHT",
  BALANCE: "BOX", "DEEP BOX": "BOX", "SQUARE 6": "BOX", "BOX 3": "BOX", "BOX 5": "BOX", "BOX 6": "BOX", "SAMA VRITTI": "BOX",
  "VISHAMA 1:2": "CALM", "RELAX 4-7-8": "4-7-8", "DEEP 1:2": "UNWIND", RESONANT: "COHERENT", "RATIO 1:4:2": "BOX",
  "WAKE 2:1": "WAKE",
};

export function cycleMs(p: Program): number {
  let ms = 0;
  for (const ph of p.phases || []) ms += ph.sec * 1000;
  return ms;
}

export const cyclesFor = (p: Program, min: number): number => Math.max(1, Math.round((min * 60000) / cycleMs(p)));

export function plan(p: Program, choice: number): Step[] {
  const steps: Step[] = [];
  if (p.phases) steps.push(pat(p.phases, p.cycles ? choice : cyclesFor(p, choice), "", p.style || "", String(PROGRAMS.indexOf(p))));
  else if (p.round) {
    steps.push(easy(20, "EASY"));
    for (let i = 0; i < choice; i++) for (const s of p.round(i, choice)) { s.round = i + 1; steps.push(s); }
    steps.push(easy(p.stage >= 4 ? 120 : 45, "EASY"));
  }
  let at = 0;
  for (const s of steps) { s.at = at; at += s.ms; }
  return steps;
}

export const planMs = (steps: Step[]): number => (steps.length ? steps[steps.length - 1].at + steps[steps.length - 1].ms : 0);

export function creditMs(steps: Step[]): number {
  for (const s of steps) if (s.t === "pat") return s.at + s.unit;
  for (const s of steps) if (s.t === "pace" || s.t === "fast") return s.at + s.ms;
  return planMs(steps);
}

export const choices = (p: Program): number[] => (p.phases ? p.cycles || p.minutes || [5, 1, 15] : p.rounds || [3, 1, 3]);

export interface Where {
  i: number;
  step: Step;
  unit: number;
  ph: number;
  start: number;
  len: number;
  key: number;
}

export function where(steps: Step[], ms: number): Where {
  let i = 0;
  while (i < steps.length - 1 && ms >= steps[i].at + steps[i].ms) i++;
  const step = steps[i];
  const into = Math.max(0, Math.min(step.ms - 1, ms - step.at));
  const unit = Math.floor(into / step.unit);
  let start = step.at + unit * step.unit;
  let len = step.unit;
  let ph = 0;
  if (step.t === "pat" && step.phases) {
    for (let k = 0; k < step.phases.length; k++) {
      const l = step.phases[k].sec * 1000;
      if (ms < start + l || k === step.phases.length - 1) { ph = k; len = l; break; }
      start += l;
    }
  }
  return { i, step, unit, ph, start, len, key: i * 100000 + unit * 10 + ph };
}

const OPEN_CODE = (open: number) => (open >= 1 ? "f" : open <= 0 ? "e" : open >= 0.7 ? "t" : open >= 0.45 ? "h" : "q");

export const fireExhaleMs = (cycleMs: number): number => Math.ceil(cycleMs * 0.3 / 40) * 40;

export const OPEN_OF: Record<string, number> = { f: 1, e: 0, t: 0.75, h: 0.5, q: 0.25 };
const tenths = (ms: number) => String(Math.round(ms / 100));

export function section(st: Step, ph: number, unit: number): string {
  const ab = unit % 2 ? "b" : "a";
  switch (st.t) {
    case "pat": {
      const phs = st.phases || [];
      const p = phs[ph];
      if (p.kind === "hold" || p.kind === "rest") return `h${p.open > 0.5 ? "f" : "e"}${tenths(p.sec * 1000)}`;
      const from = phs[(ph + phs.length - 1) % phs.length].open;

      const pre = st.style === "rv" ? "v" : st.style === "ns" ? (/L$/.test(p.label) ? "l" : "r") : "";
      return `${pre}${p.kind === "in" ? "i" : "o"}${OPEN_CODE(from)}${OPEN_CODE(p.open)}${tenths(p.sec * 1000)}`;
    }
    case "pace": {
      const z = st.style && st.style.charAt(0) === "z" ? `y${st.style.charAt(1)}` : st.style === "st" ? "s" : "";
      return `p${z}${Math.round((st.cyc || 0) / 10)}${ab}`;
    }
    case "fast": return `${st.style === "be" ? "w" : "u"}${Math.round((st.cyc || 0) / 10)}${ab}`;
    case "hold": return `h${st.full ? (st.lift ? "l" : "f") : "e"}${tenths(st.ms)}`;
    case "in": return `ief${tenths(st.ms)}`;
    case "out": return `ofe${tenths(st.ms)}`;
    case "count": return "c3";
    default: return st.at === 0 ? "set" : "ez";
  }
}

export function figSection(st: Step, ph: number, unit: number): string {
  return st.t === "pat" && st.fig ? `g${st.fig}${ph}` : section(st, ph, unit);
}

export const figStill = (p: Program, paused: boolean): string =>
  p.phases ? `${paused ? "z" : "i"}${PROGRAMS.indexOf(p)}` : paused ? "pz" : `st${p.stage}`;

export function allShapes(): [string, Phase[], string, number][] {
  const out: [string, Phase[], string, number][] = [];
  const seen: Record<string, boolean> = {};
  for (const p of PROGRAMS) {
    const [, lo, hi] = choices(p);
    for (let n = lo; n <= (p.phases ? lo : hi); n++) {
      for (const st of plan(p, n)) {
        if (st.t !== "pat" || !st.fig || seen[st.fig]) continue;
        seen[st.fig] = true;
        out.push([st.fig, st.phases || [], st.style || "", p.stage]);
      }
    }
  }
  return out;
}

export function allSections(fig = false): string[] {
  const name = fig ? figSection : section;
  const set: Record<string, boolean> = { pz: true };
  for (const p of PROGRAMS) {
    const [, lo, hi] = choices(p);
    for (let n = lo; n <= (p.phases ? lo : hi); n++) {
      for (const st of plan(p, n)) {
        const units = st.t === "pat" ? 1 : Math.min(2, Math.round(st.ms / st.unit));
        for (let u = 0; u < Math.max(2, units); u++) {
          if (st.t === "pat") (st.phases || []).forEach((_, k) => { set[name(st, k, 0)] = true; });
          else set[name(st, 0, u)] = true;
        }
      }
    }
  }
  return Object.keys(set).sort();
}

export function clipOf(st: Step, ph: number, unit = 0): [string, number] | null {
  switch (st.t) {
    case "pat": return breathClip((st.phases || [])[ph]);
    case "pace": {

      const cyc = st.cyc || 0;
      const take = cyc === 4000 && (st.style || "rh") === "rh" ? (unit % 2 ? "b" : "a") : "";
      return [`b${Math.round(cyc / 10)}${st.style === "st" ? "s" : st.style === "pw" && cyc >= 4000 ? "p" : ""}${take}`, cyc];
    }
    case "fast": return [`${st.style === "be" ? "bel" : "fire"}${Math.round((st.cyc || 0) / 10)}`, st.unit];
    case "hold": return [st.full ? (st.lift ? "rise" : "hold") : "rest", 700];
    case "in": return ["inhale", 5600];
    case "out": return st.word === "HUM" ? ["hum", 6000] : st.word === "SIGH" ? ["exhale4", 4200] : ["haa", 3000];
    case "count": return ["tick3", 3000];
    default: return null;
  }
}

export const PAD_MS = 5000;
export function holdCues(st: Step): [number, string][] {
  const out: [number, string][] = [];
  if (st.t !== "hold") return out;
  const calls: Record<number, string> = { 60000: "call60", 30000: "call30", 10000: "call10" };
  for (let left = PAD_MS * Math.floor((st.ms - 1) / PAD_MS); left >= PAD_MS; left -= PAD_MS) {
    const t = st.ms - left;
    if (t < 2000) continue;
    if (calls[left] && st.ms - left >= 5000) out.push([t, calls[left]]);
    else if (!st.full && st.ms >= 20000 && left > 5000) out.push([t, "pad"]);
  }
  if (st.ms >= 8000) out.push([st.ms - 3000, "tick3"]);
  return out.sort((x, y) => x[0] - y[0]);
}

export function breathClip(ph: Phase): [string, number] | null {
  if (ph.kind === "in") {
    if (ph.sec <= 0.5) return null;
    return ph.label === "+IN" || ph.sec <= 1 ? ["sniff", 1000] : ["inhale", 5600];
  }
  if (ph.kind === "out") {
    if (ph.label === "HUM") return ["hum", 6000];
    if (ph.sec <= 0.5) return ["puff", 400];
    return ph.sec <= 4.5 ? ["exhale4", 4200] : ["exhale", 7400];
  }
  if (ph.sec < 3) return null;
  return ph.kind === "hold" ? ["hold", 700] : ["rest", 700];
}

export function allClips(): string[] {
  const set: Record<string, boolean> = { bowl: true, hold: true, rest: true };
  for (const p of PROGRAMS) {
    const [, lo, hi] = choices(p);
    for (let n = lo; n <= (p.phases ? lo : hi); n++) {
      for (const st of plan(p, n)) {
        if (st.t === "pat") (st.phases || []).forEach((_, k) => { const c = clipOf(st, k); if (c) set[c[0]] = true; });
        else for (let u = 0; u < 2; u++) { const c = clipOf(st, 0, u); if (c) set[c[0]] = true; }
        for (const [, c] of holdCues(st)) set[c] = true;
      }
    }
  }
  return Object.keys(set).sort();
}
