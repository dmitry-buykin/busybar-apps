export type Experience = "beginner" | "intermediate" | "advanced";
export interface WorkoutOptions {
  experience: Experience;
  intensity: number;
  lower: "auto" | "0" | "1" | "2";
  swings: boolean;
  rest: "short" | "normal" | "long";
  bell: "light" | "heavy";
}
export const DEFAULT_WORKOUT: WorkoutOptions = Object.freeze({ experience: "intermediate", intensity: 3, lower: "auto", swings: true, rest: "normal", bell: "light" });
export const levelOf = (o: WorkoutOptions): number => o.experience === "beginner" ? 0 : o.experience === "advanced" ? 2 : 1;
export function normalizeWorkoutOptions(value?: unknown): WorkoutOptions {
  const v = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const raw = typeof v.intensity === "number" ? v.intensity : typeof v.intensity === "string" && v.intensity.trim() ? Number(v.intensity) : NaN;
  return { experience: v.experience === "beginner" || v.experience === "advanced" ? v.experience : "intermediate",
    intensity: Number.isFinite(raw) ? Math.max(1, Math.min(5, Math.floor(raw))) : 3,
    lower: v.lower === "0" || v.lower === "1" || v.lower === "2" ? v.lower : "auto",

    swings: v.swings === undefined ? DEFAULT_WORKOUT.swings : v.swings === true, rest: v.rest === "short" || v.rest === "long" ? v.rest : "normal",
    bell: v.bell === "heavy" ? "heavy" : "light" };
}
export interface Ex {
  id?: string; s: string; n: string; p?: string; r: number; t: boolean; side: number; f: string; cue: string;
  alternate?: boolean; reverse?: "each" | "half"; lower?: boolean; swing?: boolean;
  level?: number; minIntensity?: number; substitute?: string;

  effort?: number; region?: string; up?: string;

  half?: boolean; overhead?: boolean; noisy?: boolean;
}

const MOVE_DATA: Record<string, string> = {};
`around|AROUND|CIRCLE THE WAIST|orbit|h|0|1|0|0||1|core||Tall, ribs down, bell close to the hips; switch direction halfway.
halo|HALO|CIRCLE ROUND HEAD|halo|ev|0|1|0|0|rot|2|shoulder||Horns, bell upside down; circle close around the head; reverse every rep.
goodm|HINGE|BOW, BACK FLAT|hinge||0|1|1|0||2|hinge||Hips back, flat back, soft knees; stop at the hamstring stretch.
march|MARCH|KNEES UP|march|a|0|1|0|0|around|1|core||Bell at the chest, knee to hip height, slowly, no lean.
rot|TURN|TWIST THE BODY|rot|a|0|1|0|0||1|core||Chest and hips turn together, back heel pivots, back to centre.
ohhold|HOLD UP|BELL OVERHEAD|ohhold|tv|0|2|0|0|raise|2|shoulder||Arms straight, biceps by the ears, ribs down.
press|PRESS|PUSH OVERHEAD|press|v|0|2|0|0|chest|3|push|apress|Both hands, elbows under bell; press up, lower with control.
chest|PUSH OUT|FROM THE CHEST|chest||0|2|0|0|halo|2|push||Bell at the breastbone, push to arm's length, hold, back in; no lean.
row|ROW|PULL TO THE RIBS|row||0|2|0|0|shrug|3|pull|arow|Hinge to 45 degrees, pull to the lower ribs, squeeze the shoulder blades.
shrug|SHRUG|SHOULDERS UP|shrug||0|2|0|0|halo|2|pull||Arms long, shoulders straight up, hold, slowly down.
raise|RAISE|LIFT TO THE FRONT|raise||0|2|0|0|chest|2|shoulder||To shoulder height, ribs down, no swing; bend the elbows if heavy.
dead|DEADLIFT|LIFT OFF FLOOR|dead|n|0|2|1|0|goodm|4|hinge|suitdl|Hips back first, heels down, stand by squeezing the glutes.
squat|SQUAT|SIT DOWN, STAND UP|squat||0|2|1|0|calf|4|legs||Elbows inside knees; stop while your back stays neutral.
dstop|DEADSTOP|SWING, PARK IT|dstop|n|0|3|1|1|thruster|4|hinge||Hike from the floor, snap the hips, park it every rep.
buo|BOTTOMS|BELL UPSIDE DOWN|buo||1|3|0|0|raise|3|shoulder||Bell upside down in both hands, crush grip, straight wrists.
apress|ALT PR|ONE-ARM PRESS|apress|av|1|3|0|0|press|3|push||Rack, press, back to the rack, pass to the other hand at the chest.
arow|ALT ROW|ONE-ARM PULL|arow|a|1|2|0|0|row|3|pull||Hinged, bell hangs centred, row, lower, switch hands.
chop|CHOP|HIGH TO LOW|chop|av|1|2|0|0|rot|3|core||High to low across the body, pivot the back foot, bell close at the bottom.
fig8|FIG 8|ROUND THE LEGS|fig8|a|1|2|1|0|around|3|core||Wide stance, hinged, pass between the legs hand to hand.
rdl|RDL|HINGE, SOFT KNEES|rdl||1|2|1|0|dead|4|hinge|sldl|Soft fixed knees, bell slides down the thighs, never touches the floor.
swing|SWING|DRIVE WITH HIPS|swing|n|1|3|1|1|dstop|5|hinge|sas|Hike high, snap the hips, stand tall; the bell floats to chest height.
pend|SIDE SW|SIDE TO SIDE|pend|an|1|4|1|1|rot|4|hinge||Two hands; small side arcs, torso tall. No release or lean.
lunge|LUNGE|STEP BACK, DIP|lunge|a|1|2|1|0|splitsq|4|legs||Step back, knee quietly toward the floor, drive up through the front foot.
hold|HOLD|STAND, BELL HANGS|hold|ta|0|2|0|0|rot|2|core||Shoulders level, no lean; switch hands halfway.
calf|CALF|UP ON THE TOES|calf||0|1|0|0||2|legs||Bell at the chest, rise high on the toes, lower slowly; no bounce.
splitsq|SPLIT SQ|STAGGERED, DIP|splitsq|s|0|2|1|0|squat|4|legs||Long stagger, back heel up, back knee straight down; switch legs halfway.
thruster|SQ PRESS|SQUAT, THEN PRESS|thruster|v|0|3|1|0|squat|5|legs||Goblet squat, drive up and press in one move; lower to the chest, sit again.
sldl|1-LEG DL|ONE LEG, HINGE|sldl|s|1|2|1|0|dead|3|hinge||Bell in the hand opposite the standing leg, hips square; switch halfway.
suitdl|SUITCASE|BELL AT YOUR SIDE|suitdl|sn|1|2|1|0|dead|3|hinge||One bell at your side, hips back, shoulders level; touch down, stand. Switch halfway.
sas|1-ARM SW|ONE-ARM SWING|sas|sn|2|3|1|1|swing|5|hinge||Shoulder packed, free hand guards, hips snap; park it and switch halfway.
cleanpr|CLEAN PR|CLEAN, THEN PRESS|cleanpr|sv|2|4|1|1|apress|5|push||Clean to the rack, press, back to the rack, park; switch hands halfway.`.split("\n").forEach((row) => { MOVE_DATA[row.slice(0, row.indexOf("|"))] = row; });
export const MOVE_IDS = "around halo goodm march rot ohhold press chest row shrug raise dead squat dstop buo apress arow chop fig8 rdl swing pend lunge hold calf splitsq thruster sldl suitdl sas cleanpr".split(" ");

export function exercise(id: string): Ex {
  const row = Object.prototype.hasOwnProperty.call(MOVE_DATA, id) ? MOVE_DATA[id] : undefined;
  if (typeof row !== "string") throw new Error("unknown exercise");
  const p = row.split("|"), fl = p[4];
  return { id, s: p[1], n: `${p[1]} - ${p[2]}`, p: p[2], f: p[3], t: fl.indexOf("t") >= 0, side: 0, r: 30, cue: p[13],
    alternate: fl.indexOf("a") >= 0, reverse: fl.indexOf("e") >= 0 ? "each" : fl.indexOf("h") >= 0 ? "half" : undefined,
    half: fl.indexOf("s") >= 0, overhead: fl.indexOf("v") >= 0, noisy: fl.indexOf("n") >= 0,
    level: +p[5], minIntensity: +p[6], lower: p[7] === "1", swing: p[8] === "1", substitute: p[9], effort: +p[10], region: p[11], up: p[12] };
}
export const COOL: Ex = { id: "cool", s: "BREATHE", n: "BELL DOWN, BREATHE", f: "breathe", t: true, side: 0, r: 0, effort: 0, cue: "Put the bell down. Breathe slowly, shake out the arms, stand tall." };
export const sideMark = (x: Ex, side: number) => !side ? "" : x.side === 2 ? side === 1 ? ">" : "<" : side === 1 ? "L" : "R";
export const frontName = (x: Ex, side: number, tw: (t: string) => number) => {
  const mark = sideMark(x, side);
  return mark && tw(`${x.s} ${mark}`) <= 39 ? `${x.s} ${mark}` : x.s;
};
export interface Circuit {
  id?: string; title?: string; name: string; rgb: string; level: string; ex: Ex[];
  warmup?: string; spec?: string;
}
let cached: Circuit | null = null;
let currentEx: Ex[] = [];
let currentPair: number[] = [];
function materialize(k: Circuit): void {
  if (cached === k) return;
  const tokens = (k.spec || "").split(" ").filter(Boolean);
  currentEx = tokens.map((token) => exercise(token.slice(0, -1)));
  currentPair = tokens.map((token) => Number(token.slice(-1)) || 1);
  cached = k;
}
function program(id: string, name: string, title: string, rgb: string, level: string, warmup: string, spec: string): Circuit {
  return { id, name, title, rgb, level, warmup, spec, get ex() { materialize(this); return currentEx; } };
}

export const CIRCUITS: Circuit[] = [
  program("recover", "RECOVERY", "Recovery", "#05FFA1", "EASY", "march around halo", "goodm1 rot1 halo2 hold2 calf3 chest3"),
  program("neck", "NECK", "Neck & shoulders", "#B967FF", "EASY", "halo around", "row1 shrug1 chest2 raise2 ohhold3 halo3"),
  program("wake", "WAKE UP", "Wake up", "#39FF14", "EASY", "march around halo", "squat1 rot1 dead2 ohhold2 press3 chop3"),
  program("posture", "POSTURE", "Posture", "#00F0FF", "EASY", "halo around goodm", "row1 ohhold1 shrug2 chest2 rdl3 raise3"),
  program("desk", "DESK RESET", "Desk reset", "#00F0FF", "EASY", "around halo goodm", "dead1 chest1 row2 press2 squat3 ohhold3"),
  program("rotation", "ROTATION", "Spine & rotation", "#FF71CE", "EASY", "around rot", "chop1 halo1 fig82 chest2 suitdl3 raise3"),
  program("hips", "HIPS", "Hips after sitting", "#FFB000", "EASY", "march around goodm", "lunge1 row1 rdl2 press2 calf3 ohhold3"),
  program("core", "CORE", "Core", "#B967FF", "EASY", "march around halo", "chop1 hold1 chest2 ohhold2 sldl3 around3"),
  program("quiet", "QUIET", "Quiet office", "#05FFA1", "EASY", "halo around", "squat1 press1 row2 chest2 rdl3 ohhold3"),
  program("lowceil", "LOW CEIL", "Low ceiling", "#FFF01F", "EASY", "around rot", "dead1 raise1 squat2 row2 shrug3 chest3"),
  program("pull", "PULL", "Pull", "#00F0FF", "MEDIUM", "around goodm", "rdl1 arow1 row2 shrug2 raise3 hold3"),
  program("press", "PRESS", "Press", "#FF71CE", "MEDIUM", "halo around", "press1 chest1 buo2 squat2 apress3 ohhold3"),
  program("pushpull", "PUSH PULL", "Push & pull", "#39FF14", "MEDIUM", "halo around", "row1 press1 arow2 chest2 dead3 ohhold3"),
  program("flow", "MY FLOW", "My flow", "#B967FF", "MEDIUM", "around halo", "pend1 chest1 press1"),
  program("full", "FULL BODY", "Full body", "#FFF01F", "MEDIUM", "around halo goodm", "squat1 row1 dead2 press2 chop3 hold3"),
  program("grip", "GRIP", "Grip & shoulder", "#FF6B1A", "HARD", "halo around", "buo1 hold1 suitdl2 shrug2 press3 ohhold3"),
  program("slow", "SLOW", "Slow strength", "#FFB000", "HARD", "halo goodm", "rdl1 press1 squat2 shrug2 ohhold3 hold3"),
  program("lift", "LIFT", "Afternoon lift", "#FF71CE", "MEDIUM", "around goodm", "swing1 chop1 press2 row2 squat3 hold3"),
  program("energy", "ENERGY", "Energy", "#FF6B1A", "MEDIUM", "halo around goodm", "swing1 chest1 press2 rot2 dead3 ohhold3"),
  program("strong", "STRONG", "Full body strong", "#FF2A6D", "HARD", "around halo", "swing1 arow1 lunge2 apress2 chop3 rdl3"),
];
export function programIndex(id: string): number {
  for (let i = 0; i < CIRCUITS.length; i++) if (CIRCUITS[i].id === id) return i;
  return -1;
}

export function programCompatible(k: Circuit, value?: unknown): boolean {
  const o = normalizeWorkoutOptions(value), id = k.id;
  if (o.intensity === 1) return id === "recover" || id === "wake" || id === "rotation" || id === "core";
  if (o.experience === "beginner" && (id === "grip" || id === "slow" || id === "strong")) return false;
  return !((id === "lift" || id === "energy" || id === "grip" || id === "strong") && o.intensity < 3);
}
export function nextProgram(current: number, value?: unknown): number {
  const at = Number.isInteger(current) && current >= 0 && current < CIRCUITS.length ? current : programIndex("desk") - 1;
  for (let d = 1; d <= CIRCUITS.length; d++) { const n = (at + d) % CIRCUITS.length; if (programCompatible(CIRCUITS[n], value)) return n; }
  return programIndex("recover");
}
export const COUNT_MS = 2500;
export const COUNT_STEP = 500;
export const MIN_COOL = 20000;
export const MIN_SESSION_MS = MIN_COOL;
export const MIN_MIN = 2;
export const MAX_MIN = 20;
export type Phase = "warmup" | "work" | "rest" | "cooldown";
export interface Step {
  cool: boolean; x: Ex; side: number; lead: number; ms: number; reps: number; round: number;
  phase?: Phase;

  rest?: number;
  block?: number;
  order?: number;

  src?: string;
}
export type Paces = Record<string, number>;
export const preparationMs = (s: Step): number => s.rest === undefined ? s.lead : s.rest;
export const stepMs = (s: Step): number => preparationMs(s) + s.ms;
export const stepAmount = (s: Step): string => (s.reps ? s.x.half ? `${s.reps / 2}/side` : `${s.reps}${s.x.alternate ? " alternating" : ""}` : `${Math.ceil(s.ms / 1000)} s`) + (s.x.side === 1 ? "/side" : s.x.side === 2 ? " each way" : "");
export function planMs(steps: Step[]): number { let total = 0; for (const s of steps) total += stepMs(s); return total; }

export const planRounds = (steps: Step[]): number => { let rounds = 0; for (const s of steps) if (s.phase === "work" || s.phase === undefined && !s.cool) rounds = Math.max(rounds, s.round + 1); return rounds; };

const half = (ms: number): number => Math.round(ms / 500) * 500;
const HEAVY_SKILL = " buo apress chop fig8 pend sas cleanpr ";

function denied(x: Ex, o: WorkoutOptions, k: Circuit): string {
  const id = x.id || "";
  if (k.id === "lowceil" && x.overhead) return "LOW CEILING";
  if (k.id === "quiet" && (x.swing || x.noisy || id === "march")) return "QUIET OFFICE";
  if (id === "pend" && k.id !== "flow") return "MY FLOW ONLY";
  if (o.bell === "heavy" && HEAVY_SKILL.indexOf(` ${id} `) >= 0) return "HEAVY BELL";
  if (x.swing && !o.swings) return "SWINGS OFF";
  if ((x.level || 0) > levelOf(o)) return "BEGINNER";
  if (id === "march" && levelOf(o) > 0) return "LEVEL";
  if ((x.minIntensity || 1) > o.intensity) return "LOW INTENSITY";
  return "";
}

function gate(id: string, o: WorkoutOptions, k: Circuit, climb = true): Ex | null {
  let x = exercise(id);
  if (climb && levelOf(o) === 2 && x.up && k.id !== "flow") { const u = exercise(x.up); if (!denied(u, o, k)) return u; }
  for (let guard = 0; guard < 8; guard++) {
    if (!denied(x, o, k)) return x;
    const next = x.substitute || "rot";
    if (next === x.id) break;
    x = exercise(next);
  }
  return denied(x, o, k) ? null : x;
}
function lowerCap(o: WorkoutOptions, sessionMs: number): number {
  return o.lower === "auto" ? sessionMs < 600000 ? 1 : 2 : Number(o.lower);
}
function paceMs(x: Ex, pace: Paces): number {
  const unit = pace[x.f] * 1000;
  if (!(unit > 0) || !Number.isFinite(unit) || unit > 20000) throw new Error("invalid exercise pace");
  return unit;
}
const swingCap = (o: WorkoutOptions): number => o.experience === "beginner" ? 15000 : o.intensity >= 5 ? 30000 : o.intensity >= 4 ? 25000 : 20000;

function workDose(x: Ex, target: number, pace: Paces, o: WorkoutOptions): { ms: number; reps: number } {
  if (x.t) return { ms: Math.max(20000, Math.min(45000, Math.floor(target / 500) * 500)), reps: 0 };
  const unit = paceMs(x, pace);
  const cap = x.swing ? swingCap(o) : 45000;
  const even = !!(x.alternate || x.reverse || x.half);
  const min = x.swing ? unit : 20000;
  let lo = Math.max(even ? 2 : 1, Math.ceil(min / unit));
  let hi = Math.floor(cap / unit);
  if (even) { if (lo % 2) lo++; hi -= hi % 2; }
  if (hi < lo) throw new Error("pace cannot fit work bounds");
  let reps = Math.floor(Math.min(target, cap) / unit);
  if (o.bell === "heavy" && (x.id === "halo" || x.id === "around" || x.id === "raise")) reps = Math.floor(reps * 0.8);
  if (even) reps -= reps % 2;
  reps = Math.max(lo, Math.min(hi, reps));
  return { ms: reps * unit, reps };
}
function cooldown(ms: number, round = 0): Step {
  return { phase: "cooldown", cool: true, x: COOL, side: 0, lead: 0, rest: 0, ms, reps: 0, round };
}

function warmup(k: Circuit, budget: number, pace: Paces, o: WorkoutOptions, lead: Ex | null): Step[] {
  const mob = { ...o, intensity: 1, swings: false };
  const ids = (k.warmup || "around halo").split(" ");
  if (ids.indexOf("around") < 0) ids.unshift("around");
  const PREP: Record<string, string> = { legs: "calf", hinge: "goodm", push: "halo", pull: "halo", core: "rot", shoulder: "halo" };
  const moves: Ex[] = [];
  for (const id of ids) {
    const x = gate(id, mob, k, false);
    if (x && !moves.some((m) => m.id === x.id)) moves.push(x);
  }

  const pot = k.id !== "flow" && lead && PREP[lead.region || ""] ? gate(PREP[lead.region || ""], mob, k, false) : null;
  if (pot && pot.id !== (lead && lead.id) && !moves.some((m) => m.id === pot.id)) moves.push(pot);
  if (!moves.length) throw new Error("no safe mobility");
  const slots = Math.max(1, Math.min(moves.length + 2, Math.floor(budget / 20000), Math.max(moves.length, Math.ceil(budget / 40000))));

  const at = lead ? moves.findIndex((m) => m.id === lead.id) : -1;
  if (at >= 0 && moves.length > 1 && (slots - 1) % moves.length === at) {
    const to = at + 1 < moves.length ? at + 1 : at - 1, x = moves[at];
    moves[at] = moves[to];
    moves[to] = x;
  }
  const out: Step[] = [];
  for (let j = 0; j < slots; j++) {
    const x = moves[j % moves.length], d = workDose(x, (budget - planMs(out)) / (slots - j), pace, mob);
    out.push({ phase: "warmup", cool: false, x, side: 0, lead: 0, rest: 0, ms: d.ms, reps: d.reps, round: 0 });
  }
  return out;
}
interface Pair { moves: { x: Ex; order: number; src: string }[]; index: number }

function pairsFor(k: Circuit, o: WorkoutOptions, cap: number, used: string[]): Pair[] {
  materialize(k);
  const authored = currentEx.slice(), pairNo = currentPair.slice();
  const out: Pair[] = [], seen: string[] = [];
  for (let j = 0; j < authored.length; j++) {
    const raw = authored[j], p = pairNo[j];
    let x = gate(raw.id || "", o, k);
    if (x && seen.indexOf(x.id || "") >= 0 && x.id !== raw.id) x = gate(raw.id || "", o, k, false);

    for (let guard = 0; x && seen.indexOf(x.id || "") >= 0 && x.substitute && guard < 6; guard++) x = gate(x.substitute, o, k, false);
    if (!x || seen.indexOf(x.id || "") >= 0) continue;
    if (x.lower && used.indexOf(x.id || "") < 0) {
      if (used.length >= cap) {

        const alt = gate(x.region === "legs" ? "calf" : "hold", o, k, false);
        if (!alt || alt.lower || seen.indexOf(alt.id || "") >= 0) continue;
        x = alt;
      } else used.push(x.id || "");
    }
    seen.push(x.id || "");
    let pair = out.length && out[out.length - 1].index === p ? out[out.length - 1] : null;
    if (!pair) { pair = { moves: [], index: p }; out.push(pair); }
    pair.moves.push({ x, order: j, src: raw.id || "" });
  }

  if (k.id !== "flow") for (const pair of out) pair.moves.sort((a, b) => (b.x.effort || 0) - (a.x.effort || 0) || a.order - b.order);
  return out;
}

function restRatio(o: WorkoutOptions): number {
  const L = levelOf(o), I = o.intensity;
  const lvl = L === 0 ? 0.3 : L === 2 ? 0.15 : 0.2;
  const intensity = I <= 2 ? 1.3 : I === 3 ? 1 : I === 4 ? L === 0 ? 0.9 : 0.8 : L === 0 ? 0.8 : 0.65;
  return Math.min(0.45, lvl * intensity * (o.rest === "short" ? 0.8 : o.rest === "long" ? 1.25 : 1));
}

const restCeiling = (o: WorkoutOptions, e: number): number => (levelOf(o) === 0 ? 30000 : levelOf(o) === 2 ? 15000 : 20000) * Math.max(1, e) / 3 * 2;
const boutTarget = (o: WorkoutOptions): number => Math.min(45000, (levelOf(o) === 0 ? 30000 : levelOf(o) === 2 ? 40000 : 35000) + (o.intensity >= 4 ? 5000 : 0));
const pairCount = (sessionMs: number): number => sessionMs < 600000 ? 1 : sessionMs < 900000 ? 2 : 3;

function dose(x: Ex, target: number, pace: Paces, o: WorkoutOptions): { ms: number; reps: number } {
  if (x.t) return { ms: Math.max(20000, Math.min(45000, Math.round(target / 500) * 500)), reps: 0 };
  const unit = paceMs(x, pace), q = x.alternate || x.reverse || x.half ? 2 : 1;
  const cap = x.swing ? swingCap(o) : 45000, min = x.swing ? unit * q : 20000;
  let reps = Math.round(target / unit / q) * q;
  const lo = Math.ceil(min / unit / q) * q, hi = Math.floor(cap / unit / q) * q;
  if (hi < lo) throw new Error("pace cannot fit work bounds");
  reps = Math.max(lo, Math.min(hi, reps));
  if (o.bell === "heavy" && (x.id === "halo" || x.id === "around" || x.id === "raise")) reps = Math.max(lo, Math.floor(reps * 0.8 / q) * q);
  return { ms: reps * unit, reps };
}

function mainPlan(k: Circuit, budget: number, pace: Paces, o: WorkoutOptions, sessionMs: number, used: string[], start: number, round: number): Step[] {
  const cap = lowerCap(o, sessionMs);
  const pairs = pairsFor(k, o, cap, used);
  if (!pairs.length || budget <= 0) return [];

  let first = 0;
  if (start > 0) {
    const at = pairs.findIndex((p) => p.moves.some((m) => m.order >= start));
    first = at < 0 ? 0 : at;
  }
  const n = Math.min(pairCount(sessionMs), pairs.length);
  const chosen = pairs.slice(0, n);
  if (first >= n) first = 0;
  const ordered = chosen.slice(first).concat(chosen.slice(0, first));
  const target = boutTarget(o);

  let work = budget * (1 - restRatio(o));
  const out: Step[] = [];
  const slots: { step: Step; weight: number; ceil: number }[] = [];
  for (let b = 0; b < ordered.length; b++) {
    const pair = ordered[b];
    let moves = pair.moves;
    const cycle = start > 0 && moves[moves.length - 1].order < start ? 1 : 0;

    const skip = b === 0 && start > 0 ? Math.max(0, moves.findIndex((mv) => mv.order >= start)) : 0;
    const share = work / (ordered.length - b);
    let rounds = 0, each = 0;
    const fit = (list: typeof moves, sk: number): void => {
      let gap = Infinity;
      for (let r = 1; r <= 40; r++) {
        const bodies = r * list.length - sk;
        if (bodies < 1) continue;
        const raw = (share - bodies * COUNT_MS) / bodies;
        if (raw < 20000) break;
        if (raw > 45000) { if (r === 40) { rounds = r; each = 45000; } continue; }
        if (Math.abs(raw - target) < gap) { gap = Math.abs(raw - target); rounds = r; each = raw; }
      }
    };
    fit(moves, skip);
    if (!rounds && moves.length > 1 && !skip) { moves = moves.slice(0, 1); fit(moves, 0); }
    if (!rounds) continue;
    let effort = 0; for (const mv of moves) effort += mv.x.effort || 1;
    effort /= moves.length;
    const restAfter = (moves[moves.length - 1].x.effort || 1) > 1;
    let carry = 0, spent = 0;
    for (let q = 0; q < rounds; q++) for (let j = q ? 0 : skip; j < moves.length; j++) {
      const mv = moves[j], d = dose(mv.x, each + carry, pace, o);
      carry += each - d.ms;
      const step: Step = { phase: "work", cool: false, x: mv.x, side: 0, lead: COUNT_MS, rest: COUNT_MS, ms: d.ms, reps: d.reps, round: round + q + cycle, block: pair.index - 1, order: mv.order, src: mv.src };
      if (j === (q ? 0 : skip)) {

        if (q ? restAfter : out.length || !restAfter || rounds === 1) slots.push({ step, weight: (q ? 1 : 1.5) * effort, ceil: restCeiling(o, effort) * (q ? 1 : 1.5) });
      }
      out.push(step);
      spent += COUNT_MS + d.ms;
    }
    work -= spent;
  }

  let pool = budget - planMs(out);
  let total = 0; for (const sl of slots) total += sl.weight;
  for (let pass = 0; pass < 3 && total > 0 && pool >= 500; pass++) {
    let next = 0;
    const share = pool;
    for (const sl of slots) {
      const room = Math.floor((sl.ceil - ((sl.step.rest || 0) - COUNT_MS)) / 500) * 500;
      if (room <= 0) continue;
      const add = Math.min(room, Math.floor(share * sl.weight / total / 500) * 500);
      sl.step.rest = (sl.step.rest || 0) + add; pool -= add;
      if (room - add > 0) next += sl.weight;
    }
    total = next;
  }
  return out;
}
function validateBudget(totalMs: number): void {
  if (!(totalMs > 0) || !Number.isFinite(totalMs) || totalMs > MAX_MIN * 60000) throw new Error("session length outside 0-20 minutes");
}

const MIN_BREATHE_MS = 30000;
const coolBudget = (totalMs: number): number => half(Math.max(30000, Math.min(90000, 30000 + 0.05 * (totalMs - 120000))));
const warmBudget = (totalMs: number): number => half(Math.max(40000, Math.min(150000, 0.15 * totalMs)));
function firstLead(k: Circuit, o: WorkoutOptions, sessionMs: number): Ex | null {
  const pairs = pairsFor(k, o, lowerCap(o, sessionMs), []);
  return pairs.length ? pairs[0].moves[0].x : null;
}
export function plan(k: Circuit, totalMs: number, pace: Paces, value?: unknown): Step[] {
  validateBudget(totalMs);
  const o = normalizeWorkoutOptions(value);
  if (totalMs < 120000) return [cooldown(totalMs)];
  if (!k || !k.spec) throw new Error("invalid program");
  const out = warmup(k, warmBudget(totalMs), pace, o, firstLead(k, o, totalMs));
  const room = totalMs - planMs(out);
  let budget = Math.max(0, room - coolBudget(totalMs));
  let work = mainPlan(k, budget, pace, o, totalMs, [], 0, 0);

  for (let n = 0; n < 4 && work.length && room - planMs(work) < MIN_BREATHE_MS; n++) {
    budget = Math.max(0, budget - Math.ceil((MIN_BREATHE_MS - room + planMs(work)) / 500) * 500);
    work = mainPlan(k, budget, pace, o, totalMs, [], 0, 0);
  }
  out.push(...work);
  out.push(cooldown(totalMs - planMs(out), work.length ? work[work.length - 1].round : 0));
  return out;
}
export interface ReplanContext { sessionMs?: number; lowerUsed?: string[]; warmup?: boolean }

export function planRemainder(k: Circuit, totalMs: number, pace: Paces, start = 0, round = 0, value?: unknown, context: ReplanContext = {}): Step[] {
  validateBudget(totalMs);
  if (totalMs < MIN_COOL) throw new Error("remaining budget too short");
  const o = normalizeWorkoutOptions(value);
  const sessionMs = context.sessionMs || totalMs;
  if (!k || !k.spec || !Number.isInteger(start) || start < 0 || !Number.isInteger(round) || round < 0) throw new Error("invalid remaining program cursor");
  if (totalMs < 120000) return [cooldown(totalMs, round)];
  const used = (context.lowerUsed || []).slice();
  const out = context.warmup ? warmup(k, Math.min(warmBudget(sessionMs), Math.max(20000, totalMs - 60000 - coolBudget(totalMs))), pace, o, firstLead(k, o, sessionMs)) : [];
  const cd = Math.min(totalMs, Math.max(MIN_COOL, coolBudget(Math.min(sessionMs, totalMs))));
  const work = mainPlan(k, Math.max(0, totalMs - planMs(out) - cd), pace, o, sessionMs, used, start, round);
  out.push(...work);
  out.push(cooldown(totalMs - planMs(out), work.length ? work[work.length - 1].round : round));
  return out;
}

export function previewInfo(k: Circuit, steps: Step[], value?: unknown): { split: string; reason: string } {
  if (!steps.length) return { split: "NEED 20 S TO START", reason: "" };
  const o = normalizeWorkoutOptions(value);
  let move = 0, recovery = 0, reason = "";
  for (const st of steps) { recovery += preparationMs(st); if (st.cool || st.phase === "rest") recovery += st.ms; else move += st.ms; }
  const clock = (ms: number) => { const sec = Math.floor(ms / 1000); return `${Math.floor(sec / 60)}:${sec % 60 < 10 ? "0" : ""}${sec % 60}`; };
  const split = `MOVE ${clock(move)} REST ${clock(Math.ceil((move + recovery) / 1000) * 1000 - Math.floor(move / 1000) * 1000)}`;
  const work = steps.filter((st) => st.phase === "work");
  if (!work.length) reason = steps.every((st) => st.cool) ? "SHORT BREAK: BELL DOWN, BREATHE" : "WARM-UP ONLY";
  else {
    for (const st of work) {
      if (!st.src || st.src === st.x.id) continue;
      const raw = exercise(st.src);
      const up = levelOf(o) === 2 && raw.up === st.x.id;
      const why = up ? "ADVANCED" : denied(raw, o, k) || (raw.lower ? "LEG LIMIT" : "SUBSTITUTE");
      reason = `${raw.s}>${st.x.s}: ${why === "LEVEL" ? "BEGINNER ONLY" : why}`;
      break;
    }
    if (!reason && k.spec) {

      const pairs = Math.min(pairCount(move + recovery), 3);
      materialize(k);
      for (let j = 0; j < currentEx.length; j++) {
        if (currentPair[j] > pairs || !currentEx[j].lower) continue;
        if (!work.some((st) => st.order === j)) { reason = `LEG LIMIT: ${currentEx[j].s} OMITTED`; break; }
      }
    }
  }
  if (!reason && o.lower === "0") reason = "NO LEG WORK; MOBILITY STAYS";
  if (!reason && k.id === "lowceil") reason = "LOW CEILING: NO OVERHEAD";
  return { split, reason };
}
