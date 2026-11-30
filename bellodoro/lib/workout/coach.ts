import type * as P from "@shared/painter";
import type { Element } from "@shared/painter";
import { CIRCUITS, COUNT_STEP, MIN_SESSION_MS, MIN_COOL, MAX_MIN, plan, planRemainder, planRounds, preparationMs, stepMs, stepAmount, frontName, normalizeWorkoutOptions, DEFAULT_WORKOUT, type WorkoutOptions, type Phase, type Circuit, type Ex, type Step } from "./circuits";
import { REST_FIG, PACE, figSection, familySpan, doneSpan, centreX, LAYOUT, FIG_Y, canZoom } from "./picts";

export type Kit = Pick<typeof P, "txt" | "scrolltxt" | "segs" | "segWidth" | "anim" | "countdown" | "rect" | "textWidth" | "wrapWidth" | "terminal" | "back" | "grey" | "c" | "shade" | "NEON">;

export interface Hooks {
  play(name: string, options?: P.SoundOptions): void;
  led(rgb: string): void;
  ticks: boolean;
  clicks: boolean;
  recoveryMusic?: boolean;
  stop?(): void;
  finished(completed: boolean): void;
}

export interface Summary {
  sec: number;
  moves: number;
  rounds: number;
  plannedRounds: number;
  completed: boolean;
  activeMs: number;
  bodyMs: number;
  workMs: number;
}

export const hasWork = (s: Summary): boolean => s.bodyMs >= 1000;
export const earnedSession = (s: Summary): boolean => s.workMs >= 10000 || s.bodyMs >= MIN_SESSION_MS;

export const BIAS = 0;
export const GRAY_RGB = "#A0A0A0";
const TEXT_R = LAYOUT.textR;
const NAME_W = LAYOUT.nameW;
const DOTS_W = LAYOUT.dotsW;
export const TIME_RGB = "#FFB000";
const SLOT_RGB = "#606060";
const SWING_ACCENT: Record<string, number> = { swing: 500, sas: 500, dstop: 1400, pend: 680 };
const RECOVERY_START_MS = 650;
const RECOVERY_PERIOD_MS = 6000;
const CUE_LATE_MS = 200;

const RHYTHM_AUDIO = { priority: 0, maxDelayMs: 750 };
const SWING_AUDIO = { priority: 0, maxDelayMs: 350 };
const SPEAKER_LEAD_MS = 250;

export const MAX_GAP_MS = 15000;

export function timerBar(k: Kit, left: number, total: number, rgb: string, paused: boolean, steps = false): Element[] {
  const fifth = total / 5;
  const lit = total > 0 ? Math.max(0, Math.min(5, Math.ceil(left / fifth - 0.0001))) : 0;
  const part = lit ? (left - (lit - 1) * fifth) / fifth : 0;
  const out: Element[] = [];
  for (let i = 0; i < 5; i++) {
    const n = 5 - i;
    let col = SLOT_RGB;
    if (paused && n <= lit) col = GRAY_RGB;
    else if (n < lit || (n === lit && (steps || part > 2 / 3))) col = rgb;
    else if (n === lit) col = k.shade(rgb, part > 1 / 3 ? 0.72 : 0.5);
    out.push(k.rect(`tb${i}`, LAYOUT.leftX, 1 + i * 3, 4, 2, k.c(col), 2));
  }
  return out;
}

const two = (n: number) => (n < 10 ? "0" : "") + n;
export const mmss = (s: number) => `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`;
const clock2 = (s: number) => `${two(Math.floor(s / 60))}:${two(Math.floor(s % 60))}`;
const ceilS = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
export const amount = (x: Ex) => (x.t ? `${x.r} s` : `${x.r}`) + (x.side === 1 ? "/side" : x.side === 2 ? " each way" : "");
export const listLine = (x: Ex) => `${x.n.charAt(0) + x.n.slice(1).toLowerCase()} ${amount(x)}`;

const stepLine = (st: Step) => `${st.x.n.charAt(0) + st.x.n.slice(1).toLowerCase()} ${stepAmount(st)}`;
const sideWord = (x: Ex, side: number) => (!side ? "" : x.side === 2 ? (side === 1 ? "WAY 1/2" : "WAY 2/2") : side === 1 ? "LEFT" : "RIGHT");

const wayOf = (x: Ex, side: number) => (side === 2 ? (x.side === 2 ? "r" : "m") : "");

type Playback = "idle" | "running" | "paused" | "prepared";
const isWork = (st?: Step): st is Step => !!st && !st.cool && st.phase !== "warmup" && st.phase !== "rest";
const sameRound = (st: Step, next?: Step): boolean => isWork(next) && next.block === st.block && next.round === st.round;

export class Coach {
  private readonly kit: Kit;
  private readonly hooks: Hooks;
  ci = 0;
  totalMs = 0;
  rounds = 1;
  steps: Step[] = [];
  private after: number[] = [];
  i = 0;
  clock = 0;
  private real = 0;
  private leadEnd = 0;
  private bodyStart = 0;
  private playback: Playback = "idle";
  get paused(): boolean { return this.playback === "paused" || this.playback === "prepared"; }
  get active(): boolean { return this.playback !== "idle"; }
  private moves = 0;
  private plannedRounds = 0;
  private settledRounds = 0;
  private completedRounds = 0;
  private roundSkipped = false;
  private bodyMs = 0;
  private workMs = 0;
  private lowerUsed: string[] = [];
  private releasedSummary: Summary | null = null;
  private stagePassed = 0;
  private stageSkipped = 0;
  private stageTotal = 0;
  private stageFraction = 0;
  private stageShare = 0;
  private workout: WorkoutOptions = DEFAULT_WORKOUT;
  private endWall = 0;
  private countKey = "";
  private roundCue = false;
  private lastRep = -1;
  private cameraSkipIntro = false;
  readonly white: string;
  readonly gray: string;
  private readonly cols: { work: string; cool: string; hot: string };

  constructor(kit: Kit, hooks: Hooks) {
    this.kit = kit;
    this.hooks = hooks;
    this.white = kit.c(kit.NEON.white);
    this.gray = kit.c(GRAY_RGB);
    this.cols = { work: kit.NEON.mint, cool: kit.NEON.cyan, hot: kit.NEON.magenta };
  }

  get options(): WorkoutOptions { return this.workout; }

  get phase(): Phase { return !this.steps.length ? "cooldown" : this.clock < this.bodyStart ? "rest" : this.step.phase || (this.step.cool ? "cooldown" : "work"); }
  private way(): string {
    const st = this.step, x = st.x;
    const elapsed = Math.max(0, this.clock - this.bodyStart);
    if (x.half) return elapsed >= st.ms / 2 ? "m" : "";
    if (x.alternate) return x.t ? elapsed >= st.ms / 2 ? "m" : "" : Math.floor(elapsed / (PACE[x.f] * 1000)) % 2 ? "m" : "";
    if (x.reverse) return x.reverse === "half" ? elapsed >= st.ms / 2 ? "r" : "" : Math.floor(elapsed / (PACE[x.f] * 1000)) % 2 ? "r" : "";
    return wayOf(x, st.side);
  }

  private cameraView(): "in" | "loop" {
    const st = this.step;
    const unit = PACE[st.x.f] * 1000;
    if (st.cool || !canZoom(st.x.f) || st.ms < 2 * unit || this.cameraSkipIntro) return "loop";
    return Math.max(0, this.clock - this.bodyStart) < unit ? "in" : "loop";
  }

  get circuit(): Circuit {
    return CIRCUITS[this.ci];
  }
  get step(): Step {
    return this.steps[this.i];
  }

  start(ci: number, totalMs: number, now: number, options?: WorkoutOptions): void {
    if (this.active) throw new Error("session already active");
    if (!Number.isInteger(ci) || ci < 0 || ci >= CIRCUITS.length) throw new Error("invalid circuit");
    if (!Number.isFinite(totalMs) || totalMs < MIN_SESSION_MS || totalMs > MAX_MIN * 60000) throw new Error("invalid session budget");
    if (!Number.isFinite(now)) throw new Error("invalid start time");
    const normalized = Object.freeze(normalizeWorkoutOptions(options));
    const steps = plan(CIRCUITS[ci], totalMs, PACE, normalized);
    this.workout = normalized;
    this.releasedSummary = null;
    this.ci = ci;
    this.totalMs = totalMs;
    this.steps = steps;
    this.i = 0;
    this.settledRounds = this.completedRounds = 0;
    this.roundSkipped = false;
    this.rebuild();
    this.stagePassed = this.stageSkipped = 0;
    this.stageTotal = steps.length;
    this.stageFraction = 0;
    this.stageShare = 1 / steps.length;
    this.clock = BIAS;
    this.real = now;
    this.playback = "running";
    this.moves = 0;
    this.bodyMs = 0;
    this.workMs = 0;
    this.lowerUsed = [];
    this.countKey = "";
    this.enter(0, 0);
    this.mark(now);
  }

  private bodyEnd(): number {
    return this.bodyStart + this.step.ms;
  }

  left(): number {
    if (!this.steps.length) return 0;
    return Math.max(0, this.bodyEnd() - this.clock) + this.after[this.i];
  }

  private mark(now: number): void {
    this.endWall = now + this.left();
  }

  private enter(i: number, at: number, quiet = false, skip = false): void {
    const prev = this.steps[this.i];
    this.i = i;
    const st = this.steps[i];
    this.leadEnd = this.bodyStart = at + preparationMs(st);
    this.lastRep = -1;
    this.cameraSkipIntro = false;
    this.roundCue = i > 0 && (st.round > prev.round || st.block !== prev.block && st.phase === "work");
    if (!quiet) this.announceEntry(skip);
  }

  private announceEntry(skip = false): void {
    const st = this.step;
    const h = this.hooks;
    if (st.cool) {
      h.led(this.cols.cool);
      h.play("round");
    } else if (preparationMs(st) > st.lead) this.restCue();
    else if (!preparationMs(st)) this.go();
    else this.count(skip);
  }

  private go(): void {
    this.hooks.led(this.cols.work);
    this.hooks.play("go");
  }

  private restCue(): void {
    this.hooks.led(this.cols.cool);
    this.hooks.play("settle");
  }

  private countNum(): number {
    return this.clock >= this.leadEnd - this.step.lead && this.clock < this.leadEnd ? Math.min(5, Math.ceil((this.leadEnd - this.clock) / COUNT_STEP - 0.001)) : 0;
  }

  private count(skip = false): void {
    const n = this.countNum();
    if (n < 1) return;
    const step = `${this.i}`;
    const k = `${step}:${n}`;
    if (k === this.countKey) return;
    const first = this.countKey.indexOf(step + ":") !== 0;
    this.countKey = k;
    if (first) this.hooks.led(this.cols.hot);
    if (first && this.roundCue) this.hooks.play("round");
    else if (first && skip) this.hooks.play("next");
    else if (this.hooks.ticks) this.hooks.play("tick");
  }

  private next(at: number, quiet = false): void {
    const st = this.step;
    this.stagePassed++;
    const skipped = this.clock < this.bodyEnd();
    if (skipped) this.stageSkipped++;
    this.stageFraction = this.i + 1 >= this.steps.length ? 1 : Math.min(1, this.stageFraction + this.stageShare);
    if (isWork(st)) {
      if (skipped) this.roundSkipped = true;
      else this.moves++;
      if (!sameRound(st, this.steps[this.i + 1])) {
        this.settledRounds++;
        if (!this.roundSkipped) this.completedRounds++;
        this.roundSkipped = false;
      }
    }
    if (this.i + 1 >= this.steps.length) {
      if (skipped && !quiet) this.hooks.play("next");
      return this.finish(!skipped);
    }
    this.enter(this.i + 1, at, quiet, skipped);
  }

  private elapsedEnd(): number {
    return this.bodyEnd();
  }

  private finish(completed: boolean): void {
    if (!this.active) return;
    if (completed) this.clock = Math.min(this.clock, this.bodyEnd());
    this.playback = "idle";
    this.hooks.finished(completed);
  }

  tick(now: number): void {
    this.advance(now);
  }

  private advance(now: number): boolean {
    if (!this.active || !Number.isFinite(now)) return false;
    const rollback = now < this.real;
    const d = Math.max(0, now - this.real);
    this.real = now;

    if (rollback) this.mark(now);
    if (this.paused) return false;
    if (d > MAX_GAP_MS) {

      this.playback = "paused";
      this.hooks.stop?.();
      return true;
    }
    this.run(d);
    return false;
  }

  private run(d: number): void {
    const before = this.clock;
    this.clock += d;
    const previousStep = this.i;
    let from = before;
    while (this.active && this.clock >= this.bodyEnd()) {
      const end = this.bodyEnd();
      this.creditBody(from, end);
      this.next(end, true);
      from = end;
    }
    if (this.active) this.creditBody(from, this.clock);
    if (!this.active) return;
    const st = this.step;
    if (this.clock < this.leadEnd) {
      if (this.clock < this.leadEnd - st.lead) {
        if (this.i !== previousStep) this.restCue();
        this.recovery(this.leadEnd - preparationMs(st), this.leadEnd - st.lead, from);
        return;
      }
      return this.count();
    }
    if (this.i !== previousStep && st.cool) {
      this.hooks.led(this.cols.cool);
      this.hooks.play("round");
    } else if ((this.i !== previousStep || before < this.leadEnd) && !st.cool) this.go();
    if (st.phase === "rest") return;
    this.beat(from);
    if (st.cool) this.recovery(this.bodyStart, this.bodyEnd(), from);
    else if (this.hooks.clicks && SWING_ACCENT[st.x.f] !== undefined) {
      const origin = this.bodyStart + SWING_ACCENT[st.x.f];
      if (this.cueSlot(origin, pulseMs(st), from) >= 0) this.hooks.play(st.x.f === "pend" ? "sweep" : "drive", SWING_AUDIO);
    }
  }

  private cueSlot(origin: number, period: number, before: number): number {
    const slot = Math.floor((this.clock - origin) / period);
    const at = origin + slot * period;
    return slot >= 0 && at > before && this.clock - at <= CUE_LATE_MS ? slot : -1;
  }

  private recovery(at: number, end: number, before: number): void {
    if (!this.hooks.recoveryMusic) return;
    const origin = at + RECOVERY_START_MS;
    const slot = this.cueSlot(origin, RECOVERY_PERIOD_MS, before);
    if (slot < 0) return;
    const available = Math.min(end, origin + (slot + 1) * RECOVERY_PERIOD_MS) - this.clock - SPEAKER_LEAD_MS;
    const length = end - this.clock >= 6000 ? 5000 : 2100;
    if (available < length) return;
    const maxDelayMs = Math.min(RHYTHM_AUDIO.maxDelayMs, available - length);
    this.hooks.play(length === 2100 ? "calmend" : slot % 2 ? "calm1" : "calm0", { priority: 0, maxDelayMs });
  }

  private beat(before: number): void {
    const st = this.step, elapsed = this.clock - this.bodyStart, unit = pulseMs(st);
    const n = Math.floor(elapsed / unit);
    const newBeat = n > 0 && n !== this.lastRep;
    this.lastRep = n;
    const half = this.bodyStart + st.ms / 2;
    const switching = !st.cool && (st.x.half || st.x.t && st.x.alternate);
    if (switching && before < half && this.clock >= half && this.clock - half <= CUE_LATE_MS) {
      this.go();
      return;
    }
    const late = elapsed - n * unit;
    if (!newBeat || late > CUE_LATE_MS || !this.hooks.clicks ||
        SWING_ACCENT[st.x.f] !== undefined || st.cool && this.hooks.recoveryMusic) return;
    this.hooks.play(st.reps ? "rep" : "pulse", { priority: RHYTHM_AUDIO.priority, maxDelayMs: RHYTHM_AUDIO.maxDelayMs - late });
  }

  ok(now: number): void {
    if (!this.active || !Number.isFinite(now)) return;
    if (this.advance(now) || !this.active) return;
    if (this.paused) return this.toggle(now);
    const at = this.clock;
    if (this.clock < this.leadEnd) {
      this.leadEnd = this.bodyStart = at;
      this.go();
    } else this.next(at);
    if (this.active) this.mark(now);
  }

  toggle(now: number): void {
    if (!this.active || !Number.isFinite(now)) return;
    if (this.advance(now) || !this.active) return;
    if (this.playback === "running") {
      this.playback = "paused";
      this.hooks.stop?.();
      return;
    }
    const startsNewPlan = this.playback === "prepared";
    this.playback = "running";
    if (startsNewPlan) this.announceEntry();
    else if (this.clock >= this.bodyStart) this.cameraSkipIntro = true;
    this.mark(now);
  }

  stop(now: number): void {
    if (!this.active || !Number.isFinite(now)) return;
    this.tick(now);
    if (!this.active) return;
    this.hooks.stop?.();
    this.finish(false);
  }

  previewProgram(ci: number): Step[] {
    if (!this.active || !this.paused || !Number.isInteger(ci) || ci < 0 || ci >= CIRCUITS.length || ci === this.ci) return [];
    const left = this.left();
    if (left < MIN_SESSION_MS) return [];
    return planRemainder(CIRCUITS[ci], left, PACE, 0, this.step.round, this.workout, { sessionMs: this.totalMs, lowerUsed: this.lowerUsed, warmup: this.step.phase === "warmup" });
  }

  changeProgram(ci: number, now: number): boolean {
    if (!this.active || !this.paused || !Number.isInteger(ci) || ci < 0 || ci >= CIRCUITS.length || !Number.isFinite(now)) return false;
    if (ci === this.ci) return true;
    const steps = this.previewProgram(ci);
    if (!steps.length) return false;
    this.hooks.stop?.();
    this.ci = ci;
    this.steps = steps;
    this.i = 0;
    this.playback = "prepared";
    this.roundSkipped = false;
    this.rebuild();
    this.rebaseStages();
    this.countKey = "";
    this.real = now;
    this.enter(0, this.clock, true);
    this.mark(now);
    return true;
  }

  release(): boolean {
    if (this.active) return false;
    if (this.steps.length) {
      this.releasedSummary = this.summary(false);
      this.steps = [];
      this.after = [];
      this.lowerUsed = [];
      this.i = 0;
      this.countKey = "";
    }
    return true;
  }

  summary(completed: boolean): Summary {
    if (this.releasedSummary) return { ...this.releasedSummary, completed };
    if (!this.steps.length) return { sec: 0, moves: 0, rounds: 0, plannedRounds: 0, completed: false, activeMs: 0, bodyMs: 0, workMs: 0 };
    const sec = Math.max(0, Math.floor(Math.min(this.clock, this.elapsedEnd()) / 1000));
    return { sec, moves: this.moves, rounds: this.completedRounds, plannedRounds: this.plannedRounds, completed, activeMs: this.clock, bodyMs: this.bodyMs, workMs: this.workMs };
  }

  progress(): { passed: number; total: number; skipped: number; fraction: number; blocks: number } {
    return { passed: this.stagePassed, total: this.stageTotal, skipped: this.stageSkipped, fraction: this.stageFraction, blocks: this.stageBlocks() };
  }

  private stageBlocks(): number {
    return Math.max(0, Math.min(5, Math.floor(5 * this.stageFraction + 1e-9)));
  }

  private rebaseStages(): void {
    const remaining = this.steps.length - this.i;
    this.stageTotal = this.stagePassed + remaining;
    this.stageShare = remaining ? (1 - this.stageFraction) / remaining : 0;
  }

  private creditBody(from: number, to: number): void {
    if (this.step.phase === "rest") return;
    const ms = Math.max(0, to - Math.max(from, this.bodyStart));
    this.bodyMs += ms;
    if (!this.step.cool) {
      if (this.step.phase !== "warmup") this.workMs += ms;
      const x = this.step.x, id = x.id || x.f;
      if (ms > 0 && x.lower && this.lowerUsed.indexOf(id) < 0) this.lowerUsed.push(id);
    }
  }

  private rebuild(): void {
    this.rounds = planRounds(this.steps);
    this.plannedRounds = this.settledRounds;
    for (let i = this.i; i < this.steps.length; i++) {
      const st = this.steps[i];
      if (isWork(st) && !sameRound(st, this.steps[i + 1])) this.plannedRounds++;
    }
    this.after = [];
    let sum = 0;
    for (let j = this.steps.length - 1; j >= 0; j--) {
      this.after[j] = sum;
      sum += stepMs(this.steps[j]);
    }
  }

  adjust(direction: number, now: number): boolean {
    if (!Number.isFinite(now) || !Number.isFinite(direction) || !direction) return false;
    this.tick(now);
    if (!this.active) return false;
    const left = this.left();
    const room = Math.max(0, MAX_MIN * 60000 - this.clock);
    let target = Math.max(Math.min(MIN_SESSION_MS, room), Math.min(room, left + (direction > 0 ? 60000 : -60000)));
    const st = this.step;
    if (st.cool) {
      if (target === left) return false;
      st.ms += target - left;
    } else {
      let keep = this.i;
      let protectedMs = Math.max(0, this.bodyEnd() - this.clock);
      if (st.phase === "warmup") while (this.steps[keep + 1] && this.steps[keep + 1].phase === "warmup") {
        keep++;
        protectedMs += stepMs(this.steps[keep]);
      }
      const next = this.steps[keep + 1];
      if (st.side === 1 && next && next.x === st.x && next.side === 2) {
        keep++;
        protectedMs += stepMs(next);
      }
      target = Math.max(target, protectedMs + MIN_COOL);
      if (target === left) return false;
      const last = this.steps[keep];
      let cursor = last.phase === "warmup" ? 0 : (last.order === undefined ? this.circuit.ex.findIndex((x) => x.id === last.x.id) : last.order) + 1;
      let round = last.phase === "warmup" ? 0 : last.round;
      if (cursor >= this.circuit.ex.length) { cursor = 0; round++; }
      const used = this.lowerUsed.slice();
      for (let j = this.i; j <= keep; j++) {
        const x = this.steps[j].x, id = x.id || x.f;
        if (x.lower && used.indexOf(id) < 0) used.push(id);
      }
      this.steps = this.steps.slice(0, keep + 1).concat(planRemainder(this.circuit, target - protectedMs, PACE, Math.max(0, cursor), round, this.workout, { sessionMs: this.clock + target, lowerUsed: used }));
    }

    if (this.i > 0) {
      const prefix = `${this.i}:`;
      this.steps = this.steps.slice(this.i);
      this.i = 0;
      this.countKey = this.countKey.indexOf(prefix) === 0 ? `0:${this.countKey.slice(prefix.length)}` : "";
    }
    this.rebuild();
    this.rebaseStages();
    this.totalMs = this.clock + this.left();
    this.mark(now);
    return true;
  }

  nextTickMs(): number {
    if (!this.active || this.paused) return 1000;
    const countAt = this.leadEnd - this.step.lead;
    if (this.clock < countAt) {
      let wait = Math.min(500, countAt - this.clock);
      if (this.hooks.recoveryMusic) {
        const origin = this.leadEnd - preparationMs(this.step) + RECOVERY_START_MS;
        wait = Math.min(wait, untilGrid(this.clock, origin, RECOVERY_PERIOD_MS));
      }
      return Math.max(1, Math.ceil(wait));
    }
    const unit = this.clock < this.leadEnd ? COUNT_STEP : pulseMs(this.step);
    const origin = this.clock < this.leadEnd ? this.leadEnd : this.bodyStart;
    const elapsed = this.clock - origin;
    const rem = ((elapsed % unit) + unit) % unit;
    const next = rem ? unit - rem : unit;
    let wait = Math.min(500, next, this.bodyEnd() - this.clock);
    if (this.clock >= this.bodyStart) {
      const elapsedBody = this.clock - this.bodyStart;
      if (this.step.cool && this.hooks.recoveryMusic) wait = Math.min(wait, untilGrid(this.clock, this.bodyStart + RECOVERY_START_MS, RECOVERY_PERIOD_MS));
      const accent = SWING_ACCENT[this.step.x.f];
      if (this.hooks.clicks && accent !== undefined) wait = Math.min(wait, untilGrid(this.clock, this.bodyStart + accent, unit));
      if (canZoom(this.step.x.f)) {
        const cycle = PACE[this.step.x.f] * 1000;
        if (cycle > elapsedBody) wait = Math.min(wait, cycle - elapsedBody);
      }

      if ((this.step.x.t && this.step.x.alternate || this.step.x.half) && elapsedBody < this.step.ms / 2) wait = Math.min(wait, this.step.ms / 2 - elapsedBody);
    }
    return Math.max(1, Math.ceil(wait));
  }

  // Front

  figure(section: string, x: number): Element {
    return this.kit.anim("fig", x, FIG_Y, "figures.anim", { section, loop: true });
  }

  figX(span: number[], w: number, from: number): number {
    return centreX(from, TEXT_R - w, span);
  }

  trio(section: string, span: number[], num: string, numRgb: string, l1: string, l2: string, c1 = this.white, c2 = this.gray): Element[] {
    const w = Math.max(this.kit.textWidth(l1), this.kit.textWidth(l2));
    const numR = LAYOUT.leftX + this.kit.segWidth(num) - 1;
    return [this.figure(section, this.figX(span, w, numR)), this.num(num, numRgb)].concat(this.lines(l1, l2, c2, c1));
  }

  num(text: string, rgb: string, ghost = 0): Element {
    return this.kit.segs("num", LAYOUT.leftX, 2, text, rgb, { ghost });
  }

  lines(l1: string, l2: string, c2 = this.gray, c1 = this.white): Element[] {
    const t = this.kit.txt;
    return [t("l1", 71, 0, l1, "small", c1, "top_right"), t("l2", 71, 7, l2, "small", c2, "top_right")];
  }

  private stages(): Element[] {
    const k = this.kit;
    const lit = this.stageBlocks();
    const out: Element[] = [];
    for (let i = 0; i < 5; i++) {
      let col = SLOT_RGB;
      if (this.paused && i < lit) col = GRAY_RGB;
      else if (i < lit) col = this.cols.work;
      const marker = k.rect(`lv${i}`, TEXT_R - DOTS_W + i * 6, 10, 3, 3, k.c(col), 2);
      if (i >= lit) {
        const box = marker as unknown as { fill: string; border_width: number; border_color: string };
        box.fill = "none";
        box.border_width = 1;
        box.border_color = k.c(col);
      }
      out.push(marker);
    }
    return out;
  }

  private nameOf(x: Ex, side: number): string {
    return frontName(x, side, this.kit.textWidth);
  }

  front(): Element[] {
    const st = this.step;
    const x = st.x;
    const NEON = this.kit.NEON;
    const way = this.way();
    const resting = this.phase === "rest";
    const fam = st.cool || resting ? "breathe" : x.f;
    const fway = st.cool || resting ? "" : way;
    const name = resting ? "REST" : st.cool ? x.s : this.nameOf(x, st.side);

    const fx = this.figX(familySpan(fam, fway === "m"), NAME_W, LAYOUT.timerR);
    const lead = this.countNum();
    let bar: Element[];
    let fig: string;
    if (lead) {
      bar = timerBar(this.kit, lead, 5, NEON.white, this.paused, true);
      fig = resting && !this.paused ? REST_FIG : figSection(fam, fway, this.paused ? 3 : 0);
    } else if (resting) {
      bar = timerBar(this.kit, this.bodyStart - this.clock, preparationMs(st), TIME_RGB, this.paused);
      fig = resting && !this.paused ? REST_FIG : figSection(fam, fway, this.paused ? 3 : 0);
    } else {
      bar = timerBar(this.kit, this.bodyEnd() - this.clock, st.ms, TIME_RGB, this.paused);
      const elapsed = Math.max(0, this.clock - this.bodyStart);

      const beat = st.reps ? (Math.floor(elapsed / (PACE[x.f] * 1000)) & 1) + 1 : 1;
      fig = this.paused ? figSection(fam, fway, 3) : figSection(fam, fway, beat, this.cameraView());
    }

    const full = !this.paused && !resting && !st.cool && x.p ? `${name} - ${x.p}` : "";
    const label = full
      ? this.kit.scrolltxt("l1", TEXT_R - NAME_W, 0, full, NAME_W - 1, { color: this.white, rate: 720, start: 1500, repeat: 2500 })
      : this.kit.txt("l1", TEXT_R, 0, name, "small", this.white, "top_right");
    const out: Element[] = [this.figure(fig, fx), label];
    return out.concat(bar, this.stages());
  }

  frontDone(s: Summary): Element[] {
    const short = s.sec < 100;
    const n = short ? s.sec : Math.round(s.sec / 60);
    return this.trio("don", doneSpan(), String(n), this.cols.work, s.completed ? "DONE" : "ENDED", short ? "SEC" : "MIN", this.kit.c(this.cols.work));
  }

  back(title = this.circuit.name, backKey = "BACK end"): Element[] {
    const k = this.kit;
    const st = this.step;
    const x = st.x;
    const rounds = this.rounds;
    const s = ceilS(this.bodyEnd() - this.clock);
    let big: string;
    if (this.paused) big = "PAUSED";
    else if (this.phase === "rest") big = this.countNum() ? `GET READY ${this.countNum()}` : `REST ${ceilS(this.bodyStart - this.clock)} s`;
    else if (st.cool) big = `BREATHE ${s} s`;
    else if (this.clock < this.leadEnd) big = `${x.s} ${st.reps || `${Math.ceil(st.ms / 1000)} s`}`;
    else if (st.reps) big = `${x.s} ${Math.max(1, st.reps - Math.max(0, Math.floor((this.clock - this.bodyStart) / (PACE[x.f] * 1000))))}`;
    else big = `${x.s} ${s} s`;
    const nst = this.steps[this.i + 1];
    let nx: string;
    if (this.phase === "rest") nx = `NEXT ${stepLine(st)}`;
    else if (!nst) nx = "NEXT the finish";
    else if (nst.cool) nx = "NEXT bell down, breathe";
    else if (st.side === 1 && nst.side === 2 && nst.x === x) nx = "NEXT the other side";
    else nx = `NEXT ${stepLine(nst)}`;
    nx = k.wrapWidth(nx)[0];
    const cue = k.wrapWidth(x.cue).slice(0, 2);
    while (cue.length < 2) cue.push("");

    const stages = `STAGES ${this.stagePassed}/${this.stageTotal}${this.stageSkipped ? ` SKIP ${this.stageSkipped}` : ""}`;
    const timeLine = this.paused ? `LEFT ${clock2(ceilS(this.left()))} ${stages}` : `LEFT${pad(k)} ${stages}`;
    const round = `${Math.min(st.round, rounds - 1) + 1}/${rounds}`;
    const phase = this.phase === "warmup" ? "WARM UP" : this.phase === "rest" ? "REST" : st.cool ? "COOL DOWN" : `FLEX R${round}${st.side ? ` ${sideWord(x, st.side)}` : ""}`;
    let right = `${phase} WHEEL program`;

    if (k.textWidth(title) + k.textWidth(right) + 2 > 142) {
      const compact = this.phase === "work" ? `R${round}${st.side ? x.side === 2 ? ` W${st.side}/2` : st.side === 1 ? " L" : " R" : ""}` : st.cool ? "BREATHE" : phase;
      right = `${compact} WHEEL choose`;
      if (k.textWidth(title) + k.textWidth(right) + 2 > 142) right = `${compact} WHEEL pick`;
    }
    const out = k.terminal({
      title,
      right,
      big,
      lines: cue.concat([nx, timeLine]),
      keys: this.paused ? `OK/START resume  ${backKey}` : `START pause  OK next  ${backKey}`,
      keysFont: "small",
    });
    out.push(this.backClock(!this.paused));
    return out;
  }

  backClock(on: boolean): Element {
    const k = this.kit;
    return k.back(k.countdown("b_clock", CLOCK_X(k), CLOCK_Y, on ? this.endWall : 0, { color: on ? k.grey(9) : "#000000FF", z: on ? 5 : 0 }));
  }
}

function pulseMs(st: Step): number {
  if (st.cool) return PACE.breathe * 1000;
  return st.reps ? PACE[st.x.f] * 1000 : PACE[st.x.f] * 500;
}

function untilGrid(clock: number, origin: number, period: number): number {
  return clock < origin ? origin - clock : period - (clock - origin) % period;
}

const CLOCK_Y = 57;
let clockX = 0;
const CLOCK_X = (k: Kit) => clockX || (clockX = 2 + k.textWidth("LEFT "));
let PAD = "";

function pad(k: Kit): string {
  if (!PAD) while (k.textWidth("LEFT" + PAD) < k.textWidth("LEFT 00:00")) PAD += " ";
  return PAD;
}
