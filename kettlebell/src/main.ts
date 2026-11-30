import { Painter, runApp, anim, txt, scrolltxt, segs, segWidth, countdown, rect, textWidth, back, grey, shade, NEON, deferSound, stopSound, terminal, wrapWidth, readSettings, load, save, today, c, clamp, type Element } from "@shared/painter";
import { CIRCUITS, MIN_MIN, MAX_MIN, MIN_SESSION_MS, plan, previewInfo, planRounds, COOL, DEFAULT_WORKOUT, normalizeWorkoutOptions, programIndex, programCompatible, nextProgram, type Circuit } from "../lib/circuits";
import { PACE, LAYOUT, FIG_Y, figSection, familySpan, stillSpan } from "../lib/picts";
import { Coach, mmss, earnedSession, type Summary } from "../lib/coach";
import { readBusy, type BusyInfo } from "../lib/busy";
import { sessionLength } from "../lib/length";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const RUN_MS = 500;
const IDLE_MS = 1000;
const GUARD_MS = 1000;
const STORE = "kettlebell";

const DEFAULTS = { sound: true, count_beeps: true, rep_clicks: true, recovery_music: true, light_cues: true, length: "busy", program: "rotate", experience: "intermediate", intensity: "3", lower: "auto", swings: true, rest: "normal", bell: "light" };
let settings = DEFAULTS;
let workout = DEFAULT_WORKOUT;
let programSource = "";
let resultName = "";
let busy: BusyInfo = { type: "", workMs: 0, restMs: 0, phase: "", leftMs: 0, paused: false, at: 0 };

const painter = new Painter(APP, { hold: true });
const GRAY = c("#A0A0A0");

type Mode = "list" | "length" | "run" | "choose" | "done";
let mode: Mode = "list";
let cur = 0;
let committedProgram = 0;
let pendingProgram = false;
let candidate = 0;
let minutes = 5;
let selectedMs = 300000;
let liveBudget = false;
let snapshotAvailable = true;
let manualChoice = false;
let sourceKey = "";
let source = "";
let result: Summary = { sec: 0, moves: 0, rounds: 0, plannedRounds: 0, completed: false, activeMs: 0, bodyMs: 0, workMs: 0 };
let doneAt = 0;
let guardStamp = 0;
function resultGuard(now = Date.now()): boolean {
  if (now < guardStamp) doneAt += now - guardStamp;
  guardStamp = now;
  return now - doneAt < GUARD_MS;
}
let app: ReturnType<typeof runApp> | null = null;

const stats = load(STORE, { v: 0, last: -1, sessions: 0, day: "", today: 0, streak: 0, lastDay: "", prefMs: 0, prefSource: "", lastId: "", programSource: "", manualProgram: "", manualProgramSource: "" });

const play = (name: string, options?: Parameters<typeof deferSound>[2]) => {
  if (settings.sound) deferSound(APP, name, options);
};

const KIT = { txt, scrolltxt, segs, segWidth, anim, countdown, rect, textWidth, wrapWidth, terminal, back, grey, c, shade, NEON };
const coach = new Coach(KIT, {
  play,
  led: (rgb) => { if (settings.light_cues) painter.led(rgb); },
  stop: () => stopSound(APP),
  get ticks() {
    return settings.count_beeps;
  },
  get clicks() {
    return settings.sound && settings.rep_clicks;
  },
  get recoveryMusic() {
    return settings.sound && settings.recovery_music;
  },
  finished,
});

const K = (): Circuit => CIRCUITS[mode === "choose" ? candidate : cur];
let previewKey = "";
let previewSteps: ReturnType<typeof plan> = [];
let previewDetail = { split: "", reason: "" };
function preview(): ReturnType<typeof plan> {
  const ms = mode === "choose" ? coach.left() : selectedMs;
  const key = `${mode}:${mode === "choose" ? candidate : cur}:${ms}`;
  if (key !== previewKey) { previewKey = key; previewSteps = mode === "choose" ? coach.previewProgram(candidate) : ms >= MIN_SESSION_MS ? plan(K(), ms, PACE, workout) : []; previewDetail = previewInfo(K(), previewSteps, workout); }
  return previewSteps;
}
function clearPreview(): void { previewSteps = []; previewKey = ""; }
function previewMoves(): string {
  const names: string[] = [];
  const steps = preview();
  const hasMain = steps.some((step) => step.phase === "work");
  for (const step of steps) if (!step.cool && (!hasMain || step.phase === "work") && names.indexOf(step.x.s) < 0) names.push(step.x.s);
  return wrapWidth(`MOVES ${names.length ? names.join(", ") : "BELL DOWN, BREATHE"}`)[0];
}
const optionLine = () => `${workout.experience.toUpperCase()} I${workout.intensity} REST ${workout.rest.toUpperCase()}`;
const equipmentLine = () => `${workout.bell.toUpperCase()} BELL ${workout.swings ? "SWINGS: clear 2 m arc" : "SWINGS OFF"}`;

const two = (n: number) => (n < 10 ? "0" : "") + n;

function yesterday(): string {
  const d = new Date();
  const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return `${y.getFullYear()}-${two(y.getMonth() + 1)}-${two(y.getDate())}`;
}
const todayCount = () => (stats.day === today() ? stats.today : 0);
const streakNow = () => (stats.lastDay === today() || stats.lastDay === yesterday() ? stats.streak : 0);
function persist(): void {
  stats.last = committedProgram;
  stats.lastId = CIRCUITS[committedProgram].id || "";
  stats.programSource = programSource;
  save(STORE, stats);
}

function rememberProgram(): void {
  committedProgram = cur;
  pendingProgram = false;
  stats.manualProgram = CIRCUITS[cur].id || "";
  stats.manualProgramSource = settings.program;
}

function useNativeProgram(): void {
  stats.manualProgram = stats.manualProgramSource = "";
  const fixed = programIndex(settings.program);
  cur = fixed >= 0 ? fixed : programCompatible(CIRCUITS[committedProgram], workout) ? committedProgram : nextProgram(committedProgram, workout);
  committedProgram = cur;
  pendingProgram = false;
  clearPreview();
  persist();
}

function lengthNow(now = Date.now()) {
  return sessionLength(settings.length, busy, now, snapshotAvailable);
}
function useDefault(): void {
  const d = lengthNow();
  const remembered = stats.prefSource === sourceKey && typeof stats.prefMs === "number" && stats.prefMs >= MIN_SESSION_MS && stats.prefMs <= MAX_MIN * 60000;
  const preferWheel = remembered && (!d.live || manualChoice);
  selectedMs = preferWheel ? Math.floor(stats.prefMs) : d.ms;
  minutes = Math.ceil(selectedMs / 60000);
  source = preferWheel ? "remembered wheel choice" : d.from;
  liveBudget = d.live && !preferWheel;
}
function ageBudget(now = Date.now()): void {
  if (!liveBudget) return;
  const d = lengthNow(now);
  selectedMs = d.ms;
  source = d.from;
}
const lengthLabel = () => source.indexOf("wheel") >= 0 ? "WHEEL" : liveBudget ? "BUSY LEFT" : settings.length !== "busy" ? "FIXED" : busy.restMs ? "BUSY" : "DEFAULT";
const duration = () => selectedMs > 0 && selectedMs < MIN_SESSION_MS ? `${Math.floor(selectedMs) / 1000} S` : selectedMs % 60000 ? mmss(Math.ceil(selectedMs / 1000)) : `${selectedMs / 60000} MIN`;

// Front

let LIST_X = 0;

function listX(): number {
  if (LIST_X) return LIST_X;
  const fig = 14;
  let w = 0;
  for (const k of CIRCUITS) {
    w = Math.max(w, textWidth(k.name), textWidth(`I5 ${MAX_MIN} MIN`));
  }
  LIST_X = Math.round((LAYOUT.leftX + fig + 1 + 72 - (w - 1)) / 2);
  return LIST_X;
}

function front(): Element[] {
  const k = K();
  if (mode === "run") return coach.front();
  if (mode === "done") return coach.frontDone(result);
  const first = mode === "choose" && candidate === coach.ci ? coach.step.x : preview()[0]?.x || COOL;
  const still = figSection(first.f, "", 0);
  if (mode === "choose") {
    const blocked = candidate !== coach.ci && coach.left() < MIN_SESSION_MS;
    const span = stillSpan(first.f);
    return [anim("fig", LAYOUT.leftX - span[0], FIG_Y, "figures.anim", { section: still, loop: true }),
      txt("name", listX(), 0, k.name, "small", c(k.rgb)),
      txt("kind", listX(), 7, blocked ? "NEED 20S" : "START GO", "small", GRAY)];
  }
  if (mode === "length") {
    if (liveBudget || selectedMs % 60000 || selectedMs < MIN_MIN * 60000) {
      return [anim("fig", 2, FIG_Y, "figures.anim", { section: selectedMs ? still : figSection("breathe", "", 3), loop: true }),
        txt("l1", 70, 0, selectedMs ? duration() : "BREAK OVER", "small", c(NEON.white), "top_right"),
        txt("l2", 70, 7, selectedMs < MIN_SESSION_MS ? "NEED 20 S" : selectedMs < MIN_MIN * 60000 ? "BREATHE" : "START GO", "small", GRAY, "top_right")];
    }
    const r = planRounds(preview());
    return coach.trio(still, familySpan(first.f, false), String(minutes), NEON.white, "MIN", `${r} ROUND${r > 1 ? "S" : ""}`);
  }

  const span = stillSpan(first.f);
  return [anim("fig", LAYOUT.leftX - span[0], FIG_Y, "figures.anim", { section: still, loop: true }), txt("name", listX(), 0, k.name, "small", c(k.rgb)), txt("kind", listX(), 7, selectedMs ? `I${workout.intensity} ${duration()}` : "BREAK OVER", "small", GRAY)];
}

// Back

function totals(): string {
  return `TODAY ${todayCount()}  STREAK ${streakNow()} d  ALL ${stats.sessions}`;
}

function backPanel(): Element[] {
  const k = K();
  let out: Element[];
  if (mode === "run") return coach.back(k.name, "BACK end");
  if (mode === "choose") {
    const same = candidate === coach.ci;
    out = terminal({ title: "KETTLEBELL", right: "PAUSED", lines: same ?
      [`> ${k.title || k.name} ${mmss(coach.left() / 1000)} left`, "Resume the current move", ...wrapWidth(coach.step.x.n), "No workout time passes here"] :
      [`> ${k.title || k.name} ${mmss(coach.left() / 1000)} left`, optionLine(), equipmentLine(), previewMoves(), previewDetail.split, coach.left() < MIN_SESSION_MS ? "Need 20 s; return to current program" : previewDetail.reason || "Keeps time left and completed work"],
      keys: "WHEEL choose OK/START go BACK cancel", keysFont: "small" });
  } else if (mode === "list") {
    out = terminal({
      title: "KETTLEBELL",
      right: `${cur + 1}/${CIRCUITS.length} ${lengthLabel()}`,
      lines: [`> ${k.title || k.name} ${duration()}`, optionLine(), equipmentLine(), previewMoves(), previewDetail.split, stats.manualProgram ? "HOLD OK use system program" : previewDetail.reason || source],
      keys: "WHEEL program OK time START go",
      keysFont: "small",
    });
  } else if (mode === "length") {
    const steps = preview();
    const stages = steps.length;
    out = terminal({
      title: k.title || k.name,
      right: lengthLabel(),
      big: selectedMs ? duration() : "BREAK OVER",
      lines: selectedMs ? [wrapWidth(`> ${stages} stages ${previewMoves().replace("MOVES ", "")}`)[0], previewDetail.split, previewDetail.reason || optionLine(), selectedMs < MIN_SESSION_MS ? `Busy left ${duration()}; need 20 s` : "BAR time; DOTS stages done"] : [source, "Turn wheel for a manual session.", "The Busy timer is not changed."],
      keys: selectedMs < MIN_SESSION_MS ? "WHEEL length  BACK list" : "WHEEL length  OK go  BACK list",
      keysFont: "small",
    });
  } else {
    out = terminal({
      title: resultName || k.name,
      right: result.completed ? "COMPLETE" : "ENDED",
      big: `TIME ${mmss(result.sec)}`,
      lines: [`> ROUNDS ${result.rounds}/${result.plannedRounds}  MOVES ${result.moves}`, totals(), earnedSession(result) ? "Session credited. Well done." : "Short stop: no session credit.", `NEXT ${k.title || k.name}`],
      keys: "START go OK list BACK quit",
      keysFont: "small",
    });
  }
  out.push(coach.backClock(false));
  return out;
}

function frame(): Element[] {
  return front().concat(backPanel());
}

function go(): void {
  const now = Date.now();
  ageBudget(now);
  if (selectedMs < MIN_SESSION_MS) { mode = "length"; return; }
  mode = "run";
  clearPreview();
  coach.start(cur, selectedMs, now, workout);
  if (pendingProgram) rememberProgram();
  else committedProgram = cur;
  persist();
  scheduleCoach(true);
}

function finished(completed: boolean): void {
  result = coach.summary(completed);
  resultName = coach.circuit.name;
  app?.setTick(IDLE_MS);
  if (earnedSession(result)) {
    snapshotAvailable = false;
    liveBudget = false;
    const d = today();
    if (stats.day !== d) { stats.day = d; stats.today = 0; }
    if (stats.lastDay !== d) {
      stats.streak = stats.lastDay === yesterday() ? stats.streak + 1 : 1;
      stats.lastDay = d;
    }
    stats.today++;
    stats.sessions++;
  }

  if (settings.program === "rotate" && !stats.manualProgram) cur = nextProgram(cur, workout);
  committedProgram = cur;
  persist();
  mode = "done";
  guardStamp = doneAt = Date.now();
  if (completed) {
    if (settings.light_cues) painter.led(NEON.mint);
    play("done");
  }
  coach.release();
}

function chooseProgram(d: number, now: number): void {
  if (mode === "run") {
    if (!coach.paused) coach.toggle(now);
    if (!coach.active) return;
    candidate = coach.ci;
    mode = "choose";
    app?.setTick(IDLE_MS);
    app?.restartTick();
  }
  candidate = (candidate + (d > 0 ? 1 : CIRCUITS.length - 1)) % CIRCUITS.length;
  clearPreview();
}

function confirmProgram(now: number): void {
  clearPreview();
  const same = candidate === coach.ci;
  if (!coach.changeProgram(candidate, now)) return;
  if (!same) {
    cur = candidate;
    rememberProgram();
    persist();
  }
  mode = "run";
  coach.toggle(now);
  scheduleCoach(true);
}

function scheduleCoach(restart = false): void {
  if (mode !== "run") return;
  app?.setTick(coach.paused ? IDLE_MS : Math.min(RUN_MS, coach.nextTickMs()));
  if (restart) app?.restartTick();
}

function rememberLength(): void {
  manualChoice = true;
  liveBudget = false;
  stats.prefMs = selectedMs;
  stats.prefSource = sourceKey;
  source = "chosen with the wheel";
  persist();
}

function main(): void {
  if (stats.v !== 4) {

    stats.v = 4;
    stats.last = -1;
    const old = stats as Record<string, unknown>;
    delete old.rounds;
    delete old.rest;
  }
  for (const key of ["sessions", "today", "streak"] as const) {
    if (typeof stats[key] !== "number" || !(stats[key] >= 0 && stats[key] < 1e9)) stats[key] = 0;
    else stats[key] = Math.floor(stats[key]);
  }
  if (typeof stats.day !== "string") stats.day = "";
  if (typeof stats.lastDay !== "string") stats.lastDay = "";
  programSource = `${settings.program}:${workout.experience}:${workout.intensity}:${workout.lower}:${workout.swings}:${workout.rest}:${workout.bell}`;
  const legacyIds = ["wake", "hips", "neck", "lift", "flow", "full", "strong", "energy"];
  const legacyId = typeof stats.last === "number" ? legacyIds[Math.floor(stats.last)] : "";
  const remembered = programIndex(stats.lastId || legacyId || "");
  const chosen = programIndex(settings.program);
  cur = stats.programSource === programSource && remembered >= 0 ? remembered : chosen >= 0 ? chosen : programIndex("desk");
  if (settings.program === "rotate" && !stats.programSource && remembered >= 0) cur = remembered;
  const manual = typeof stats.manualProgram === "string" && stats.manualProgramSource === settings.program ? programIndex(stats.manualProgram) : -1;
  const clearManual = manual < 0 && (stats.manualProgram !== "" || stats.manualProgramSource !== "");
  if (manual >= 0) cur = manual;
  else {
    stats.manualProgram = stats.manualProgramSource = "";
    if (settings.program === "rotate" && !programCompatible(CIRCUITS[cur], workout)) cur = nextProgram(cur, workout);
  }
  committedProgram = cur;
  if (clearManual) persist();
  sourceKey = `${settings.length}:${busy.restMs}`;
  useDefault();
  app = runApp({
    app: APP,
    tickMs: IDLE_MS,
    painter,
    frame,
    tick: () => {
      if (mode === "run") { coach.tick(Date.now()); scheduleCoach(); }
      else if (mode === "done") resultGuard();
      else if (mode === "list" || mode === "length") ageBudget();
    },
    drawOnInput: true,
    onExit: () => { if (coach.active) coach.stop(Date.now()); persist(); },
    onBack: () => {
      if (mode === "list" || mode === "done") return false;
      if (mode === "choose") { clearPreview(); mode = "run"; scheduleCoach(true); return true; }
      if (mode === "run") coach.stop(Date.now());
      else mode = "list";
      if (mode === "list") useDefault();
      return true;
    },
    input: (e) => {
      if (e.key === "ok" && e.action === "long") {
        if (mode === "list" && stats.manualProgram) useNativeProgram();
        return;
      }
      if (e.key === "encoder") {
        const d = e.delta > 0 ? 1 : -1;
        if (mode === "done") {
          if (resultGuard()) return;
          mode = "list"; useDefault(); return;
        }
        if (mode === "list") { cur = (cur + (d > 0 ? 1 : CIRCUITS.length - 1)) % CIRCUITS.length; pendingProgram = true; }
        else if (mode === "length") {
          if (d < 0 && selectedMs <= 5 * 60000) return;
          const ms = selectedMs < 5 * 60000 ? 5 * 60000 : clamp(selectedMs + d * 60000, 5 * 60000, MAX_MIN * 60000);
          if (ms === selectedMs) return;
          selectedMs = ms;
          minutes = Math.ceil(ms / 60000);
          rememberLength();
        } else if (mode === "run" || mode === "choose") {
          chooseProgram(d, Date.now());
          return;
        } else return;
        play("click");
        return;
      }
      if ((e.key !== "ok" && e.key !== "start") || e.action !== "short") return;
      const now = Date.now();
      if (mode === "choose") { confirmProgram(now); return; }
      if (mode === "done") {
        if (resultGuard(now)) return;
        useDefault();
        if (e.key === "start") go();
        else mode = "list";
      } else if (mode === "list") {
        useDefault();
        if (e.key === "start") go();
        else mode = "length";
      } else if (mode === "length") go();
      else {
        if (e.key === "start") coach.toggle(now);
        else coach.ok(now);
        scheduleCoach(true);
      }
    },
  });
}

readBusy()
  .then((b) => {
    busy = b;
    return readSettings(APP, DEFAULTS, 1, { swings: false });
  })
  .then((s) => {
    settings = s;
    if (settings.length !== "busy" && settings.length !== "3" && !/^(?:[5-9]|1[0-9]|20)$/.test(settings.length)) settings.length = DEFAULTS.length;
    if (settings.program !== "rotate" && programIndex(settings.program) < 0) settings.program = DEFAULTS.program;
    workout = normalizeWorkoutOptions(settings);
    main();
  })
  .catch((err) => console.error(`${APP}: startup: ${String(err)}`));
