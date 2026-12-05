import { Painter, Music, runApp, txt, rect, anim, sound, terminal, wrap, load, save, readSettings, capY, type AppHandle, type Element } from "@shared/painter";
import manifest from "./appmeta/manifest.json";
import { VIEWS } from "../lib/views";
import { MUSIC } from "../lib/music";
import { splitName, partEnds } from "../lib/card";

const APP = manifest.id;
const TICK_MS = 150;
const IDLE_MS = 1000;
const FOCUS_MS = 20000;
const OFFER_MS = 10000;
const BASE = 36;
const ALL = 46;
const OFFER = "10 more views?";

const DEFAULTS = { audio: true, sound: true, music: true };
let settings = DEFAULTS;
const play = (name: string) => {
  if (settings.audio && settings.sound) sound(APP, name);
};

const playbackMusic = {
  clips: MUSIC.clips,
  ms: MUSIC.ms,
  pieces: MUSIC.pieces.map((piece) => Object.assign({}, piece, { intro: { e: piece.intro.e, ms: piece.intro.ms } })),
};
const music = new Music(APP, playbackMusic, { awake: true });

class FujiPainter extends Painter {
  override draw(elements: Element[]): void {
    super.draw(elements);

    const shown = cue || (auto && offerAt === null) ? painter.snapshot() : null;
    if (!shown) return;
    cueDue(shown);
    const focus = nativeSubmitted(shown);

    if (focus) super.draw([focus].concat(backPanel()));
  }
}
const painter = new FujiPainter(APP, { hold: true });
let view = 0;
let set = BASE;
let auto = true;
let shownAt = 0;

type NativePhase = "name" | "show-pending" | "show-submitted" | "focus-queued" | "end-pending" | "end-queued";
let nativePhase: NativePhase = "name";
let nativeAt = 0;
let seq = 0;
let parts: string[] = [];
let partEnd: number[] = [];
let endAt = 0;
let offerAt: number | null = null;
let heldFront: Element[] | null = null;

let cue: { text: string; run: () => void } | null = null;
let app: AppHandle | null = null;
let clockAt = Date.now();

function appNow(): number {
  const now = Date.now();
  if (now < clockAt) {
    const correction = now - clockAt;
    shownAt += correction;
    if (nativePhase !== "name" && nativePhase !== "show-pending") nativeAt += correction;
    if (nativePhase === "end-queued") endAt += correction;
    if (offerAt !== null) offerAt += correction;
  }
  clockAt = now;
  return now;
}

const two = (n: number) => (n < 10 ? "0" : "") + n;

const ROW1 = capY("small", 2);
const ROW2 = capY("small", 9);
const nameMs = () => partEnd[partEnd.length - 1];

function nameFrame(part = 0): Element[] {
  return [
    rect("card", 0, 0, 72, 16, "#060A1EFF", 6),
    txt("num", 1, ROW1, `${view + 1}/${set}`, "small", "#FFB000FF", "top_left", 7),
    txt("name", 1, ROW2, parts[part], "small", VIEWS[view][7], "top_left", 7),
  ];
}

function front(): Element[] {
  if (offerAt !== null) {
    return [
      rect("card", 0, 0, 72, 16, "#060A1EFF", 6),
      txt("num", 1, ROW1, OFFER, "small", "#FFB000FF", "top_left", 7),
      txt("name", 1, ROW2, "OK yes  BACK exit", "small", "#F2E8C0FF", "top_left", 7),
    ];
  }
  if (!auto) {

    if (heldFront && heldFront[0].type === "animation" && !painter.hasElement(heldFront[0].id)) heldFront = null;
    return heldFront || nameFrame();
  }
  recoverNative();
  const e = appNow() - shownAt;
  if (nativePhase === "name" && e < nameMs()) {
    let p = 0;
    while (e >= partEnd[p]) p++;
    return nameFrame(p);
  }
  const id = `a${seq}`, file = `f${two(view + 1)}.anim`;
  if (nativePhase === "name") nativePhase = "show-pending";

  if (nativePhase === "show-pending") return [anim(id, 0, 0, file, { section: "show" }, 2)];
  if (nativePhase === "end-pending" || nativePhase === "end-queued") return [anim(id, 0, 0, file, { section: "end", after: true }, 2)];
  return [anim(id, 0, 0, file, { section: "focus", loop: true, after: true }, 2)];
}

const cardText = () => `${view + 1}/${set}`;

function after(text: string, run: () => void): void {
  cue = { text, run };
}

function cueDue(submitted: Element[]): void {
  if (!cue) return;
  const c = cue;
  if (!submitted.some((e) => e.type === "text" && e.id === "num" && e.text === c.text)) return;
  cue = null;
  c.run();
}

function nativeSubmitted(submitted: Element[]): Element | null {
  if (!auto || offerAt !== null) return null;
  const shown = submitted.find((e) => e.type === "animation" && e.id === `a${seq}`) as (Element & { section?: string }) | undefined;
  if (!shown) return null;
  const now = appNow();
  if (shown.section === "show" && (nativePhase === "name" || nativePhase === "show-pending")) {
    nativeAt = now;
    nativePhase = "show-submitted";
    cue = null;
    if (settings.audio && settings.music) music.play(view, "show");
    return anim(`a${seq}`, 0, 0, `f${two(view + 1)}.anim`, { section: "focus", loop: true, after: true }, 2);
  }
  if (shown.section === "focus" && nativePhase === "show-submitted") nativePhase = "focus-queued";
  if (shown.section === "end" && nativePhase === "end-pending") {
    nativePhase = "end-queued";
    const focusAt = nativeAt + VIEWS[view][2];
    const passMs = VIEWS[view][3];
    endAt = focusAt + Math.ceil((now - focusAt) / passMs) * passMs;
    if (settings.audio && settings.music) music.play(view, "end", endAt);
  }
  return null;
}

function recoverNative(): void {
  if (nativePhase === "name" || nativePhase === "show-pending" || painter.hasElement(`a${seq}`)) return;
  nativePhase = "show-pending";
  nativeAt = 0;
  endAt = 0;
  music.stop();
}

let panel: Element[] = [];
let panelKey = "";
function backPanel(): Element[] {
  const key = `${view}|${auto}|${set}|${offerAt !== null}`;
  if (key === panelKey) return panel;
  panelKey = key;
  if (offerAt !== null) {
    panel = terminal({
      title: "FUJI 36 VIEWS",
      right: "37-46",
      lines: ["Ten more prints were added to", "the series later.", "", "OK  show them, then all 46", "BACK  leave"],
      bright: 2,
      keys: "OK/START show  BACK leave",
      keysFont: "small",
    });
    return panel;
  }
  const [en, romaji] = VIEWS[view];
  const head = wrap(en);
  panel = terminal({
    title: `FUJI 36 VIEWS${auto ? "" : "  PAUSED"}`,
    right: `${view + 1}/${set}`,
    lines: head.concat(wrap(romaji), [view < BASE ? "Hokusai, c.1830-32" : "Hokusai, one of the ten added", "WHEEL view  HOLD OK random"]).slice(0, 6),
    bright: head.length,
    keys: auto ? "START pause  OK next" : "START replay  OK next",
    keysFont: "small",
  });
  return panel;
}

function persist(): void {

  save("fuji", { view: view < BASE ? view : 0 });
}

function show(v: number, quiet?: boolean): void {
  if (!isFinite(v)) return;
  view = ((Math.floor(v) % set) + set) % set;
  seq += 1;
  shownAt = appNow();
  nativePhase = "name";
  nativeAt = 0;
  endAt = 0;
  heldFront = null;
  parts = splitName(VIEWS[view][0]);
  partEnd = partEnds(parts);

  cue = null;
  if (!auto) return;
  if (settings.audio && settings.music) {
    const v = view;
    after(cardText(), () => music.play(v, "intro"));
  } else if (!quiet) after(cardText(), () => play("tok"));
}

function pause(): void {
  if (!auto || offerAt !== null) return;
  auto = false;
  const shown = painter.snapshot().filter((e) => e.display !== "back" && e.id !== "_hb");
  const moving = shown.find((e) => e.type === "animation" && e.id === `a${seq}`);
  if (moving) {
    heldFront = [Object.assign({}, moving, { section: "hold", loop: false, await_previous_end: false })];
  } else if (shown.some((e) => e.type === "text" && e.id === "num" && e.text === `${view + 1}/${set}`)) {
    heldFront = shown;
  } else heldFront = null;
  cue = null;
  music.stop();
}

function passes(passMs: number): number {
  const n = Math.max(1, Math.round(FOCUS_MS / passMs));

  const loop = settings.audio && settings.music ? Math.max(1, Math.round(MUSIC.pieces[view].focus.ms / passMs)) : 1;
  return Math.ceil(n / loop) * loop;
}

function nextChangeAt(): number {
  const now = appNow();
  if (offerAt !== null) return offerAt + OFFER_MS;
  if (!auto) return Infinity;
  const e = now - shownAt;
  if (nativePhase === "name" && e < nameMs()) {
    let p = 0;
    while (e >= partEnd[p]) p++;
    return shownAt + partEnd[p];
  }
  if (nativePhase === "end-queued") return endAt + VIEWS[view][4];
  if (nativePhase === "focus-queued") return nativeAt + VIEWS[view][2] + (passes(VIEWS[view][3]) - 0.5) * VIEWS[view][3];
  return 0;
}

function pace(): void {
  const at = nextChangeAt();
  if (app) app.setTick(at && at - appNow() < IDLE_MS + TICK_MS ? TICK_MS : IDLE_MS);
}

function step(): void {
  const now = appNow();
  if (offerAt !== null) {
    if (now - offerAt > OFFER_MS && app) app();
    return;
  }
  if (!auto) return;
  recoverNative();
  if (nativePhase === "name") {
    if (now >= shownAt + nameMs()) nativePhase = "show-pending";
    return;
  }
  if (nativePhase === "end-queued") {
    if (now >= endAt + VIEWS[view][4]) show(view + 1, true);
    return;
  }
  if (nativePhase !== "focus-queued") return;
  const passMs = VIEWS[view][3];
  const focusAt = nativeAt + VIEWS[view][2];
  if (now >= focusAt + (passes(passMs) - 0.5) * passMs) nativePhase = "end-pending";
}

function main(): void {
  const saved = load("fuji", { view: 0 });
  auto = true;
  show(typeof saved.view === "number" && isFinite(saved.view) && saved.view >= 0 && saved.view < BASE ? Math.floor(saved.view) : 0, true);
  app = runApp({
    app: APP,
    tickMs: TICK_MS,
    painter,
    drawOnInput: true,
    tick: () => {
      step();
      pace();
    },
    frame: () => front().concat(backPanel()),
    onExit: () => {
      cue = null;
      persist();
      music.stop();
    },
    onBack: () => {

      if (set === BASE && offerAt === null) {
        offerAt = appNow();
        const playing = auto;

        after(OFFER, () => {
          music.stop();
          if (playing) play("tok");
        });
        pace();
        return true;
      }
      return false;
    },
    input: (e) => {
      onInput(e);
      pace();
    },
  });
}

function onInput(e: BusyInputEvent): void {
  if (offerAt !== null) {
    if ((e.key === "ok" || e.key === "start") && e.action === "short") {
      offerAt = null;
      set = ALL;
      auto = true;
      show(BASE, true);
      if (!(settings.audio && settings.music)) after(cardText(), () => play("chime"));
    } else if (e.key === "encoder") {
      offerAt = null;
      show(view, true);
    }
    return;
  }
  if (e.key === "encoder") return show(view + (e.delta > 0 ? 1 : -1));
  if (e.key !== "ok" && e.key !== "start") return;
  if (e.action === "short" && e.key === "start") {
    if (auto) pause();
    else {
      auto = true;
      show(view, true);
      if (!(settings.audio && settings.music)) after(cardText(), () => play("chime"));
    }
    persist();
  } else if (e.action === "short" && e.key === "ok") {
    show(view + 1);
  } else if (e.action === "long" && e.key === "ok") {

    let n = Math.floor(Math.random() * (set - 1));
    if (n >= view) n++;
    show(n);
  }
}

readSettings(APP, DEFAULTS).then((s) => {
  settings = s;
  main();
}).catch((err: unknown) => console.error(`${APP}: startup: ${String(err)}`));
