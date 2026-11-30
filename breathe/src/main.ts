import { Painter, runApp, anim, back, countdown, segs, deferSound, stopSound, txt, terminal, textWidth, wrapWidth, readSettings, load, save, today, c, grey, NEON, type Element } from "@shared/painter";
import { PROGRAMS, RENAMED, STAGES, plan, planMs, creditMs, choices, where as locate, section, figSection, figStill, clipOf, holdCues, cycleMs, type Kind, type Program, type Step, type Where } from "../lib/programs";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const RUN_MS = 500;
const MIN_TICK = 40;
const IDLE_MS = 1000;

const GAP_MS = 5000;
const MAX_FINISH_GAP_MS = 15000;
const GUARD_MS = 1000;
const LENGTHS = [1, 2, 3, 4, 5, 7, 10, 15];
const STORE = "breathe";

const DEFAULTS = { sound: true, sounds: "breath", light: true, fast: true };
let settings = DEFAULTS;

const painter = new Painter(APP, { hold: true });

const COLORS: Record<Kind, string> = { in: "#FFA860", hold: "#FFD84A", out: "#FF5C80", rest: "#38D8B0" };
const EASY = "#B0E070";

const STAGE_COLOR = ["", EASY, NEON.amber, "#FFC070", NEON.orange, NEON.pink];
const DONE = EASY;
const WHITE = c(NEON.white);
const GRAY = c("#A0A0A0");

const X0 = 18;
const BAND_X = 22;
const WORD_X = 36;
const BAND_Y = 10;

// State

type Mode = "list" | "length" | "run" | "pause" | "done";

let mode: Mode = "list";
let prog = 0;
let choice = 3;
let steps: Step[] = [];
let sessionMs = 0;
let endMs = 0;
let lastTick = 0;
let leftEnd = 0;
let doneAt = 0;
let doneClock = 0;
let completed = false;
let lastKey = -1;
let cueNext = 0;
let app: ReturnType<typeof runApp> | null = null;

let total = 0;
let lastDay = "";
let dayCount = 0;
let streak = 0;
let saved: Record<string, number> = {};

const P = (): Program => PROGRAMS[prog];
const two = (n: number) => (n < 10 ? "0" : "") + n;
const mmss = (s: number) => `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`;

const clock2 = (s: number) => `${two(Math.floor(s / 60))}:${two(Math.floor(s % 60))}`;
const visible = (i: number) => settings.fast || !PROGRAMS[i].fast;
const unitName = (p: Program) => (p.phases ? (p.cycles ? "CYCLES" : "MIN") : "ROUNDS");

function yesterday(): string {
  const d = new Date();
  const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return `${y.getFullYear()}-${two(y.getMonth() + 1)}-${two(y.getDate())}`;
}
const todayCount = () => (lastDay === today() ? dayCount : 0);
const liveStreak = () => (lastDay === today() || lastDay === yesterday() ? streak : 0);
const whole = (v: unknown, max: number) => (typeof v === "number" && v >= 0 && v <= max ? Math.floor(v) : 0);

function options(p: Program): number[] {
  const [, lo, hi] = choices(p);
  const out: number[] = [];
  if (p.phases && !p.cycles) { for (const m of LENGTHS) if (m >= lo && m <= hi) out.push(m); }
  else for (let n = lo; n <= hi; n++) out.push(n);
  return out;
}
const defaultChoice = (p: Program) => choices(p)[0];
function pick(i: number): void {
  prog = i;
  const p = P();
  const s = saved[p.name];
  choice = typeof s === "number" && options(p).indexOf(s) >= 0 ? s : defaultChoice(p);
}

function restore(): void {
  const s = load(STORE, { pattern: "BOX", minutes: 4, total: 0, day: "", count: 0, streak: 0, choices: {} as Record<string, number> });

  let name = String(s.pattern).toUpperCase();
  name = RENAMED[name] || name;
  let found = -1;
  for (let i = 0; i < PROGRAMS.length; i++) if (PROGRAMS[i].name === name && visible(i)) found = i;
  if (found < 0) for (let i = 0; i < PROGRAMS.length; i++) if (PROGRAMS[i].name === "BOX") found = i;
  saved = {};
  const ch = s.choices && typeof s.choices === "object" ? s.choices : {};
  for (const k in ch) if (typeof ch[k] === "number") saved[k] = ch[k];
  if (saved[PROGRAMS[found].name] === undefined && typeof s.minutes === "number") saved[PROGRAMS[found].name] = s.minutes;
  pick(found);
  total = whole(s.total, 1e7);
  lastDay = typeof s.day === "string" && /^\d{4}-\d\d-\d\d$/.test(s.day) ? s.day : "";
  dayCount = whole(s.count, 1e4);
  streak = whole(s.streak, 1e5);
}

function persist(): void {
  saved[P().name] = choice;
  save(STORE, { pattern: P().name, minutes: choice, total, day: lastDay, count: dayCount, streak, choices: saved });
}

function record(): void {
  const t = today();
  if (lastDay === t) dayCount += 1;
  else {
    streak = lastDay === yesterday() ? streak + 1 : 1;
    dayCount = 1;
    lastDay = t;
  }
  total += 1;
}

const where = (ms: number): Where => locate(steps, ms);

let shownKey = -1;
let shownLen = 0;
function shownMs(): number {
  const key = prog * 1000 + choice;
  if (key !== shownKey) {
    shownKey = key;
    shownLen = planMs(plan(P(), choice));
  }
  return shownLen;
}

function kindOf(w: Where): Kind {
  const st = w.step;
  if (st.t === "pat") return (st.phases || [])[w.ph].kind;
  if (st.t === "hold") return st.full ? "hold" : "rest";
  if (st.t === "out") return "out";
  return "in";
}

function wordOf(w: Where): string {
  const st = w.step;
  return st.t === "pat" ? (st.phases || [])[w.ph].label : st.word;
}

function numberOf(w: Where, ms: number): number {
  const st = w.step;
  if (st.t === "pace" || st.t === "easy") return Math.max(1, Math.round((st.at + st.ms - w.start) / st.unit));
  const end = st.t === "pat" ? w.start + w.len : st.at + st.ms;
  return Math.max(1, Math.ceil((end - ms) / 1000 - 0.001));
}

function wordColor(w: Where): string {
  const st = w.step;
  if (st.t === "easy" || st.t === "count") return EASY;
  if (st.t === "pace" || st.t === "fast") return STAGE_COLOR[P().stage];
  return COLORS[kindOf(w)];
}

function counter(w: Where): string {
  const st = w.step;
  if (st.t === "pat" && P().phases) return `${Math.min(w.unit + 1, Math.round(st.ms / st.unit))}/${Math.round(st.ms / st.unit)}`;
  const rounds = choice;
  return st.round ? `${st.round}/${rounds}` : st.at === 0 ? `0/${rounds}` : `${rounds}/${rounds}`;
}

// Front

function lines(l1: string, l2: string): Element[] {
  return [txt("l1", 71, 0, l1, "small", WHITE, "top_right"), txt("l2", 71, 7, l2, "small", GRAY, "top_right")];
}

const figure = (sec: string): Element => anim("fig", 0, 0, "breather.anim", { section: sec, loop: true });

function front(): Element[] {
  const p = P();
  const stageRgb = STAGE_COLOR[p.stage];
  if (mode === "list") {

    const len = `${Math.round(shownMs() / 60000)} MIN`;
    return [
      figure(figStill(p, false)),
      txt("name", X0, 0, p.name, "small", WHITE),
      txt("l1", 71, 0, String(prog + 1), "small", GRAY, "top_right"),
      txt("time", X0, 7, STAGES[p.stage], "small", c(stageRgb)),
      txt("l2", 71, 7, len, "small", GRAY, "top_right"),
    ];
  }
  if (mode === "length") {
    return [figure(figStill(p, false)), segs("num", X0, 2, String(choice), NEON.white, { ghost: 0 })]
      .concat(lines(unitName(p), p.phases && !p.cycles ? "Press OK" : mmss(shownMs() / 1000)));
  }
  if (mode === "done") {
    return [
      figure("dn"),
      txt("word", X0, -1, completed ? "DONE" : "ENDED", "bold", c(DONE)),
      txt("stat", X0, 8, `${mmss(sessionMs / 1000)}  TODAY ${todayCount()}`, "small", GRAY),
    ];
  }
  const w = where(sessionMs);
  if (mode === "pause") {
    return [
      figure(w.step.t === "pat" && w.step.fig ? `z${w.step.fig}` : "pz"),
      txt("word", WORD_X, -1, "PAUSE", "bold", WHITE, "top_mid"),
      anim("band", BAND_X, BAND_Y, "band.anim", { section: "pz", loop: true }),
      txt("count", 71, 9, counter(w), "small", GRAY, "top_right"),
    ];
  }
  const sec = section(w.step, w.ph, w.unit);
  return [
    figure(figSection(w.step, w.ph, w.unit)),
    txt("word", WORD_X, -1, wordOf(w), "bold", c(wordColor(w)), "top_mid"),
    txt("secs", 71, -1, String(numberOf(w, sessionMs)), "bold", WHITE, "top_right"),
    anim("band", BAND_X, BAND_Y, "band.anim", { section: sec, loop: true }),
    txt("count", 71, 9, counter(w), "small", GRAY, "top_right"),
  ];
}

const LEFT_Y = 39;
const LEFT_X = 2 + textWidth("LEFT ");

function stats(): string {
  return `TODAY ${todayCount()}  STREAK ${liveStreak()} d  ALL ${total}`;
}

function guidance(w: Where): string {
  const st = w.step;
  if (st.t === "hold") return st.lift ? "GENTLE LIFT, NO STRAINING" : "BREATHE WHENEVER YOU NEED TO";
  if (st.t === "easy") return st.at === 0 ? "SIT TALL, BREATHE NORMALLY" : P().stage >= 4 ? "EASY BREATHS. STAND UP SLOWLY" : "EASY BREATHS BY THE NOSE";
  if (st.t === "count") return "GET READY: IN THREE, TWO, ONE";
  return P().how;
}

function nextWord(w: Where): string {
  const st = w.step;
  if (st.t === "pat" && st.phases) {
    const ph = st.phases[(w.ph + 1) % st.phases.length];
    return `${ph.label} ${ph.sec}`;
  }
  const n = steps[w.i + 1];
  return n ? (n.t === "pat" && n.phases ? n.phases[0].label : n.word) : "END";
}

function backPanel(): Element[] {
  const p = P();
  const keyFont = "small" as const;
  let out: Element[];
  let clock = false;
  const len = mode === "list" || mode === "length" ? mmss(shownMs() / 1000) : "";
  if (mode === "list") {
    const about = wrapWidth(p.about).slice(0, 2);
    while (about.length < 2) about.push("");
    const shape = p.phases ? p.phases.map((ph) => `${ph.label} ${ph.sec}`).join("  ") : `${choice} ROUNDS  ${len}`;
    out = terminal({
      title: "BREATHE",
      right: `${prog + 1}/${PROGRAMS.length} ${STAGES[p.stage]}`,
      lines: [`> ${p.name}`, shape].concat(about, [p.caution || `${choice} ${unitName(p)} = ${len}`, stats()]),
      bright: 2,
      keys: "WHEEL program  OK length  START go",
      keysFont: keyFont,
    });
  } else if (mode === "length") {
    out = terminal({
      title: "BREATHE",
      right: "LENGTH",
      big: `${choice} ${unitName(p)}`,
      lines: [`> ${p.name}  ${len}`, p.phases ? `CYCLE ${cycleMs(p) / 1000} s` : `${STAGES[p.stage]}  ${choice} ROUNDS`, p.caution || "", stats()],
      keys: "WHEEL length  OK go  BACK list",
      keysFont: keyFont,
    });
  } else if (mode === "done") {
    out = terminal({
      title: "BREATHE",
      right: completed ? "DONE" : "ENDED",
      big: completed ? "WELL DONE" : "ENDED",
      lines: [`> ${p.name}  ${mmss(sessionMs / 1000)}`, p.stage >= 4 ? "STAND UP SLOWLY" : "", "", stats()],
      keys: "START again  OK list",
      keysFont: keyFont,
    });
  } else {
    const w = where(sessionMs);
    const running = mode === "run";
    clock = running;
    const st = w.step;
    out = terminal({
      title: "BREATHE",
      right: p.name,
      big: running ? `${wordOf(w)}  ${numberOf(w, sessionMs)}` : "PAUSED",
      lines: [
        `> ${p.phases ? "CYCLE" : st.round ? "ROUND" : st.word} ${counter(w)}`,
        running ? "LEFT" : `LEFT ${clock2(Math.ceil((endMs - sessionMs) / 1000))}`,
        running ? `NEXT ${nextWord(w)}` : "BREATHE SLOWLY. START TO GO ON",
        running ? guidance(w) : "STOP IF TINGLING OR FAINT",
      ],
      keys: running ? (st.t === "hold" ? "OK breathe  START pause  BACK end" : "OK/START pause  BACK end") : "OK/START resume  BACK end",
      keysFont: keyFont,
    });
  }

  out.push(back(countdown("b_left", LEFT_X, LEFT_Y, clock ? leftEnd : 0, { color: clock ? grey(9) : "#000000FF", z: clock ? 5 : 0 })));
  return out;
}

function frame(): Element[] {
  return front().concat(backPanel());
}

const voice = () => (!settings.sound ? "off" : settings.sounds === "tone" || settings.sounds === "off" ? settings.sounds : "breath");

function play(name: string): void {
  if (voice() === "off") return;
  deferSound(APP, name);
}

function hush(): void {
  stopSound(APP);
}

let noteKey = -1;

function toneNote(w: Where, ms: number): void {
  const st = w.step;
  if (st.t !== "pat" || !st.phases) return;
  const ph = st.phases[w.ph];
  if (ph.kind !== "in" && ph.kind !== "out") return;
  const k = Math.floor((ms - w.start) / 1000);
  const key = w.key * 100 + k;
  if (k >= ph.sec || key === noteKey) return;
  noteKey = key;
  const from = st.phases[(w.ph + st.phases.length - 1) % st.phases.length].open;
  const fill = from + (ph.open - from) * Math.min(1, (k + 1) / ph.sec);
  play(`tone${Math.max(0, Math.min(6, Math.round(fill * 6)))}`);
}

function cue(w: Where, newStep: boolean): void {
  const v = voice();
  const clip = clipOf(w.step, w.ph, w.unit);
  if (v === "breath" && clip) play(clip[0]);
  else if (v === "tone") {
    const t = w.step.t;
    if (t === "pat") toneNote(w, w.start);
    else if (t === "pace") play("tone3");
    else if (t === "fast") play("tone5");
    else if (t === "in") play("tone6");
    else if (t === "out") play("tone0");
    else if (clip && /^(hold|rest|rise|tick)/.test(clip[0])) play(clip[0]);
  }
  const phLong = w.step.t !== "pat" || ((w.step.phases || [])[w.ph]?.sec || 0) >= 1;
  if (settings.light && (newStep || w.step.t === "pat") && phLong) painter.led(COLORS[kindOf(w)]);
}

function cueEnd(): void {
  if (voice() !== "off") play("bowl");
  if (settings.light) painter.led(DONE);
}

function nextEventIn(ms: number): number {
  const w = where(ms);
  let next = w.start + w.len;
  if (w.step.t === "hold") {
    const cues = holdCues(w.step);
    if (cueNext < cues.length) next = Math.min(next, w.step.at + cues[cueNext][0]);
  }
  if (voice() === "tone" && w.step.t === "pat") next = Math.min(next, w.start + (Math.floor((ms - w.start) / 1000) + 1) * 1000);
  return Math.max(MIN_TICK, Math.min(RUN_MS, next - ms + 5));
}

function schedule(): void {
  if (!app) return;
  if (mode !== "run") { app.setTick(IDLE_MS); return; }
  app.setTick(nextEventIn(sessionMs));
}

function enter(w: Where): void {
  const newStep = lastKey < 0 || Math.floor(lastKey / 100000) !== w.i;
  lastKey = w.key;
  if (newStep) cueNext = 0;
  if (w.step.t === "hold") {
    const cues = holdCues(w.step);
    while (cueNext < cues.length && w.step.at + cues[cueNext][0] <= sessionMs) cueNext++;
  }
  cue(w, newStep);
}

function go(): void {
  if (mode === "run" || mode === "pause") return;
  steps = plan(P(), choice);
  endMs = planMs(steps);
  sessionMs = 0;
  lastTick = Date.now();
  lastKey = -1;
  cueNext = 0;
  completed = false;
  mode = "run";
  leftEnd = lastTick + endMs;
  enter(where(0));
  persist();
  schedule();
}

function pauseOrResume(): void {
  if (mode !== "run" && mode !== "pause") return;
  if (mode === "run") {
    mode = "pause";
    hush();
    schedule();
    return;
  }

  const w = where(sessionMs);
  lastTick = Date.now();
  lastKey = -1;
  mode = "run";
  sessionMs = w.start;
  leftEnd = lastTick + endMs - sessionMs;
  enter(w);
  schedule();
}

function breatheNow(): void {
  const w = where(sessionMs);
  if (mode !== "run" || w.step.t !== "hold") return;
  const cut = w.step.at + w.step.ms - sessionMs;
  if (cut > 0) {

    w.step.ms -= cut;
    for (let k = w.i + 1; k < steps.length; k++) steps[k].at -= cut;
    endMs -= cut;
  }
  sessionMs = w.step.at + w.step.ms;
  const n = where(sessionMs);
  lastTick = Date.now();
  leftEnd = lastTick + endMs - sessionMs;
  if (sessionMs >= endMs) return finish(true);
  enter(n);
  schedule();
}

function finish(ran: boolean): void {
  if (mode !== "run" && mode !== "pause") return;
  completed = ran;
  if (ran) sessionMs = endMs;
  mode = "done";
  doneAt = doneClock = Date.now();
  if (ran || sessionMs >= creditMs(steps)) record();
  persist();
  if (ran) cueEnd();
  else hush();
  app?.setTick(IDLE_MS);
}

function resultGuarded(): boolean {
  const now = Date.now();
  if (now < doneClock) doneAt += now - doneClock;
  doneClock = now;
  return now - doneAt < GUARD_MS;
}

function tick(): void {
  if (mode === "done") { resultGuarded(); return; }
  if (mode !== "run") return;
  const now = Date.now();
  const elapsed = now - lastTick;
  if (elapsed > GAP_MS) {

    if (elapsed <= MAX_FINISH_GAP_MS && endMs - sessionMs <= GAP_MS) return finish(true);

    lastTick = now;
    leftEnd = now + endMs - sessionMs;
    mode = "pause";
    hush();
    schedule();
    return;
  }
  sessionMs += Math.max(0, elapsed);
  if (elapsed < 0) leftEnd = now + endMs - sessionMs;
  lastTick = now;
  if (sessionMs >= endMs) return finish(true);
  const w = where(sessionMs);
  if (w.key !== lastKey) {

    enter(w);
  } else if (voice() === "tone" && w.step.t === "pat") {
    toneNote(w, sessionMs);
  } else if (w.step.t === "hold") {
    const cues = holdCues(w.step);
    let clip = "";
    while (cueNext < cues.length && w.step.at + cues[cueNext][0] <= sessionMs) clip = cues[cueNext++][1];
    if (clip) {
      const tonal = /^(tick|call)/.test(clip);
      if (voice() === "breath" || (voice() === "tone" && tonal)) play(clip);
    }
  }
  schedule();
}

function step(d: number): void {

  let i = prog;
  for (let k = 0; k < PROGRAMS.length; k++) {
    i = (i + (d > 0 ? 1 : PROGRAMS.length - 1)) % PROGRAMS.length;
    if (visible(i)) break;
  }
  pick(i);
}

function main(): void {
  restore();
  app = runApp({
    app: APP,
    tickMs: IDLE_MS,
    painter,
    frame,
    tick,
    drawOnInput: true,
    onExit: () => {
      persist();
      hush();
    },
    onBack: () => {
      const before = mode;
      tick();
      if (before !== "done" && mode === "done") return true;
      if (mode === "list") return false;
      if (mode === "run" || mode === "pause") {
        if (sessionMs >= creditMs(steps)) finish(false);
        else {
          hush();
          mode = "list";
          app?.setTick(IDLE_MS);
        }
      } else mode = "list";
      return true;
    },
    input: (e) => {
      if (e.key === "encoder" || e.action === "short") {
        const running = mode === "run";
        tick();
        if (running && mode === "pause") return;
      }
      if (mode === "done" && resultGuarded()) return;
      if (e.key === "encoder") {
        if (mode === "done") { mode = "list"; return; }
        const d = e.delta > 0 ? 1 : -1;
        if (mode === "length") {
          const o = options(P());
          const k = Math.max(0, Math.min(o.length - 1, o.indexOf(choice) + d));
          choice = o[k];
        } else if (mode === "list") step(d);
        return;
      }
      if (e.action !== "short" || (e.key !== "ok" && e.key !== "start")) return;
      if (mode === "done") {
        if (e.key === "start") go();
        else mode = "list";
      } else if (mode === "list") {
        if (e.key === "start") go();
        else mode = "length";
      } else if (mode === "length") go();
      else if (mode === "run" && e.key === "ok" && where(sessionMs).step.t === "hold") breatheNow();
      else pauseOrResume();
    },
  });
}

readSettings(APP, DEFAULTS).then((s) => {
  settings = s;
  main();
}).catch((error: unknown) => console.error(`${APP}: startup: ${String(error)}`));
