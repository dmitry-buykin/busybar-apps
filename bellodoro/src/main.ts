import { Painter, runApp, anim, stockAnim, image, txt, scrolltxt, segs, segWidth, countdown, rect, textWidth, back, grey, shade, NEON, deferSound, terminal, wrapWidth, readSettings, stopSound, load, save, today, c, clamp, type Element } from "@shared/painter";
import { CIRCUITS, MIN_SESSION_MS, MAX_MIN, plan, previewInfo, DEFAULT_WORKOUT, normalizeWorkoutOptions, programIndex, programCompatible } from "../lib/workout/circuits";
import { PACE } from "../lib/workout/picts";
import { Coach, mmss, earnedSession, MAX_GAP_MS } from "../lib/workout/coach";
import { readBusy, type BusyInfo } from "../lib/workout/busy";
import { nudgeFocus, nextWorkoutProgram } from "../lib/focus";
import { readFocusCheckpoint, type FocusCheckpoint } from "../lib/resume";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const RUN_MS = 500;
const IDLE_MS = 1000;
const GUARD_MS = 1000;
const CHOOSE_MS = 5000;
const FOCUS_READY_MS = 5000;
const STEP_MIN = 5;
const FOCUS_MIN = 5;
const FOCUS_MAX = 90;
const STORE = "bellodoro";

const DEFAULTS = { focus: "busy", break: "busy", long_break: false, sound: true, count_beeps: true, rep_clicks: true, recovery_music: true, rotation: "rotate", loop_sessions: true, resume_focus: true, light_cues: true, experience: "intermediate", intensity: "3", lower: "auto", swings: true, rest: "normal", bell: "light" };
let settings = DEFAULTS;
let workout = DEFAULT_WORKOUT;
let programSource = "";
let busy: BusyInfo = { type: "", workMs: 0, restMs: 0, phase: "", leftMs: 0, paused: false, at: 0 };

const painter = new Painter(APP, { hold: true });
const WHITE = c(NEON.white);
const GRAY = c("#A0A0A0");
const RED = "#E0102C";
const HOT = "#FF6077";
const STOCK_THEMES = ["back_soon", "booked", "chill_time", "coding", "dnd", "flow", "keep_out", "low_social_battery", "lunch", "meeting", "on_air", "on_call"];
const CLOCK_X = 42;
let focusTheme = "";

type Mode = "recover" | "ready" | "focus" | "cue" | "break" | "choose" | "result";
type CueOrigin = "ready" | "focus-exit" | "focus-complete";
let mode: Mode = "ready";
let cueOrigin: CueOrigin = "ready";
let candidate = 0;
let cueBrowsed = false;
let cueTimer: { left: number; at: number } | null = null;
let focusMin = 25;
let breakMin = 300000;
let source = "";
let focusTotal = 0;
let focusEnd = 0;
let focusLeft = 0;
let focusElapsed = 0;
let focusReal = 0;
let autoLoop = false;
let autoNext: "break" | "focus" | "cue" | null = null;
let resultTitle = "";
let resultLine = "";
let focusSource = "";
let paused = false;
let lastBeep = "";
let breakLen = 300000;
let circ = 0;
let guardUntil = 0;
let guardStamp = 0;
let dwellTicks = 0;
function resultGuard(now: number): boolean {
  if (now < guardStamp) guardUntil += now - guardStamp;
  guardStamp = now;
  return now < guardUntil;
}
let workoutRoundLine = "";
let lastBreak = "";
let app: ReturnType<typeof runApp> | null = null;

const stats = load(STORE, { v: 1, day: "", rounds: 0, focusMs: 0, allRounds: 0, allBreaks: 0, next: -1, prefFocus: 0, prefSource: "", nextId: "", programSource: "", manualProgram: "", manualProgramSource: "", focusResume: null as FocusCheckpoint | null });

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

const optionLine = () => `${workout.experience.toUpperCase()} I${workout.intensity} REST ${workout.rest.toUpperCase()}`;
const equipmentLine = () => `${workout.bell.toUpperCase()} BELL ${workout.swings ? "SWINGS: clear 2 m arc" : "SWINGS OFF"}`;
let previewKey = "";
let previewSteps: ReturnType<typeof plan> = [];
let previewDetail = { split: "", reason: "" };
function preview(): ReturnType<typeof plan> {
  const index = mode === "choose" || mode === "cue" ? candidate : circ;
  const ms = mode === "choose" ? coach.left() : breakLen;
  const key = `${mode}:${index}:${ms}`;
  if (key !== previewKey) {
    previewKey = key;
    previewSteps = mode === "choose" ? coach.previewProgram(index) : ms >= MIN_SESSION_MS ? plan(CIRCUITS[index], ms, PACE, workout) : [];
    previewDetail = previewInfo(CIRCUITS[index], previewSteps, workout);
  }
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
const two = (n: number) => (n < 10 ? "0" : "") + n;
const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${two(Math.floor(s / 60))}:${two(s % 60)}`;
};
function rollDay(): void {
  const d = today();
  if (stats.day !== d) {
    stats.day = d;
    stats.rounds = 0;
    stats.focusMs = 0;
  }
}
function persist(): void {
  stats.next = circ;
  stats.nextId = CIRCUITS[circ].id || "";
  stats.programSource = programSource;
  save(STORE, stats);
}

function rememberProgram(): void {
  stats.manualProgram = CIRCUITS[circ].id || "";
  stats.manualProgramSource = settings.rotation;
}

function useSystemProgram(): void {
  if (!stats.manualProgram) return;
  stats.manualProgram = stats.manualProgramSource = "";
  const fixed = programIndex(settings.rotation);
  if (fixed >= 0) circ = fixed;
  else if ((settings.rotation === "rotate" || settings.rotation === "easy") && !programCompatible(CIRCUITS[circ], settings.rotation === "easy" ? normalizeWorkoutOptions({ ...workout, experience: "beginner" }) : workout)) circ = nextWorkoutProgram(circ, settings.rotation, workout);
  candidate = circ;
  clearPreview();
  persist();
}

function lengths(): void {
  const fixed = (value: string, allowed: string[]) => allowed.indexOf(value) >= 0 ? Number(value) : 0;
  const f = fixed(settings.focus, ["25", "30", "45", "50", "60"]);
  const b = /^([5-9]|1[0-9]|20)$/.test(settings.break) ? Number(settings.break) : 0;
  focusSource = `${settings.focus}:${busy.workMs}`;
  const remembered = stats.prefSource === focusSource && Number.isFinite(stats.prefFocus) && stats.prefFocus % STEP_MIN === 0 && stats.prefFocus >= FOCUS_MIN && stats.prefFocus <= FOCUS_MAX;
  focusMin = remembered ? stats.prefFocus : f || (busy.workMs ? clamp(Math.round(busy.workMs / 60000), FOCUS_MIN, FOCUS_MAX) : 25);
  breakMin = b ? b * 60000 : busy.restMs ? clamp(busy.restMs, 0, MAX_MIN * 60000) : 300000;
  const fromBusy = (!f && busy.workMs) || (!b && busy.restMs);
  source = remembered ? "FOCUS chosen with the wheel" : f && b ? "LENGTHS from the settings" : fromBusy ? "LENGTHS from the Busy timer" : "LENGTHS: defaults";
}
const durationText = (ms: number) => ms < MIN_SESSION_MS ? `${Math.floor(ms) / 1000} s` : ms % 60000 ? clockText(ms) : `${ms / 60000} min`;

// Front

function focusField(word: string): Element[] {
  return [image("focusHold", 0, 0, "focus-paused.png"), txt("focusWord", 36, 2, word, "normal", WHITE, "top_mid", 4)];
}

function focusLeftMs(now: number): number {
  return paused ? focusLeft : Math.max(0, focusLeft - Math.max(0, now - focusReal));
}
function focusStartsIn(now: number): number {
  return Math.max(0, Math.ceil((guardUntil + FOCUS_READY_MS - GUARD_MS - now) / 1000));
}

function focusTimerFront(ready: boolean): Element[] {
  const left = ready ? focusMin * 60000 : focusLeftMs(Date.now());
  const seconds = Math.ceil(left / 1000);
  const stopped = !ready && paused;
  const theme = ready ? "" : focusTheme;

  const out: Element[] = [rect("focusBase", 0, 0, 72, 16, "#000000FF", theme ? 10 : 6)];
  if (theme) {
    if (!stopped) out.push(stockAnim("focusTheme", 0, 0, `${theme}_72x16.anim`, 11));
  } else {
    const progress = ready ? 0 : clamp(1 - left / focusTotal, 0, 1);
    const still = ready || stopped;
    out.push(anim("focusPanel", 0, 0, "focus-panel.anim", { section: still ? "still" : "default", loop: !still }, 7),
      image("focusFill", Math.ceil(-38 + 38 * progress), 0, "focus-fill.png", 8),
      image("focusOutline", 0, 0, "focus-outline.png", 9));
  }

  const clockVisible = !theme || (!stopped && ((focusTotal - left) % 20000 >= 15000 || seconds <= 3));
  if (theme) {
    const black = clockVisible ? "#000000FF" : "#00000000";
    const gradient = rect("focusGradient", 32, 0, 10, 16, black, 12) as Extract<Element, { type: "rectangle" }>;
    gradient.fill = "gradient_h";
    gradient.fill_colors = ["#00000000", black];
    out.push(gradient, rect("focusClockBackground", CLOCK_X, 0, 30, 16, black, 12));
  }
  const x = clockVisible ? CLOCK_X : 72;
  const color = seconds <= 3 ? c(stopped || left % 1000 > 500 ? HOT : "#8B2939") : WHITE;
  const hours = Math.floor(seconds / 3600);
  const clock = !clockVisible ? "00:00" : hours ? `${hours}:${two(Math.floor(seconds / 60) % 60)}` : clockText(left);
  const secondsX = hours && clockVisible ? x + textWidth(clock, "normal") + 1 : 72;
  out.push(txt("focusTime", x, -1, clock, "normal", color, "top_left", 13),
    txt("focusSeconds", secondsX, -1, secondsX === 72 ? "00" : two(seconds % 60), "superscript", color, "top_left", 13),
    txt("focusLabel", x, 8, ready ? "START" : "LEFT", "small", color, "top_left", 13),
    rect("focusDim", 0, 0, 72, 16, stopped ? (theme ? "#000000FF" : "#000000D0") : "#00000000", 14),
    image("focusPauseIcon", stopped ? 17 : 72, 5, "focus-pause-icon.png", 15),
    txt("focusPauseWord", stopped ? 26 : 72, 3, "PAUSED", "small", WHITE, "top_left", 15));
  return out;
}

function front(): Element[] {
  if (mode === "recover") return focusField("RESUME?");
  if (mode === "break") return coach.front();
  if (mode === "result") {
    if (resultTitle === "BREAK DONE") return [txt("doneWord", 36, 0, "WELL DONE!", "normal", c(NEON.mint), "top_mid"),
      txt("doneNext", 36, 8, autoNext === "focus" ? `FOCUS IN ${focusStartsIn(Date.now())}` : "START FOCUS", "small", GRAY, "top_mid")];
    return focusField(resultTitle.indexOf("ENDED") >= 0 ? "ENDED" : resultTitle.indexOf("SKIPPED") >= 0 ? "SKIP" : "DONE");
  }
  if (mode === "cue" || mode === "choose") {

    const k = CIRCUITS[candidate];
    const ms = mode === "choose" ? coach.left() : breakLen;
    const blocked = ms < MIN_SESSION_MS && (mode !== "choose" || candidate !== coach.ci);
    const name = blocked && mode === "cue" ? durationText(ms) : k.name;
    const l2 = blocked ? "NEED 20S" : cueTimer ? `START IN ${Math.ceil(cueTimer.left / 1000)}` : mode === "choose" ? "START GO" : `${durationText(ms)} START`;
    const ink = Math.max(textWidth(name), textWidth(l2)) - 1;
    const x = Math.round((18 + 72 - ink) / 2);
    return [image("tomato", 2, 0, "tomato.png"), txt("name", x, 0, name, "small", c(k.rgb)), txt("kind", x, 7, l2, "small", GRAY)];
  }
  return focusTimerFront(mode === "ready");
}

// Back

const CLOCK_Y = 57;
let PAD = "";

function pad(): string {
  if (!PAD) while (textWidth("LEFT" + PAD) < textWidth("LEFT 00:00")) PAD += " ";
  return PAD;
}
function todayLine(): string {
  rollDay();
  return `TODAY ${stats.rounds} round${stats.rounds === 1 ? "" : "s"}, ${Math.round(stats.focusMs / 60000)} min focus`;
}

function nextBreakLen(): number {
  rollDay();
  return settings.long_break && (stats.rounds + 1) % 4 === 0 ? Math.min(MAX_MIN * 60000, breakMin * 2) : breakMin;
}

function backPanel(): Element[] {
  const now = Date.now();
  const k = CIRCUITS[mode === "choose" || mode === "cue" ? candidate : circ];
  let out: Element[];
  let clock: Element | null = null;
  if (mode === "recover") {
    const saved = readFocusCheckpoint(stats.focusResume, now, focusSource);
    return terminal({ title: "BELLODORO", right: "SAVED FOCUS", big: saved ? `${clockText(saved.leftMs)} LEFT` : "EXPIRED", lines: [saved?.paused ? "Saved pause: closed time excluded" : "Running focus kept time while closed", "Resume only after your confirmation", "No completed round has been added"], keys: "OK/START resume BACK discard", keysFont: "small" }).concat([coach.backClock(false)]);
  }
  if (mode === "break") return coach.back(k.name, "BACK end");
  if (mode === "result") {
    const focusResult = resultTitle.indexOf("FOCUS ") === 0;
    out = terminal({ title: "BELLODORO", right: "RESULT", big: resultTitle === "BREAK DONE" ? "WELL DONE!" : resultTitle,
      lines: [resultLine, todayLine(), resultTitle === "BREAK DONE" && autoNext === "focus" ? `FOCUS IN ${focusStartsIn(now)}s` : autoNext ? `NEXT ${autoNext === "break" ? "movement break" : autoNext === "focus" ? "focus" : "break invitation"}` : "Loop stopped", focusResult ? lastBreak : workoutRoundLine],
      keys: focusResult ? "OK choose START next BACK quit" : `OK ready START ${autoNext && autoNext !== "focus" ? "break" : "focus"} BACK quit`, keysFont: "small" });
  } else if (mode === "cue" || mode === "choose") {
    const selecting = mode === "choose";
    const ms = selecting ? coach.left() : breakLen;
    const same = selecting && candidate === coach.ci;
    const cueBack = cueOrigin === "focus-exit" ? "quit" : "ready";
    const focusInfo = !selecting && cueOrigin !== "ready";
    const saved = stats.manualProgram === k.id;
    let status = selecting ? "PAUSED" : cueTimer ? `AUTO ${Math.ceil(cueTimer.left / 1000)}s` : "CHOOSE";
    if (focusInfo) status = `${clockText(Math.floor(focusElapsed / 1000) * 1000)}${cueTimer ? ` AUTO ${Math.ceil(cueTimer.left / 1000)}s` : ""}`;
    if (!cueTimer && saved) status += " SAVED";
    else if (!cueTimer && (selecting || cueBrowsed)) status += " PENDING";
    out = terminal({
      title: focusInfo ? resultTitle : "BELLODORO",
      right: status,
      lines: same ? [`> ${k.title || k.name} ${durationText(ms)}`, "Resume the current move", ...wrapWidth(coach.step.x.n), "No workout time passes here"] : [`> ${k.title || k.name} ${durationText(ms)}`, optionLine(), equipmentLine(), previewMoves(), previewDetail.split, ms < MIN_SESSION_MS ? selecting ? "Need 20 s; return to current program" : "Need 20 s; change Break setting" : previewDetail.reason || (selecting ? "Keeps time left and completed work" : cueTimer ? "Wheel stops the automatic start" : "WHEEL program; OK/START begins")],
      keys: selecting ? "WHEEL choose OK/START go BACK cancel" : ms < MIN_SESSION_MS ? `Need 20 s BACK ${cueBack}` : `WHEEL choose OK/START go BACK ${cueBack}`,
      keysFont: "small",
    });
  } else if (mode === "focus") {
    const left = focusLeftMs(now);
    const end = new Date(now + left);
    out = terminal({
      title: "BELLODORO",
      right: `ROUND ${stats.rounds + 1}`,
      big: paused ? "PAUSED" : "FOCUS",
      lines: [paused ? "> Focus time is frozen" : `> until ${two(end.getHours())}:${two(end.getMinutes())}, then ${durationText(nextBreakLen())} break`, `NEXT ${k.name}${stats.manualProgram ? " (saved)" : ""}`, todayLine(), paused ? `LEFT ${clockText(left)} WHEEL +-5 min` : `LEFT${pad()} WHEEL +-5 min`],
      keys: paused ? "OK/START resume  BACK break" : "START pause  OK/BACK break",
      keysFont: "small",
    });
    if (!paused) clock = back(countdown("b_clock", 2 + textWidth("LEFT "), CLOCK_Y, focusEnd, { color: grey(9) }));
  } else {
    out = terminal({
      title: "BELLODORO",
      right: `ROUND ${stats.rounds + 1}`,
      big: `FOCUS ${focusMin} MIN`,
      lines: [`> ${durationText(nextBreakLen())} break: ${k.name}${stats.manualProgram ? " (saved)" : ""}`, optionLine(), equipmentLine(), stats.manualProgram ? "HOLD OK use system program" : source],
      keys: "START focus  OK break  WHEEL min",
      keysFont: "small",
    });
  }
  out.push(clock || coach.backClock(false));
  return out;
}

function frame(): Element[] {
  return front().concat(backPanel());
}

function scheduleCoach(restart = false): void {
  if (mode !== "break") return;
  app?.setTick(coach.paused ? IDLE_MS : Math.min(RUN_MS, coach.nextTickMs()));
  if (restart) app?.restartTick();
}
function scheduleFocus(restart = false): void {
  if (mode !== "focus") return;
  app?.setTick(paused ? IDLE_MS : Math.max(1, Math.min(RUN_MS, focusLeft % 1000 || 1000)));
  if (restart) app?.restartTick();
}

function advanceFocus(now: number): boolean {
  const gap = now - focusReal;
  const interrupted = !paused && gap > MAX_GAP_MS;
  if (interrupted) paused = true;
  if (!paused) {
    const elapsed = Math.min(focusLeft, Math.max(0, gap));
    focusLeft -= elapsed;
    focusElapsed += elapsed;
  }
  focusReal = now;
  focusEnd = now + focusLeft;
  return interrupted;
}
function checkpointFocus(now: number): void {
  stats.focusResume = settings.resume_focus ? { v: 1, source: focusSource, savedAt: now, deadline: now + focusLeft, totalMs: focusTotal, leftMs: focusLeft, elapsedMs: focusElapsed, paused, loop: autoLoop } : null;
  persist();
}
function resumeFocus(now: number): void {
  const saved = readFocusCheckpoint(stats.focusResume, now, focusSource);
  stats.focusResume = null;
  if (!saved) { persist(); toReady(); return; }
  focusTotal = saved.totalMs; focusLeft = saved.leftMs; focusElapsed = saved.elapsedMs;
  focusReal = now; focusEnd = now + focusLeft; paused = false;
  autoLoop = saved.loop && settings.loop_sessions; autoNext = null; lastBeep = ""; mode = "focus";
  checkpointFocus(now); scheduleFocus(true); play("focus");
  if (settings.light_cues) painter.led(RED);
}
function startFocus(now: number): void {
  cueTimer = null;
  cueOrigin = "ready";
  autoNext = null;
  focusTotal = focusLeft = focusMin * 60000;
  focusElapsed = 0;
  focusReal = now;
  focusEnd = now + focusTotal;
  paused = false;
  lastBeep = "";
  mode = "focus";
  checkpointFocus(now);
  play("focus");
  if (settings.light_cues) painter.led(RED);
  scheduleFocus(true);
}
function showResult(now: number, title: string, line: string, next: typeof autoNext, dwell = 0): void {
  cueTimer = null;
  mode = "result";
  dwellTicks = dwell;
  paused = false;
  resultTitle = title;
  resultLine = line;
  autoNext = next;
  guardStamp = now;
  guardUntil = now + GUARD_MS;
  app?.setTick(IDLE_MS);
  app?.restartTick();
}

function endFocus(now: number, toBreak: boolean): void {
  advanceFocus(now);
  const full = focusLeft <= 0;
  stopSound(APP);
  rollDay();
  stats.focusResume = null;
  stats.focusMs += focusElapsed;
  if (full) { stats.rounds++; stats.allRounds++; }
  persist();
  breakLen = full && settings.long_break && stats.rounds % 4 === 0 ? Math.min(MAX_MIN * 60000, breakMin * 2) : breakMin;
  const title = full ? "FOCUS DONE" : toBreak ? "FOCUS SKIPPED" : "FOCUS ENDED";
  const line = `${clockText(Math.floor(focusElapsed / 1000) * 1000)} focus`;
  if (full) {
    showResult(now, title, line, autoLoop ? "break" : "cue");
    play("chime"); if (settings.light_cues) painter.led(RED);
  } else {
    paused = false;
    resultTitle = title;
    resultLine = line;
    toCue(now, true, "focus-exit");
  }
}

function settleRunningFocus(now: number): boolean {
  if (advanceFocus(now)) {
    stopSound(APP);
    checkpointFocus(now);
    scheduleFocus(true);
    return true;
  }
  if (focusLeft > 0) return false;
  endFocus(now, true);
  return true;
}
function toCue(now = Date.now(), automatic = false, origin: CueOrigin = "ready"): void {
  autoNext = null;
  mode = "cue";
  cueOrigin = origin;
  candidate = circ;
  cueBrowsed = false;
  clearPreview();
  if (breakLen < MIN_SESSION_MS) autoLoop = false;
  cueTimer = automatic && breakLen >= MIN_SESSION_MS ? { left: CHOOSE_MS, at: now } : null;
  app?.setTick(IDLE_MS);
  app?.restartTick();
}
function toReady(): void {
  cueTimer = null;
  cueOrigin = "ready";
  clearPreview();
  mode = "ready";
  paused = false;
  autoNext = null;
  app?.setTick(IDLE_MS);
}
function startBreak(now: number): void {
  if (breakLen < MIN_SESSION_MS) { autoLoop = false; cueTimer = null; return; }
  clearPreview();
  coach.start(candidate, breakLen, now, workout);
  circ = candidate;
  if (cueBrowsed) { rememberProgram(); persist(); }
  cueTimer = null;
  cueOrigin = "ready";
  cueBrowsed = false;
  mode = "break";
  autoNext = null;
  scheduleCoach(true);
}
function chooseProgram(d: number, now: number): void {
  if (mode === "break") {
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
    circ = candidate;
    rememberProgram();
    persist();
  }
  mode = "break";
  coach.toggle(now);
  scheduleCoach(true);
}
function finished(completed: boolean): void {
  const summary = coach.summary(completed);
  workoutRoundLine = `ROUNDS ${summary.rounds}/${summary.plannedRounds}  MOVES ${summary.moves}`;
  const k = CIRCUITS[circ];

  if (!stats.manualProgram) circ = nextWorkoutProgram(circ, settings.rotation, workout);
  if (earnedSession(summary)) {
    stats.allBreaks++;
    lastBreak = `LAST ${k.name} ${mmss(summary.sec)}${completed ? "" : ", ended"}`;
  }
  persist();
  showResult(Date.now(), completed ? "BREAK DONE" : "BREAK ENDED", `${k.name} ${mmss(summary.sec)}${earnedSession(summary) ? "" : " no credit"}`, autoLoop ? "focus" : null, completed ? 0 : 1);
  if (completed) { if (settings.light_cues) painter.led(NEON.mint); play("done"); }
  coach.release();
}

function advance(now: number): void {
  const next = autoNext;
  if (next === "focus") startFocus(now);
  else toCue(now, next === "break", "focus-complete");
}
function nudge(d: number, now: number): boolean {
  advanceFocus(now);
  const next = nudgeFocus(focusLeft, focusTotal, d);
  if (!next) return false;
  focusTotal = next.totalMs;
  focusLeft = next.leftMs;
  focusEnd = now + focusLeft;
  checkpointFocus(now);
  return true;
}
function tick(): void {
  const now = Date.now();
  if (mode === "cue" && cueTimer) {
    cueTimer.left = Math.max(0, cueTimer.left - Math.max(0, now - cueTimer.at));
    cueTimer.at = now;
    if (!cueTimer.left) startBreak(now);
    return;
  }
  if (mode === "recover") { if (!readFocusCheckpoint(stats.focusResume, now, focusSource)) { stats.focusResume = null; persist(); toReady(); } return; }
  if (mode === "result") {
    if (resultGuard(now) || !autoNext) return;
    if (resultTitle === "BREAK DONE" && autoNext === "focus" && focusStartsIn(now) > 0) return;
    if (dwellTicks > 0) { dwellTicks--; return; }
    advance(now);
    return;
  }
  if (mode === "break") { coach.tick(now); scheduleCoach(); return; }
  if (mode !== "focus" || paused || settleRunningFocus(now)) return;
  scheduleFocus();
  const s = Math.ceil(focusLeft / 1000 - 0.001);
  if (s <= 3 && `${s}` !== lastBeep) {
    lastBeep = `${s}`;
    if (settings.light_cues) painter.led(HOT);
    if (settings.count_beeps) play("tick");
  }
}
function main(): void {
  if (stats.v !== 1) stats.v = 1;
  for (const key of ["rounds", "focusMs", "allRounds", "allBreaks"] as const) {
    if (typeof stats[key] !== "number" || !(stats[key] >= 0 && stats[key] < 1e9)) stats[key] = 0;
    else stats[key] = Math.floor(stats[key]);
  }
  if (typeof stats.day !== "string") stats.day = "";
  programSource = `${settings.rotation}:${workout.experience}:${workout.intensity}:${workout.lower}:${workout.swings}:${workout.rest}:${workout.bell}`;
  const legacyIds = ["wake", "hips", "neck", "lift", "flow", "full", "strong", "energy"];
  const legacyId = typeof stats.next === "number" ? legacyIds[Math.floor(stats.next)] : "";
  const remembered = programIndex(stats.nextId || legacyId || "");
  const chosen = programIndex(settings.rotation);
  const manual = typeof stats.manualProgram === "string" ? programIndex(stats.manualProgram) : -1;
  const useManual = manual >= 0 && stats.manualProgramSource === settings.rotation;
  const discardManual = !useManual && (stats.manualProgram !== "" || stats.manualProgramSource !== "");
  if (discardManual) stats.manualProgram = stats.manualProgramSource = "";
  circ = useManual ? manual : stats.programSource === programSource && remembered >= 0 ? remembered : chosen >= 0 ? chosen : programIndex("desk");
  if (!useManual) {
    if ((settings.rotation === "selected" || !stats.programSource) && remembered >= 0 && chosen < 0) circ = remembered;
    if ((settings.rotation === "rotate" || settings.rotation === "easy") && !programCompatible(CIRCUITS[circ], settings.rotation === "easy" ? normalizeWorkoutOptions({ ...workout, experience: "beginner" }) : workout)) circ = nextWorkoutProgram(circ, settings.rotation, workout);
  }
  rollDay(); lengths(); breakLen = breakMin;
  if (discardManual) persist();
  const recovered = settings.resume_focus ? readFocusCheckpoint(stats.focusResume, Date.now(), focusSource) : null;
  if (recovered) { stats.focusResume = recovered; mode = "recover"; }
  else if (stats.focusResume) { stats.focusResume = null; persist(); }
  app = runApp({
    app: APP, tickMs: IDLE_MS, painter, frame, tick, drawOnInput: true,
    onExit: () => {
      if (mode === "focus") { const now = Date.now(); advanceFocus(now); checkpointFocus(now); }
      else { if (coach.active) coach.stop(Date.now()); persist(); }
      cueTimer = null;
      autoLoop = false; autoNext = null;
    },
    onBack: () => {
      if (mode === "recover") { stats.focusResume = null; persist(); toReady(); return true; }
      if (mode === "ready" || mode === "result") return false;
      if (mode === "cue" && cueOrigin === "focus-exit") return false;
      if (mode === "choose") { clearPreview(); mode = "break"; scheduleCoach(true); return true; }

      if (mode === "focus") endFocus(Date.now(), false);
      else if (mode === "break") coach.stop(Date.now());
      else { autoLoop = false; autoNext = null; toReady(); }
      return true;
    },
    input: (e) => {
      const now = Date.now();
      if (mode === "recover") { if ((e.key === "ok" || e.key === "start") && e.action === "short") resumeFocus(now); return; }
      if (mode === "focus" && !paused && settleRunningFocus(now)) return;
      if (mode === "result") {
        if (resultGuard(now)) return;
        if (e.key === "encoder" || (e.key === "ok" && e.action === "short")) {
          if (resultTitle.indexOf("FOCUS ") === 0) toCue(now, false, "focus-exit");
          else { autoLoop = false; toReady(); }
        }
        else if (e.key === "start" && e.action === "short") {
          if (autoNext) advance(now);
          else { autoLoop = settings.loop_sessions; startFocus(now); }
        }
        return;
      }
      if (e.key === "encoder") {
        const d = e.delta > 0 ? 1 : -1;
        if (mode === "ready") {
          const m = clamp(d > 0 ? (Math.floor(focusMin / STEP_MIN) + 1) * STEP_MIN : (Math.ceil(focusMin / STEP_MIN) - 1) * STEP_MIN, FOCUS_MIN, FOCUS_MAX);
          if (m === focusMin) return;
          focusMin = m; stats.prefFocus = m; stats.prefSource = focusSource;
          source = "FOCUS chosen with the wheel"; persist();
        } else if (mode === "focus") { if (!nudge(d, now)) return; scheduleFocus(true); }
        else if (mode === "cue") { cueTimer = null; candidate = (candidate + (d > 0 ? 1 : CIRCUITS.length - 1)) % CIRCUITS.length; cueBrowsed = true; clearPreview(); }
        else if (mode === "break" || mode === "choose") { chooseProgram(d, now); return; }
        if (!(mode === "focus" && paused)) play("click");
        return;
      }
      if (e.key === "ok" && e.action === "long") { if (mode === "ready") useSystemProgram(); return; }
      if ((e.key !== "ok" && e.key !== "start") || e.action !== "short") return;
      if (mode === "choose") { confirmProgram(now); return; }
      if (mode === "break") {
        if (e.key === "start") coach.toggle(now); else coach.ok(now);
        scheduleCoach(true); return;
      }
      if (mode === "ready") {
        autoLoop = settings.loop_sessions;
        if (e.key === "start") startFocus(now);
        else { breakLen = breakMin; toCue(); }
      } else if (mode === "focus") {
        if (e.key === "ok" && !paused) return endFocus(now, true);
        advanceFocus(now);
        paused = !paused;
        if (paused) stopSound(APP); else { focusReal = now; focusEnd = now + focusLeft; lastBeep = ""; }
        checkpointFocus(now);
        scheduleFocus(true);
      } else if (mode === "cue") {
        startBreak(now);
      }
    },
  });
}

readBusy()
  .then((b) => {
    busy = b;
    if (b.theme && STOCK_THEMES.indexOf(b.theme) >= 0) focusTheme = b.theme;
    return readSettings(APP, DEFAULTS, 1, { swings: false });
  })
  .then((s) => {
    settings = s;
    if (["busy", "25", "30", "45", "50", "60"].indexOf(settings.focus) < 0) settings.focus = DEFAULTS.focus;
    if (settings.break !== "busy" && !/^(?:[5-9]|1[0-9]|20)$/.test(settings.break)) settings.break = DEFAULTS.break;
    if (["rotate", "easy", "all", "selected"].indexOf(settings.rotation) < 0 && programIndex(settings.rotation) < 0) settings.rotation = DEFAULTS.rotation;
    workout = normalizeWorkoutOptions(settings);
    main();
  })
  .catch((err) => console.error(`${APP}: startup: ${String(err)}`));
