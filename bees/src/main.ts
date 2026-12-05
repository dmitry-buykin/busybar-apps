import { Painter, runApp, bitmap, txt, rect, sound, deferSound, terminal, readSettings, textWidth, shade, load, save, NEON, c, type Element } from "@shared/painter";
import manifest from "./appmeta/manifest.json";
import { BED_MS, BED_LEAD_MS, BED_EVENT_MS, BED_GROUPS } from "../lib/bed";

const APP = manifest.id;
const TICK_MS = 200;
const GUARD_MS = 1000;
const SAVE_KEY = "apiary";

const DEFAULTS = { sound: true, pace: "20", year: "20", auto_harvest: true, light_cues: true };
let settings = DEFAULTS;
let paceMin = 20;
let yearMs = 20 * 60000;

class ApiaryPainter extends Painter {
  snapshot(): Element[] { return []; }
}

const painter = new ApiaryPainter(APP, {
  hold: true,
  onAccepted: () => {
    if (bedReady) return;
    bedReady = true;
    if (lastUnit) bedAt = Date.now();
    armBed();
  },
  onInvalidated: () => {
    bedReady = false;
    armBed();
  },
});

interface Flower {
  id: number;
  head: string;
  x: number;
  y: number;
  petal: string;
  centre: string;
}
let flowerIds = 0;
const fl = (head: string, x: number, y: number, petal: string, centre = ""): Flower => ({ id: flowerIds++, head, x, y, petal, centre });

const POPPY = "#1A0604";
const BLUE = "#2A3AA0";
const SUMMER_PHASES: Flower[][] = [
  [fl("poppy", 28, 5, "#FF4A2A", POPPY), fl("poppy", 34, 10, "#FF6A30", POPPY), fl("poppy", 40, 4, "#FF3A3A", POPPY), fl("poppy", 46, 9, "#FF4A2A", POPPY),
    fl("poppy", 52, 4, "#FF6A30", POPPY), fl("poppy", 58, 8, "#FF3A3A", POPPY), fl("poppy", 66, 11, "#FF4A2A", POPPY)],
  [fl("cornflower", 28, 4, "#6A9CFF", BLUE), fl("cornflower", 34, 9, "#8A86FF", BLUE), fl("cornflower", 40, 3, "#6A9CFF", BLUE), fl("cornflower", 46, 8, "#5A8CFF", BLUE),
    fl("cornflower", 52, 5, "#8A86FF", BLUE), fl("cornflower", 58, 7, "#6A9CFF", BLUE), fl("cornflower", 65, 11, "#5A8CFF", BLUE)],
  [fl("sunflower", 29, 4, "#FFD020", "#5A2A0A"), fl("sunflower", 38, 7, "#FFC818", "#5A2A0A"), fl("sunflower", 47, 3, "#FFD020", "#5A2A0A"),
    fl("sunflower", 55, 6, "#FFC818", "#5A2A0A"), fl("poppy", 62, 11, "#FF4A2A", POPPY), fl("cornflower", 68, 10, "#6A9CFF", BLUE)],
];
const PHASE_NAMES = ["POPPIES", "CORNFLOWERS", "SUNFLOWERS"];
const PHASE_FACTS = ["Bees cannot see red; poppies glow in UV.", "Cornflowers are rich in nectar.", "A sunflower is 1000+ tiny flowers."];

interface Season {
  name: string;
  sky: string[];
  grass: string[];
  stem: string;
  leaf: string;
  sun: number[];
  sunCol: string[];
  halo: number;
  flowers: Flower[];
  speed: number;
  rate: number;
  refill: number;
  mood: number;
  honey: string;
  wax: string;
  source: string;
  tone: string;
  motes: number;
  mote: string[];
  fact: string;
}

const SEASONS: Season[] = [
  {
    name: "SPRING", sky: ["#1A4C96FF", "#6AA6D8FF"], grass: ["#6ED45A", "#34A040", "#1C6E2A"], stem: "#2E8A34", leaf: "#5CC850",
    sun: [66, 2, 4], sunCol: ["#FFF8D0", "#FFE050", "#FFB828"], halo: 0.35,
    flowers: [fl("blossom", 28, 4, "#FFF0F6", "#FFD21F"), fl("dandelion", 34, 9, "#FFD830", "#FF9A10"), fl("blossom", 40, 3, "#FF9CCF", "#FFD21F"),
      fl("blossom", 46, 8, "#E8B0FF", "#FFD21F"), fl("dandelion", 52, 5, "#FFD830", "#FF9A10"), fl("blossom", 58, 10, "#FFF0F6", "#FFD21F"), fl("blossom", 66, 11, "#FF9CCF", "#FFD21F")],
    speed: 0.7, rate: -0.08, refill: 16, mood: 0, honey: "#FFC83A", wax: "#E2C890", source: "BLOSSOM", tone: "GOLDEN", motes: 3, mote: ["#FFC8E0", "#FFFFFF"],
    fact: "Spring workers bring pollen to the hive.",
  },
  {
    name: "SUMMER", sky: ["#0A347EFF", "#3C86CCFF"], grass: ["#A8D040", "#64A024", "#3A6A14"], stem: "#3C8C22", leaf: "#7ABE36",
    sun: [66, 1, 5], sunCol: ["#FFFBD8", "#FFE040", "#FF9A10"], halo: 0.3,
    flowers: SUMMER_PHASES[0],
    speed: 0.8, rate: 1.3, refill: 13, mood: 0, honey: "#FF9C1A", wax: "#E2C890", source: "WILDFLOWER", tone: "AMBER", motes: 2, mote: ["#FFFFFF", "#FFF4C0"],
    fact: "Bees fan their wings to cool the hive.",
  },
  {
    name: "LAVENDER", sky: ["#2C3080FF", "#D88A58FF"], grass: ["#7A9A52", "#4E6E3A", "#30482A"], stem: "#7AA080", leaf: "#7AA080",
    sun: [64, 9, 4], sunCol: ["#FFE8B0", "#FFA848", "#F06A30"], halo: 0.3,
    flowers: [fl("lavender", 28, 4, "#C090FF"), fl("lavender", 34, 7, "#A070F8"), fl("lavender", 40, 3, "#C090FF"), fl("lavender", 46, 6, "#A070F8"),
      fl("lavender", 52, 3, "#C090FF"), fl("lavender", 58, 6, "#A070F8"), fl("lavender", 69, 5, "#C090FF")],
    speed: 0.7, rate: -0.12, refill: 15, mood: 0, honey: "#FFE68A", wax: "#A8803C", source: "LAVENDER", tone: "PALE", motes: 2, mote: ["#FFE08A", "#FFE08A"],
    fact: "A forager visits 50-100 flowers a trip.",
  },
  {
    name: "AUTUMN", sky: ["#34465EFF", "#8A96A0FF"], grass: ["#A8844E", "#6E5232", "#48341E"], stem: "#5E4E2A", leaf: "#5E6A2E",
    sun: [66, 3, 3], sunCol: ["#FFF4D8", "#F8D890", "#D8A868"], halo: 0.25,
    flowers: [fl("aster", 29, 4, "#B898FF", "#FFC830"), fl("heather", 36, 10, "#E8509E"), fl("aster", 44, 5, "#C8A8FF", "#FFC830"),
      fl("heather", 51, 9, "#FF6EB8"), fl("aster", 58, 4, "#B898FF", "#FFC830"), fl("heather", 66, 10, "#E8509E")],
    speed: 0.55, rate: -0.18, refill: 20, mood: 1, honey: "#C8641C", wax: "#E2C890", source: "HEATHER", tone: "DARK", motes: 3, mote: ["#FF7A1A", "#E0A030"],
    fact: "Heather honey is a gel until it is stirred.",
  },
  {
    name: "WINTER", sky: ["#2A3244FF", "#6E7884FF"], grass: ["#F2F7FF", "#C6D2E2", "#8A98AE"], stem: "#7A6A50", leaf: "#7A6A50",
    sun: [64, 7, 2], sunCol: ["#FFFFFF", "#E8ECF0", "#A8B0BC"], halo: 0.2,
    flowers: [fl("teasel", 29, 4, "#F2F7FF", "#5A4A30"), fl("stalk", 36, 9, "#F2F7FF"), fl("teasel", 44, 5, "#F2F7FF", "#5A4A30"),
      fl("stalk", 51, 8, "#F2F7FF"), fl("teasel", 58, 6, "#F2F7FF", "#5A4A30"), fl("stalk", 68, 10, "#F2F7FF")],
    speed: 0.45, rate: -0.25, refill: 0, mood: 2, honey: "#FFC83A", wax: "#E2C890", source: "", tone: "", motes: 6, mote: ["#FFFFFF", "#E6EEFF"],
    fact: "The winter cluster shivers to keep warm.",
  },
];
const WINTER = 4;

const FACTS = {
  dance: ["The waggle dance shows the way to food.", "A longer waggle run: the food is farther."],
  swarm: "Workers can forage far from the hive.",
  smoke: "Smoke masks the bees' alarm scent.",
  full: "Bees cap ripe honey at about 18% water.",
  newbee: "A summer worker lives about six weeks.",
  store: ["Bees dry nectar from 80% to 18% water.", "Bees store honey at the top of the comb."],
  eat: "The cluster eats its way up the comb.",
  hungry: "Out of honey: beekeepers feed syrup.",
};

const HIVE = [
  "......DDDDLLLLL.........",
  "....SSffffFFFFFMM.......",
  "...DffiwiwiwiwiFFL......",
  "..SfwiiiwiiiwiiiwFM.....",
  ".DfiwiiiwiiiwiiiwiFL....",
  ".SfwiwiwiwiwiwiwiwFM....",
  ".DfiiiwiiiwiiiwiiiFL....",
  "SfwiiiwiiiwiiiwiiiwFM...",
  "DfiwiwiwiwiwiwiwiwiFL...",
  "SfiiwiiiwiiiwiiiwiiFM...",
  "DfiiwiiiwiiiwiiiwiiFL...",
  "Sfiwiwiwiwiwiwiwiwidd...",
  "Dfiiiiiiiiiiiiiiiiidd...",
  "Sfiiiiiiiiiiiiiiiiidd...",
  "bbbbbbbbbbbbbbbbbbbbBBBB",
];
const HIVE_W = 24;
const HIVE_H = 15;
const HIVE_COL: Record<string, string> = {
  L: "#E0A848", M: "#B07A30", D: "#8A5A20", S: "#6A4418", F: "#F0C878", f: "#C89450",
  i: "#000000", w: "#705228", d: "#000000", b: "#6A4A28", B: "#A07848",
};
const WAX_CAP = "#FFF2C8";
const SNOW = ["#F2F7FF", "#C6D2E2"];
const CELLS = [[5, 3], [9, 3], [13, 3], [3, 6], [7, 6], [11, 6], [15, 6], [5, 9], [9, 9], [13, 9]];
const CELL_PX = 8;
const CELL_DX = [1, 0, 1, 2, 0, 1, 2, 1];
const CELL_DY = [2, 1, 1, 1, 0, 0, 0, -1];
const COMB_CAP = CELLS.length * CELL_PX;

const DOOR_X = 21;
const DOOR_Y = 12;
const DOOR_IX = 18;
const DOOR_IY = 12;
const REST_X = [2, 6, 10, 14, 4, 8, 12, 15];
const REST_Y = [13, 13, 13, 12, 12, 12, 13, 13];
const DANCE_X = 8;
const DANCE_Y = 7;
const WALK_SPEED = 0.5;
const MAX_LAYERS = 6;
const MAX_BEES = 5;
const DEPARTING_BEES = 2;
const NECTAR_MAX = 3;
const MOVE_H = 14;

const BEE_Y = "#FFD21F";
const BEE_K = "#2A1A06";
const BEE_B = "#9A6A10";
const WING = "#E6F8FF";
const POLLEN = "#FF8A1A";

const HEADS: Record<string, { rows: string[]; cx: number; cy: number }> = {
  blossom: { rows: [".P.P.", "PPpPP", ".pcp.", "PPpPP", ".p.p."], cx: 2, cy: 2 },
  dandelion: { rows: [".PPP.", "PPPPP", "PPcPP", "PpPpP", ".ppp."], cx: 2, cy: 2 },
  sunflower: { rows: ["..P.P..", ".PPPPP.", "PPkkkPP", ".Pkckp.", "PPkkkpp", ".ppppp.", "..p.p.."], cx: 3, cy: 3 },
  poppy: { rows: [".PPP.", "PPPPp", "PPkPp", ".Ppp."], cx: 2, cy: 2 },
  cornflower: { rows: ["P.P.P", ".PpP.", "PpcpP", ".ppp."], cx: 2, cy: 2 },
  lavender: { rows: ["..P..", "P.p.P", "p.P.p", "P.p.P", "p.P.p", "g.p.g", ".g.g."], cx: 2, cy: 1 },
  heather: { rows: ["..P..P.", "P.p.Pp.", "pP.PpP.", "PpPPp.P", "lPpPpPl", ".lPlpl.", "..lll.."], cx: 3, cy: 2 },
  aster: { rows: ["..P.P..", ".PPpPP.", "PPpcpPP", ".PPpPP.", "..P.P.."], cx: 3, cy: 2 },
  teasel: { rows: [".w.", "wkw", "kkk", "kck", ".k."], cx: 1, cy: 2 },
  stalk: { rows: [".w.", "wgw", ".g."], cx: 1, cy: 1 },
};
const NECTAR_K = [0.6, 0.76, 0.9, 1];

const K_COMB = 0;
const K_SIP = 1;
const K_FLY = 2;
const K_UP = 3;
const K_DOWN = 4;
const K_RISE = 5;
const K_LAND = 6;
const K_ENTER = 7;
const K_DANCE = 8;
const K_CLUSTER = 9;
const K_EAT = 10;
const K_BUZZ = 11;
const K_HOME = 12;
const K_HOVER = 13;
const K_ARRIVE = 14;

const K_RANK = [1, 5, 3, 3, 3, 8, 9, 9, 7, 1, 3, 7, 3, 4, 4];
const K_ONCE = [0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0];
const WING_LAYERS = ["", "_pair", "_group", "_four", "_five"];

const COMB = ["comb1", "comb2", "comb3"];
const CLUS = ["clus1", "clus2", "clus3"];
const WINTER_BUZZ = ["winterBuzz1", "winterBuzz2"];
const WINTER_DANCE = ["winterDance1", "winterDance2"];
const UNITS: string[][][] = [
  [COMB, ["sip1", "sip2", "sip3"], [], [], [], ["rise1"], ["land1", "land2"], ["enter"], ["dance"], CLUS, ["eat"], WINTER_BUZZ, [], ["hov1", "hov2"], []],
  [COMB, ["asip", "sip2"], [], [], [], ["arise"], ["land1", "land2"], ["enter"], ["dance"], CLUS, ["eat"], WINTER_BUZZ, [], ["hov1", "hov2"], []],
];

const FLY = [["flyL1", "flyL2"], ["flyM1", "flyM2"], ["flyH1", "flyH2"]];
const HOMEWARD = [["homeL"], ["homeM"], ["homeH"]];
const ARRIVE = [["arriveL"], ["arriveM"], ["arriveH"]];
const UP = [["upLM"], ["upMH"]];
const DOWN = [[], ["downML"], ["downHM"]];

const END_REG: Record<string, number> = {
  flyL1: 0, flyL2: 0, homeL: 0, downML: 0, hov1: 0, hov2: 0, arriveL: 0, arriveM: 0, arriveH: 0,
  flyM1: 1, flyM2: 1, homeM: 1, upLM: 1, downHM: 1, rise1: 1, rise2: 1, arise: 1,
  flyH1: 2, flyH2: 2, homeH: 2, upMH: 2,
};
const PHASE_STAY_MS = 5 * 60000;

const HOLD_TICKS = 25;
const SOUND_LAG_MS = 150;
const HOVER_TICKS = 3;

const ARC: number[] = [];
for (let i = 0; i <= 32; i++) ARC.push(Math.sin((i / 32) * Math.PI));
const WOB: number[] = [];
const SWAY: number[] = [];
for (let i = 0; i < 32; i++) WOB.push(Math.round(Math.sin((i / 32) * 2 * Math.PI) * 1.2));
for (let i = 0; i < 64; i++) SWAY.push(Math.round(Math.sin((i / 64) * 2 * Math.PI) * 1.1));

const DANCE_N = 24;
const DANCE_TICKS = 7;
const BUZZ_TICKS = 2;
const DANCE_DX: number[] = [];
const DANCE_DY: number[] = [];
for (let i = 0; i < DANCE_N; i++) {
  const a = (i / DANCE_N) * Math.PI * 4;
  const run = Math.abs(Math.cos(a)) > 0.7;
  DANCE_DX.push(Math.round(Math.sin(a) * 2.5));
  DANCE_DY.push(Math.round(Math.sin(2 * a) * 1.4 + (run ? (i % 2 ? 0.8 : -0.8) : 0)));
}

const BALLS = [
  [["YbY", "bYY"], ["YYb", "YbY"]],
  [[".YbY.", "YbYYb", "bYYbY", "YYbYY"], [".bYY.", "YYbYY", "YbYbY", "bYYbY"]],
  [["..YbY..", ".YbYYb.", "bYYbYYb", ".YbYbY.", "..YYb.."], ["..bYY..", ".YYbYY.", "YbYYbYY", ".bYYbY.", "..YbY.."]],
];

const ri = (v: number) => ((v + 1024.5) | 0) - 1024;
const rnd = (n: number) => (Math.random() * n) | 0;

interface Bee {
  x: number;
  y: number;
  ly: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  h: number;
  ai: number;
  ad: number;
  n: number;
  state: BeeState;
  next: WalkNext;
  wait: number;
  flower: number;
  load: boolean;
  dir: number;
  reg: number;
  arr: boolean;
  aim: number;
  hold: number;
  go: number;
}
const REST = 0;
const WALK = 1;
const OUT = 2;
const HOVER = 3;
const SIP = 4;
const HOME = 5;
const STORE = 6;
const DANCE = 7;
const EAT = 8;
const BUZZ = 9;
type BeeState = typeof REST | typeof WALK | typeof OUT | typeof HOVER | typeof SIP | typeof HOME | typeof STORE | typeof DANCE | typeof EAT | typeof BUZZ;
type WalkNext = typeof REST | typeof OUT | typeof STORE | typeof EAT | typeof DANCE;
const flying = (b: Bee) => b.state === OUT || b.state === HOVER || b.state === HOME;
const outside = (b: Bee) => flying(b) || b.state === SIP;

let season = 0;
let tick = 0;
let honey = 0;
let budget = 0;
let layers: number[][] = [];
let jars = 0;
const byType = [0, 0, 0, 0];
let harvestT = -1;
let fullAt = 0;
const HARVEST_RETRY_MS = 30000;
let harvestRetryAt = 0;
const SEASON_SAVE_MS = 10000;
let seasonSaveAt = 0;
let harvestManual = false;
let danceCooldown = 100;
let danceN = 0;
let storeN = 0;
let fact = "";
let factT = 0;
let swarmX = 0;
let swarmY = 0;
let swarmOn = false;
let msg1 = "";
let msg2 = "";
let msgT = 0;
let productionAt = 0;
let msgW = 6;
let msgCol = "#FFFFFFFF";
let bedAt = 0;
let lastUnit = "";
let follow = -1;
let moments = 0;
let bedTimer = 0;
let bedReady = false;
let hunger = 0;
let winterAt = 0;
let winterDanceAt = 0;
let seasonMs = 0;
let phase = 0;
const bees: Bee[] = [];

const SLOTS = 7;
const flowers: (Flower | null)[] = [null, null, null, null, null, null, null];
const life = [4, 4, 4, 4, 4, 4, 4];
const wilt = [0, 0, 0, 0, 0, 0, 0];
const nectar = [NECTAR_MAX, NECTAR_MAX, NECTAR_MAX, NECTAR_MAX, NECTAR_MAX, NECTAR_MAX, NECTAR_MAX];
const sitting = [0, 0, 0, 0, 0, 0, 0];
const moteX: number[] = [];
const moteY: number[] = [];
const moteP: number[] = [];

let trFrom = 0;
let trTo = 0;
let trAt = 0;
let trMs = 0;
let trStep = 16;
const trOld: (Flower | null)[] = [null, null, null, null, null, null, null];
const trNew: (Flower | null)[] = [null, null, null, null, null, null, null];
const trSlotAt = [0, 0, 0, 0, 0, 0, 0];
let moteSeason = 0;
const TR_STEPS = 16;
const TR_SEASON_MS = 40000;
const TR_PHASE_MS = 30000;
const TR_WHEEL_MS = 4000;

const isFull = () => honey >= COMB_CAP - 0.001;
const departing = () => swarmOn ? DEPARTING_BEES : 0;
const canAddBee = () => bees.length + departing() < MAX_BEES;
const harvesting = () => harvestT >= 0;
const pct = () => ((100 * honey) / COMB_CAP + 0.0001) | 0;

function play(name: string, ms: number): void {
  if (!settings.sound) return;
  deferSound(APP, name);
  bedAt = Date.now() + ms;
  armBed();
}

function say(l1: string, l2 = "", ticks = 10, color = "#FFFFFFFF"): void {
  msg1 = l1;
  msg2 = l2;
  msgT = Date.now() + ticks * TICK_MS;
  msgCol = color;
  msgW = Math.max(textWidth(l1), l2 ? textWidth(l2) : 0) + 6;
}

function tell(text: string, ticks = 100): void {
  fact = text;
  factT = Date.now() + ticks * TICK_MS;
}

function persist(nextBy?: number[]): boolean {
  const ls: number[][] = [];

  const empty = harvesting() || nextBy !== undefined;
  if (!empty) for (let i = 0; i < layers.length; i++) ls.push([layers[i][0], layers[i][1]]);
  const ok = save(SAVE_KEY, { v: 3, season, sm: Math.round(seasonMs), colony: bees.length, layers: ls, budget: empty ? 0 : budget, eaten: empty ? 0 : hunger, jars: jars + (nextBy ? 1 : 0), by: nextBy ?? byType });
  if (ok) seasonSaveAt = 0;
  return ok;
}

function newBee(): Bee {
  const k = rnd(REST_X.length);
  return { x: REST_X[k], y: REST_Y[k], ly: 0, vx: 0, vy: 0, tx: 0, ty: 0, h: 0, ai: 0, ad: 0, n: 0, state: REST, next: REST, wait: 5 + rnd(25), flower: 0, load: false, dir: 1, reg: -1, arr: false, aim: -1, hold: -1, go: -1 };
}

function walkTo(b: Bee, tx: number, ty: number, next: WalkNext): void {
  const dx = tx - b.x;
  const dy = ty - b.y;
  const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / WALK_SPEED));
  b.hold = -1;
  b.go = -1;
  b.vx = dx / n;
  b.vy = dy / n;
  b.n = n;
  b.tx = tx;
  b.ty = ty;
  b.ly = b.y;
  b.h = 0;
  b.ai = 0;
  b.ad = 0;
  b.state = WALK;
  b.next = next;
}

function flyTo(b: Bee, tx: number, ty: number, peak: number, s = SEASONS[season].speed): void {
  const dx = tx - b.x;
  const dy = ty - b.y;
  const top = b.y < ty ? b.y : ty;
  const h = top > peak ? top - peak : 0;
  const n = Math.max(2, Math.ceil((Math.sqrt(dx * dx + dy * dy) + h * 1.5) / s));
  b.hold = -1;
  b.go = -1;
  b.arr = false;
  b.vx = dx / n;
  b.vy = dy / n;
  b.n = n;
  b.tx = tx;
  b.ty = ty;
  b.ly = b.y;
  b.h = h;
  b.ai = 0;
  b.ad = 32 / n;
  if (dx > 0.5) b.dir = 1;
  else if (dx < -0.5) b.dir = -1;
}

function aimed(i: number, me: Bee | null): boolean {
  for (let k = 0; k < bees.length; k++) {
    const b = bees[k];
    if (b !== me && b.flower === i && (outside(b) || (b.state === WALK && b.next === OUT))) return true;
  }
  return false;
}

const open = (i: number) => flowers[i] !== null && life[i] === 4 && !wilt[i] && nectar[i] > 0;

function findFlower(want: number, me: Bee | null): number {
  if (season === WINTER) return -1;
  if (want >= 0 && want < SLOTS && open(want)) return want;
  let free = 0;
  let all = 0;
  for (let i = 0; i < SLOTS; i++) {
    if (!open(i)) continue;
    all++;
    if (!aimed(i, me)) free++;
  }
  if (!all) return -1;
  const useFree = free > 0;
  let k = rnd(useFree ? free : all);
  for (let i = 0; i < SLOTS; i++) if (open(i) && (!useFree || !aimed(i, me)) && k-- === 0) return i;
  return -1;
}

function flyToFlower(b: Bee, f: number): void {
  const fw = flowers[f] as Flower;
  b.aim = fw.id;
  flyTo(b, fw.x, fw.y - 2, 1 + rnd(5));
}

function sendOut(b: Bee, want: number): void {
  const f = findFlower(want, b);
  if (f < 0) {
    b.state = REST;
    b.wait = 15 + rnd(20);
    return;
  }
  b.flower = f;
  walkTo(b, DOOR_IX, DOOR_IY, OUT);
}

function takeOff(b: Bee): void {
  b.x = DOOR_X;
  b.y = DOOR_Y;
  b.load = false;
  const f = findFlower(b.flower, b);
  if (f < 0) {
    b.x = DOOR_IX;
    restAt(b, 15 + rnd(20));
    return;
  }
  b.flower = f;
  b.state = OUT;
  flyToFlower(b, f);
}

function retarget(b: Bee): void {
  leaveFlower(b);
  const f = findFlower(-1, b);
  if (f < 0) {
    goHome(b);
    return;
  }
  b.flower = f;
  b.state = OUT;
  flyToFlower(b, f);
}

function goHome(b: Bee): void {
  leaveFlower(b);
  b.state = HOME;
  if (season === WINTER) flyTo(b, DOOR_X, DOOR_Y, 6, 0.8);
  else flyTo(b, DOOR_X, DOOR_Y, 1 + rnd(5));
}

function restAt(b: Bee, wait: number): void {
  const k = rnd(REST_X.length);
  b.wait = wait;
  walkTo(b, REST_X[k], REST_Y[k], REST);
}

function leaveFlower(b: Bee): void {
  if (b.state === SIP && b.flower < sitting.length) sitting[b.flower] = 0;
}

function addHoney(add: number): void {
  if (add <= 0 || harvesting() || isFull()) return;
  const before = (honey / CELL_PX) | 0;
  add = Math.min(add, COMB_CAP - honey);
  const last = layers[layers.length - 1];
  const src = season === WINTER ? (last ? last[0] : 0) : season;
  if (last && (last[0] === src || layers.length >= MAX_LAYERS)) last[1] += add;
  else layers.push([src, add]);
  honey += add;
  if (isFull()) {
    honey = COMB_CAP;
    fullAt = Date.now();
    say("COMB FULL", "", 12, c(NEON.amber));
    tell(FACTS.full, 150);
    play("full", 520);
    if (settings.light_cues) painter.led(NEON.amber);
    persist();
  } else if (((honey / CELL_PX) | 0) > before) persist();
}

function arriveHome(b: Bee): void {
  b.x = DOOR_IX;
  b.y = DOOR_IY;
  if (season === WINTER) {
    b.load = false;
    restAt(b, 0);
    return;
  }
  if (b.load && !isFull() && !harvesting()) {
    const k = Math.min(CELLS.length - 1, (honey / CELL_PX) | 0);
    walkTo(b, CELLS[k][0], CELLS[k][1] + 1, STORE);
    return;
  }
  b.load = false;
  restAt(b, 10 + rnd(20));
}

function startStore(b: Bee): void {
  if (!b.load) { restAt(b, 10); return; }
  b.state = STORE;
  b.wait = 6;
  if (SEASONS[season].rate <= 0) return;
  const add = budget;
  budget = 0;
  addHoney(add);
}

function startDance(b: Bee): void {
  b.state = DANCE;
  b.wait = DANCE_TICKS;
  b.hold = -1;
  b.go = -1;
  b.x = DANCE_X;
  b.y = DANCE_Y;
}

function endStore(b: Bee): void {
  if (b.state !== STORE) return;
  const loaded = b.load;
  b.load = false;
  let dancing = false;
  for (let i = 0; i < bees.length; i++) if (bees[i].state === DANCE) dancing = true;
  if (loaded && !dancing && danceCooldown <= 0 && Math.random() < 0.25) {
    startDance(b);
    danceCooldown = 250 + rnd(250);
    tell(FACTS.dance[danceN++ % 2]);
    return;
  }
  if (loaded && Date.now() >= factT && Math.random() < 0.15) tell(FACTS.store[storeN++ % 2], 80);
  restAt(b, 10 + rnd(20));
}

function recruit(dancer: Bee): void {
  if (dancer.state !== DANCE) return;
  if (season === WINTER) { restAt(dancer, 0); return; }
  const to = dancer.flower;
  sendOut(dancer, to);
  for (let i = 0; i < bees.length; i++) if (bees[i].state === REST) sendOut(bees[i], to);
}

function startSwarm(): void {
  if (bees.length !== MAX_BEES || swarmOn || season === WINTER) return;
  for (let k = 0; k < DEPARTING_BEES; k++) {
    let j = bees.length - 1;
    for (let i = 0; i < bees.length; i++) if (!outside(bees[i])) j = i;
    leaveFlower(bees[j]);
    bees.splice(j, 1);
  }
  swarmOn = true;
  follow = -1;
  swarmX = DOOR_X;
  swarmY = DOOR_Y - 1;
  say("WORKERS OUT", "", 12, c(NEON.amber));
  tell(FACTS.swarm, 150);
  play("swarm", 1100);
  if (settings.light_cues) painter.led(NEON.amber);
  persist();
}

function resetMotes(): void {
  const s = SEASONS[moteSeason];
  moteX.length = 0;
  moteY.length = 0;
  moteP.length = 0;
  for (let i = 0; i < s.motes; i++) {
    moteX.push(25 + rnd(44));
    moteY.push(rnd(13));
    moteP.push(rnd(64));
  }
  moverHead = "";
}

const bloomOf = (s: number, p: number): Flower[] => (s === 1 ? SUMMER_PHASES[p] : SEASONS[s].flowers);

function slotChanges(i: number): void {
  nectar[i] = 0;
  for (let k = 0; k < bees.length; k++) {
    const b = bees[k];
    if (b.state === SIP && b.flower === i) {
      b.load = true;
      goHome(b);
    }
  }
}

function changeGarden(from: number, to: number, p: number, ms: number): void {
  if (trAt) finishGarden();
  const next = bloomOf(to, p);
  for (let i = 0; i < SLOTS; i++) {
    trOld[i] = flowers[i];
    trNew[i] = i < next.length ? next[i] : null;
  }
  trFrom = from;
  trTo = to;
  if (ms <= 0) {
    finishGarden();
    return;
  }
  trAt = Date.now();
  trMs = ms;
  trStep = 0;
  const order = [0, 1, 2, 3, 4, 5, 6];
  for (let i = SLOTS - 1; i > 0; i--) {
    const j = rnd(i + 1);
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  for (let k = 0; k < SLOTS; k++) trSlotAt[order[k]] = (k / (SLOTS - 1)) * 0.68;
}

function finishGarden(): void {
  for (let i = 0; i < SLOTS; i++) {
    if (flowers[i] !== trNew[i]) {
      if (flowers[i]) slotChanges(i);
      flowers[i] = trNew[i];
      nectar[i] = NECTAR_MAX;
    } else if (life[i] !== 4 || wilt[i]) nectar[i] = NECTAR_MAX;
    life[i] = 4;
    wilt[i] = 0;
  }
  trAt = 0;
  trStep = TR_STEPS;
  trFrom = trTo;
  if (moteSeason !== trTo) {
    moteSeason = trTo;
    resetMotes();
  }
}

function stepGarden(): void {
  if (!trAt) return;
  const u = (Date.now() - trAt) / trMs;
  if (u >= 1 || u < 0) {
    finishGarden();
    return;
  }
  trStep = (u * TR_STEPS) | 0;
  if (moteSeason !== trTo && u >= 0.5) {
    moteSeason = trTo;
    resetMotes();
  }
  const W = 0.14;
  const P = 0.04;
  const G = 0.14;
  for (let i = 0; i < SLOTS; i++) {
    const old = trOld[i];
    const nu = trNew[i];
    if (old === nu) continue;
    let v = u - trSlotAt[i];
    if (v < 0) continue;
    if (old) {
      if (v < W) {
        if (!wilt[i]) {
          slotChanges(i);
          wilt[i] = 1;
        }
        flowers[i] = old;
        life[i] = 3 - (((v / W) * 3) | 0);
        continue;
      }
      v -= W;
    }
    wilt[i] = 0;
    if (v < P || !nu) {
      flowers[i] = v < P ? null : nu;
      life[i] = 0;
      continue;
    }
    v -= P;
    flowers[i] = nu;
    if (v < G) {
      life[i] = 1 + (((v / G) * 3) | 0);
      nectar[i] = 0;
    } else if (life[i] !== 4) {
      life[i] = 4;
      nectar[i] = NECTAR_MAX;
    }
  }
}

function setSeason(next: number, quiet: boolean, ms = 0): void {
  const was = season;
  if (was === WINTER && next !== WINTER) eatHoney();
  season = next;
  seasonMs = 0;
  phase = 0;
  winterAt = 0;
  winterDanceAt = 0;
  const s = SEASONS[season];
  if (season === WINTER) {
    swarmOn = false;
    for (let i = 0; i < SLOTS; i++) sitting[i] = 0;
  }
  changeGarden(was, next, 0, ms);
  tell(next === 1 ? PHASE_FACTS[0] : s.fact, 0);
  for (let i = 0; i < bees.length; i++) {
    const b = bees[i];
    if (season === WINTER) {
      if (outside(b)) {
        b.load = false;
        goHome(b);
      } else b.state = REST;
      continue;
    }
    if (b.state === HOME) continue;
    else if (was === WINTER) {

      const k = rnd(REST_X.length);
      b.x = REST_X[k];
      b.y = REST_Y[k];
      b.state = REST;
      b.wait = 2 + i * 4;
    } else if (b.state === REST) b.wait = 2 + i * 4;
  }
  if (!quiet) say(s.name, next === 1 ? PHASE_NAMES[0] : "", 10);
}

function turnYear(): void {
  if (trAt) return;
  if (yearMs > 0 && seasonMs >= yearMs) {
    setSeason((season + 1) % SEASONS.length, false, TR_SEASON_MS);
    persist();
    return;
  }
  if (season !== 1) return;
  const p = yearMs > 0 ? Math.min(2, ((seasonMs * 3) / yearMs) | 0) : ((seasonMs / PHASE_STAY_MS) | 0) % 3;
  if (p === phase) return;
  phase = p;
  changeGarden(1, 1, p, TR_PHASE_MS);
  tell(PHASE_FACTS[p], 150);
}

function removeHoney(take: number): void {
  honey -= take;
  while (take > 0 && layers.length) {
    const top = layers[layers.length - 1];
    const d = Math.min(take, top[1]);
    top[1] -= d;
    take -= d;
    if (top[1] <= 0) layers.pop();
  }
  if (honey <= 0.0001) {
    honey = 0;
    layers = [];
  }
}

function eatHoney(): void {
  const take = Math.min(hunger, honey);
  hunger = 0;
  if (take <= 0 || harvesting()) return;
  const cell = ((honey - 0.001) / CELL_PX) | 0;
  removeHoney(take);
  if ((((honey - 0.001) / CELL_PX) | 0) !== cell || honey <= 0) persist();
}

function startEat(b: Bee): void {
  b.state = EAT;
  b.wait = 10;
  eatHoney();
  if (Date.now() >= factT) tell(honey > 0 ? FACTS.eat : FACTS.hungry, 80);
}

function winterActivity(): void {
  if (season !== WINTER || trAt || harvesting()) return;
  const now = Date.now();
  if (!winterAt) winterAt = now + 12000 + rnd(8000);
  if (!winterDanceAt) winterDanceAt = now + 90000 + rnd(30000);
  if (now < winterAt) return;
  winterAt = now + 16000 + rnd(10000);
  for (let i = 0; i < bees.length; i++) {
    if (bees[i].state !== REST) return;
  }
  if (!bees.length) return;
  const b = bees[rnd(bees.length)];
  if (now >= winterDanceAt) {
    winterDanceAt = now + 120000 + rnd(60000);
    walkTo(b, DANCE_X, DANCE_Y, DANCE);
  } else if (honey >= 0.5 && rnd(2) === 0) {
    const k = Math.min(CELLS.length - 1, ((honey - 0.001) / CELL_PX) | 0);
    walkTo(b, CELLS[k][0], CELLS[k][1] + 1, EAT);
  } else {
    b.state = BUZZ;
    b.wait = BUZZ_TICKS;
    b.hold = -1;
    b.go = -1;
  }
}

function due(b: Bee): boolean {
  if (b.go > 0) return Date.now() + TICK_MS / 2 >= b.go;
  if (b.hold < 0) b.hold = settings.sound ? HOLD_TICKS : 0;
  if (b.hold > 0) b.hold -= 1;
  return b.hold === 0;
}

const waiting = (b: Bee) => b.hold > 0 && b.go < 0;

function stepBees(): void {
  const winter = season === WINTER;
  for (let i = 0; i < bees.length; i++) {
    const b = bees[i];
    const st = b.state;
    if (st === REST) {
      if (!winter && --b.wait <= 0) sendOut(b, -1);
      continue;
    }
    if (st === DANCE) {
      if (b.wait === DANCE_TICKS && !due(b)) continue;
      if (--b.wait <= 0) recruit(b);
      continue;
    }
    if (st === BUZZ) {
      if (b.wait === BUZZ_TICKS && !due(b)) continue;
      if (--b.wait <= 0) b.state = REST;
      continue;
    }
    if (st === STORE) {
      if (--b.wait <= 0) endStore(b);
      continue;
    }
    if (st === EAT) {
      if (--b.wait <= 0) restAt(b, 0);
      continue;
    }
    if (st === HOVER) {
      if (b.wait > 0 && --b.wait > 0) continue;
      if (!due(b)) continue;
      const f = b.flower;
      const fw = flowers[f];
      if (fw && fw.id === b.aim && open(f) && !sitting[f]) {
        b.state = SIP;
        b.hold = -1;
        b.go = -1;
        b.x = fw.x;
        b.y = fw.y;
        sitting[f] = 1;
        nectar[f] -= 1;
        b.wait = 15 + rnd(12);
      } else retarget(b);
      continue;
    }
    if (st === SIP) {
      if (b.wait > 0 && --b.wait > 0) continue;
      if (!due(b)) continue;
      b.load = true;
      goHome(b);
      continue;
    }

    if (b.n > 0) {
      b.x += b.vx;
      b.ly += b.vy;
      b.ai += b.ad;
      b.y = b.ly - b.h * ARC[b.ai < 32 ? b.ai | 0 : 32];
      if (--b.n > 0) continue;
      b.x = b.tx;
      b.y = b.ty;
    }
    if (st === OUT) {
      b.state = HOVER;
      b.wait = HOVER_TICKS;
      b.hold = -1;
      b.go = -1;
    } else if (st === HOME) {
      if (!due(b)) continue;
      arriveHome(b);
    } else if (b.next === OUT) {
      if (winter) b.state = REST;
      else if (due(b)) takeOff(b);
    } else if (b.next === STORE) startStore(b);
    else if (b.next === EAT) {
      if (winter) startEat(b);
      else b.state = REST;
    } else if (b.next === DANCE) startDance(b);
    else b.state = REST;
  }
}

function produce(): void {
  const now = Date.now();
  const correction = now - productionAt;
  if (correction < 0) {
    bedAt += correction;
    armBed();
    for (const b of bees) if (b.go > 0) b.go += correction;
    if (msgT) msgT += correction;
    if (factT) factT += correction;
    if (fullAt) fullAt += correction;
    if (harvestRetryAt) harvestRetryAt += correction;
    if (seasonSaveAt) seasonSaveAt += correction;
    if (trAt) trAt += correction;
    if (winterAt) winterAt += correction;
    if (winterDanceAt) winterDanceAt += correction;
  }
  const elapsed = Math.max(0, correction);
  productionAt = now;
  seasonMs += elapsed;
  if (harvesting() || !elapsed) return;
  const rate = SEASONS[season].rate;
  const change = (COMB_CAP * elapsed * rate * bees.length) / (paceMin * 60000 * 3);
  if (change > 0) {
    if (!isFull()) budget = Math.min(COMB_CAP - honey, budget + change);
  } else {
    hunger = Math.min(honey, hunger - change);
    if (season !== WINTER) eatHoney();
  }
}

function step(): void {
  produce();
  tick += 1;
  if (!isFull()) { harvestRetryAt = 0; harvestManual = false; }
  else if (harvestManual || settings.auto_harvest && season !== WINTER) harvest();
  const s = SEASONS[season];
  if (danceCooldown > 0) danceCooldown -= 1;
  if (s.refill > 0 && tick % s.refill === 0) {

    let k = -1;
    for (let i = 0; i < SLOTS; i++) if (flowers[i] && life[i] === 4 && !wilt[i] && !sitting[i] && nectar[i] < NECTAR_MAX && (k < 0 || nectar[i] < nectar[k])) k = i;
    if (k >= 0) nectar[k] += 1;
  }
  turnYear();
  stepGarden();
  winterActivity();
  stepBees();
  if (swarmOn) {
    swarmX += 1;
    swarmY -= 0.12;
    if (swarmX > 80) swarmOn = false;
  }
  if (harvestT >= 0) {
    harvestT += 1;
    if (harvestT >= 12 && (harvestT & 1) === 0 && honey > 0) {

      removeHoney(honey - (((honey - 0.001) / CELL_PX) | 0) * CELL_PX);
      if (honey <= 0) persist();
    }
    if (harvestT > 40) harvestT = -1;
  }
  const now = Date.now();
  if (msgT > 0 && now >= msgT) { msgT = 0; msg1 = ""; }

  if (factT > 0 && now >= factT) { factT = 0; fact = season === 1 ? PHASE_FACTS[phase] : SEASONS[season].fact; }
  if (seasonSaveAt && now >= seasonSaveAt) {
    seasonSaveAt = 0;
    persist();
  }
  stepMotes();
  bed();
}

function stepMotes(): void {
  const s = SEASONS[moteSeason];
  const ms = moteSeason;
  for (let i = 0; i < moteX.length; i++) {
    if (ms === 0) {
      moteY[i] += 0.07;
      moteX[i] -= 0.06;
    } else if (ms === 1 || ms === 2) {
      moteY[i] -= 0.03;
      moteX[i] += 0.08;
    } else if (ms === 3) {
      moteY[i] += 0.09;
    } else moteY[i] += 0.06 + (i & 1) * 0.03;
    if (moteY[i] > 13.4 || moteY[i] < -1 || moteX[i] < 24 || moteX[i] > 70) {
      moteY[i] = ms === 1 || ms === 2 ? 4 + rnd(8) : -1;
      moteX[i] = s.motes > 0 ? 25 + rnd(44) : 0;
    }
  }
}

function predY(b: Bee, ticks: number): number {
  const m = Math.min(ticks, b.n);
  const ai = b.ai + b.ad * m;
  return b.ly + b.vy * m - b.h * ARC[ai < 32 ? ai | 0 : 32];
}
const regOf = (y: number) => (y <= 4 ? 2 : y <= 8 ? 1 : 0);

function kindOf(b: Bee): number {
  const st = b.state;
  if (st === OUT || st === HOME) {
    if (st === HOME && b.n === 0) return waiting(b) ? K_ENTER : K_FLY;
    if (st === OUT && b.arr) return K_HOVER;
    if (st === OUT && b.n * TICK_MS <= 2600) return K_ARRIVE;
    const target = regOf(predY(b, 6));
    const reg = b.reg < 0 ? target : b.reg;
    if (target > reg) return K_UP;
    if (target < reg) return K_DOWN;
    return st === HOME ? K_HOME : K_FLY;
  }
  if (st === HOVER) return b.go < 0 ? K_LAND : K_HOVER;
  if (st === SIP) return waiting(b) ? K_RISE : K_SIP;
  if (st === DANCE && b.wait === DANCE_TICKS && b.go < 0) return K_DANCE;
  if (st === BUZZ && b.wait === BUZZ_TICKS && b.go < 0) return K_BUZZ;
  if (st === EAT) return K_EAT;
  if (st === WALK && b.next === OUT && b.n === 0 && waiting(b)) return K_RISE;
  return season === WINTER ? K_CLUSTER : K_COMB;
}

function steady(k: number, b: Bee): number {
  if (k === K_DANCE) return season === WINTER ? K_CLUSTER : K_COMB;
  if (k === K_BUZZ) return K_CLUSTER;
  if (k === K_RISE) return b.state === SIP ? K_SIP : season === WINTER ? K_CLUSTER : K_COMB;
  if (k === K_LAND) return K_HOVER;
  if (k === K_ENTER) return K_FLY;
  return k;
}

const onTrip = (b: Bee) => outside(b) || (b.state === WALK && b.next === OUT && b.n === 0);

function unitsFor(kind: number, b: Bee | null): string[] {
  if (kind === K_DANCE && season === WINTER) return WINTER_DANCE;
  let autumn = season === 3 ? 1 : 0;
  if (trAt && trFrom !== trTo && (trFrom === 3 || trTo === 3)) {
    const u = trStep / TR_STEPS;
    autumn = trTo === 3 ? u : 1 - u;
  }
  const mood = Math.random() < autumn ? 1 : 0;
  const reg = !b ? 2 : b.reg >= 0 ? b.reg : regOf(predY(b, 6));
  if (kind === K_FLY) return FLY[reg];
  if (kind === K_HOME) return HOMEWARD[reg];
  if (kind === K_ARRIVE) return ARRIVE[reg];
  if (kind === K_UP) return reg < 2 ? UP[reg] : FLY[2];
  if (kind === K_DOWN) return reg > 0 ? DOWN[reg] : FLY[0];
  if (kind === K_RISE && mood === 0 && b && b.state === SIP) return ["rise2"];
  return UNITS[mood][kind];
}

function armBed(): void {
  if (bedTimer) clearTimeout(bedTimer);
  bedTimer = 0;
  if (!settings.sound || !bedReady) return;
  bedTimer = setTimeout(() => {
    bedTimer = 0;
    bed();
  }, Math.max(0, bedAt - Date.now()));
}

function bed(): void {
  if (!settings.sound || !bedReady || !bees.length) return;
  const now = Date.now();
  if (now < bedAt) return;
  const n = bees.length;
  const air = bees.reduce((count, b) => count + (flying(b) ? 1 : 0), 0);
  if (follow >= n) follow = -1;
  const keepFollow = follow >= 0 && onTrip(bees[follow]) && (!air || flying(bees[follow]));
  let lead = -1;
  let kind = K_COMB;

  let least = HOLD_TICKS + 1;
  for (let i = 0; i < n; i++) {
    const k = kindOf(bees[i]);
    const left = bees[i].hold < 0 ? HOLD_TICKS : bees[i].hold;
    if (!K_ONCE[k] || (moments >= 3 && left > HOLD_TICKS / 2)) continue;
    if (left < least || (left === least && i === follow)) {
      least = left;
      lead = i;
      kind = k;
    }
  }
  if (lead < 0 && keepFollow) {
    lead = follow;
    kind = steady(kindOf(bees[lead]), bees[lead]);
  }
  if (lead < 0) {
    for (let i = 0; i < n; i++) {
      if (air && !flying(bees[i])) continue;
      const k = steady(kindOf(bees[i]), bees[i]);
      if (lead < 0 || K_RANK[k] > K_RANK[kind] || (K_RANK[k] === K_RANK[kind] && Math.random() < 0.5)) {
        lead = i;
        kind = k;
      }
    }
  }
  if (!keepFollow && (!air || flying(bees[lead]))) follow = onTrip(bees[lead]) ? lead : -1;
  let b: Bee | null = bees[lead];
  if (!air && swarmOn && !K_ONCE[kind]) {
    kind = K_FLY;
    b = null;
  }
  const list = unitsFor(kind, b);
  let pick = "";
  let m = 0;
  for (let i = 0; i < list.length; i++) if (list[i] !== lastUnit && rnd(++m) === 0) pick = list[i];

  if (!pick && (K_ONCE[kind] || BED_GROUPS.indexOf(list[0]) >= 0)) pick = list[0];
  if (!pick) {

    const alt = season === WINTER ? CLUS : END_REG[lastUnit] !== undefined ? FLY[END_REG[lastUnit]] : COMB;
    pick = alt[0] === lastUnit ? alt[alt.length - 1] : alt[0];
  }
  let clip = pick;
  if (BED_GROUPS.indexOf(pick) >= 0) {
    const companions = air + departing() - (!b || flying(b) ? 1 : 0);
    clip += WING_LAYERS[companions];
    if (bees.some((other) => other !== b && other.state === SIP)) clip += "_flower";
  }
  sound(APP, clip, { priority: 0 });
  const ms = BED_MS[pick];
  bedAt = now + ms - BED_LEAD_MS;
  lastUnit = pick;
  const at = BED_EVENT_MS[pick];
  moments = at !== undefined ? moments + 1 : 0;
  if (b) {
    b.reg = END_REG[pick] ?? -1;
    if (kind === K_ARRIVE) b.arr = true;
    if (at !== undefined) {

      b.go = now + at + SOUND_LAG_MS;
      if (b.state === HOVER) b.wait = 0;
    }
  }
  armBed();
}

function harvest(manual = false): void {
  const now = Date.now();
  if (harvesting() || !isFull() || now - fullAt < GUARD_MS) return;
  if (manual) harvestManual = true;
  if (now < harvestRetryAt) return;
  let best = layers[0];
  for (let i = 0; i < layers.length; i++) if (layers[i][1] > best[1]) best = layers[i];
  const src = best ? best[0] : 0;
  const nextBy = byType.slice();
  nextBy[src]++;
  if (!persist(nextBy)) {
    harvestRetryAt = now + HARVEST_RETRY_MS;
    say("SAVE FAILED", "RETRYING", Math.ceil(HARVEST_RETRY_MS / TICK_MS), c(NEON.amber));
    return;
  }
  harvestRetryAt = 0;
  harvestManual = false;
  jars++;
  byType[src]++;
  harvestT = 0;
  const s = SEASONS[src];
  say(`HARVEST ${jars}`, s.source, 10, c(s.honey));
  tell(FACTS.smoke, 120);
  play("plop", 170);
  if (settings.light_cues) painter.led(s.honey);
}

const CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function pix(w: number, h: number) {
  const px: string[] = [];
  for (let i = 0; i < w * h; i++) px.push(".");
  const pal: Record<string, string> = {};
  let n = 0;
  let table = ". c none";
  return {
    put(x: number, y: number, rgb: string): void {
      if (x < 0 || y < 0 || x >= w || y >= h || !rgb) return;
      let ch = pal[rgb];
      if (!ch) {
        ch = CHARS.charAt(n++);
        pal[rgb] = ch;
        table += `\n${ch} c ${rgb}`;
      }
      px[y * w + x] = ch;
    },
    data(): string {
      const rows: string[] = [];
      for (let y = 0; y < h; y++) rows.push(px.slice(y * w, y * w + w).join(""));
      return `! XPM2\n${w} ${h} ${n + 1} 1\n${table}\n${rows.join("\n")}`;
    },
  };
}

const memoKey: Record<string, number> = {};
const memoData: Record<string, string> = {};

function cached(id: string, key: number, build: () => string): string {
  if (memoKey[id] !== key || memoData[id] === undefined) {
    memoData[id] = build();
    memoKey[id] = key;
  }
  return memoData[id];
}

function mixc(a: string, b: string, t: number): string {
  let out = "#";
  for (let i = 1; i < 7; i += 2) {
    const x = parseInt(a.substring(i, i + 2), 16);
    const y = parseInt(b.substring(i, i + 2), 16);
    const v = Math.round(x + (y - x) * t);
    out += (v < 16 ? "0" : "") + v.toString(16).toUpperCase();
  }
  return out;
}

const lookK = () => (trAt ? trStep / TR_STEPS : 1);
const lookKey = () => (trFrom * 8 + trTo) * 32 + (trAt ? trStep : TR_STEPS);

function between(a: string, b: string): string {
  const k = lookK();
  return k >= 1 || a === b ? b : mixc(a, b, k);
}
const lerp = (a: number, b: number) => a + (b - a) * lookK();

const snowy = () => (trAt && trFrom !== trTo ? (trStep >= TR_STEPS / 2 ? trTo : trFrom) : season) === WINTER;
let skyKey = -1;
let skyCols = SEASONS[0].sky;
function skyNow(): string[] {
  const k = lookKey();
  if (k !== skyKey) {
    const a = SEASONS[trFrom].sky;
    const b = SEASONS[trTo].sky;
    skyCols = [`${between(a[0].substring(0, 7), b[0].substring(0, 7))}FF`, `${between(a[1].substring(0, 7), b[1].substring(0, 7))}FF`];
    skyKey = k;
  }
  return skyCols;
}

function groundBitmap(): string {
  const a = SEASONS[trFrom].grass;
  const b = SEASONS[trTo].grass;
  const g = [between(a[0], b[0]), between(a[1], b[1]), between(a[2], b[2])];
  const p = pix(72, 2);
  for (let x = 0; x < 72; x++) {
    p.put(x, 0, x % 5 === 1 || x % 7 === 3 ? g[0] : g[1]);
    p.put(x, 1, x % 6 === 4 ? g[1] : g[2]);
  }
  return p.data();
}

let sunX = 0;
let sunY = 0;
function sunBitmap(): string {
  const a = SEASONS[trFrom];
  const b = SEASONS[trTo];
  const sx = Math.round(lerp(a.sun[0], b.sun[0]));
  const sy = Math.round(lerp(a.sun[1], b.sun[1]));
  const r = Math.round(lerp(a.sun[2], b.sun[2]));
  const halo = lerp(a.halo, b.halo);
  const col = [between(a.sunCol[0], b.sunCol[0]), between(a.sunCol[1], b.sunCol[1]), between(a.sunCol[2], b.sunCol[2])];
  const sky = skyNow();
  const R = r + 1;
  sunX = Math.max(0, sx - R);
  sunY = Math.max(0, sy - R);
  const cx = sx - sunX;
  const cy = sy - sunY;
  const top = sky[0].substring(0, 7);
  const bottom = sky[1].substring(0, 7);
  const p = pix(Math.min(71, sx + R) - sunX + 1, Math.min(13, sy + R) - sunY + 1);
  for (let y = cy - R; y <= cy + R; y++) {
    if (y + sunY < 0 || y + sunY > 13) continue;
    const glow = mixc(mixc(top, bottom, (y + sunY) / 13), col[2], halo);
    for (let x = cx - R; x <= cx + R; x++) {
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d <= (r - 1) * (r - 1) + r - 1) p.put(x, y, col[1]);
      else if (d <= r * r + r) p.put(x, y, col[2]);
      else if (d <= R * R + R && halo > 0) p.put(x, y, glow);
    }
  }
  if (r >= 3) {
    p.put(cx + 1, cy - 1, col[0]);
    p.put(cx + 2, cy - 1, col[0]);
    p.put(cx + 1, cy - 2, col[0]);
  } else p.put(cx, cy, col[0]);
  return p.data();
}

function hiveBitmap(): string {
  const p = pix(HIVE_W, HIVE_H);
  const winter = snowy();
  const full = isFull() && !harvesting();
  const shown = (honey + 0.0001) | 0;
  const UNIT_COL: string[] = [];
  const UNIT_WAX: string[] = [];
  const HONEY_AT: string[] = [];
  const WAX_AT: string[] = [];
  for (let i = 0; i < HIVE_W * HIVE_H; i++) {
    HONEY_AT.push("");
    WAX_AT.push("");
  }

  let u = 0;
  let acc = 0;
  for (let i = 0; i < layers.length && u < shown; i++) {
    const ls = SEASONS[layers[i][0]];
    acc += layers[i][1];
    const end = Math.min(shown, Math.round(acc));
    for (; u < end; u++) {
      UNIT_COL[u] = ls.honey;
      UNIT_WAX[u] = ls.wax;
    }
  }
  const last = SEASONS[layers.length ? layers[layers.length - 1][0] : season];
  for (; u < shown; u++) {
    UNIT_COL[u] = last.honey;
    UNIT_WAX[u] = last.wax;
  }
  for (let k = 0; k < shown; k++) {
    const cell = CELLS[(k / CELL_PX) | 0];
    const j = k % CELL_PX;
    const x = cell[0] + CELL_DX[j];
    const y = cell[1] + CELL_DY[j];
    let col = UNIT_COL[k];
    if (full && j === CELL_PX - 1) col = WAX_CAP;
    else if (!full && k === shown - 1) col = mixc(col, "#FFFFFF", 0.5);
    HONEY_AT[y * HIVE_W + x] = col;
    WAX_AT[y * HIVE_W + x] = UNIT_WAX[k];
  }
  for (let y = 0; y < HIVE_H; y++) {
    const row = HIVE[y];
    for (let x = 0; x < HIVE_W; x++) {
      const ch = row.charAt(x);
      if (ch === ".") continue;
      let col = HONEY_AT[y * HIVE_W + x] || HIVE_COL[ch];
      if (ch === "w") {
        const i = y * HIVE_W + x;

        const n = x > 0 && WAX_AT[i - 1] ? i - 1 : x < HIVE_W - 1 && WAX_AT[i + 1] ? i + 1 : y > 0 && WAX_AT[i - HIVE_W] ? i - HIVE_W : y < HIVE_H - 1 && WAX_AT[i + HIVE_W] ? i + HIVE_W : -1;
        if (n >= 0) col = WAX_AT[n];
      }
      if (winter && y <= 2 && (ch === "L" || ch === "M" || ch === "D" || ch === "S")) col = x >= 10 ? SNOW[0] : SNOW[1];
      p.put(x, y, col);
    }
  }
  return p.data();
}

const boxW = (f: Flower) => Math.max(5, HEADS[f.head].rows[0].length);

const seasonOf = (i: number) => (trAt && trOld[i] === flowers[i] && trNew[i] !== flowers[i] ? trFrom : season);
const DRY = "#6A4A28";

function flowerBitmap(i: number): string {
  const s = SEASONS[seasonOf(i)];
  const f = flowers[i] as Flower;
  const h = HEADS[f.head];
  const top = f.y - h.cy;
  const w = boxW(f);
  const m = w >> 1;
  const H = 14 - top;
  const p = pix(w, H);
  const L = life[i];
  const dry = wilt[i] ? (4 - L) / 4 : 0;
  const k = L === 4 && !wilt[i] ? NECTAR_K[nectar[i]] : 0.8;
  const petal = dry ? mixc(f.petal, DRY, dry) : f.petal;
  const stem = dry ? mixc(s.stem, DRY, dry) : s.stem;
  const leaf = dry ? mixc(s.leaf, DRY, dry) : s.leaf;
  const cols: Record<string, string> = { P: shade(petal, k), p: shade(petal, k * 0.72), c: f.centre, k: f.centre, l: leaf, g: stem, w: petal };
  const stemTop = h.rows.length;
  const grow = !wilt[i] && L < 4 ? L : 4;
  const from = grow < 3 ? H - Math.max(1, (((H - stemTop) * grow) / 3) | 0) : stemTop;
  for (let y = from; y < H; y++) p.put(m, y, stem);
  if (grow >= 2 && 13 - top - stemTop >= 3) {

    const side = (f.x >> 1) % 2 ? 1 : -1;
    const ly = (stemTop + 13 - top + 1) >> 1;
    p.put(m + side, ly, leaf);
    p.put(m + 2 * side, ly - 1, leaf);
  }
  if (grow < 3) return p.data();
  const x0 = m - h.cx;
  if (grow === 3) {

    p.put(x0 + h.cx, h.cy, cols.p);
    p.put(x0 + h.cx, h.cy - 1, cols.P);
    p.put(x0 + h.cx - 1, h.cy, leaf);
    p.put(x0 + h.cx + 1, h.cy, leaf);
    for (let y = h.cy + 1; y < stemTop; y++) p.put(m, y, stem);
    return p.data();
  }
  const drop = wilt[i] ? (L === 3 ? 0 : L === 2 ? 1 : h.cy) : 0;
  for (let r = drop; r < h.rows.length; r++) {
    const row = h.rows[r];
    for (let x = 0; x < row.length; x++) {
      const ch = row.charAt(x);
      if (ch === "." || (wilt[i] && L === 1 && ch !== "c" && ch !== "k" && ch !== "g")) continue;
      p.put(x0 + x, r, cols[ch]);
    }
  }
  return p.data();
}

const MR: string[][] = [];
const MS: string[] = [];
const DIRTY: number[] = [];
for (let y = 0; y < MOVE_H; y++) {
  const r: string[] = [];
  for (let x = 0; x < 72; x++) r.push(".");
  MR.push(r);
  MS.push(r.join(""));
  DIRTY.push(0);
}
const UNDO_CAP = 240;
const UX: number[] = [];
const UY: number[] = [];
for (let i = 0; i < UNDO_CAP; i++) {
  UX.push(0);
  UY.push(0);
}
let un = 0;
let moverHead = "";
let moverData = "";
let moverX = 0;
let moverY = 0;
let left = 72;
let right = -1;
let top = MOVE_H;
let bottom = -1;

function put(x: number, y: number, ch: string): void {
  if (x < 0 || x > 71 || y < 0 || y >= MOVE_H) return;
  const r = MR[y];
  if (r[x] === ".") {
    if (un >= UNDO_CAP) return;
    UX[un] = x;
    UY[un] = y;
    un++;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  r[x] = ch;
  DIRTY[y] = 1;
}

function drawBee(x: number, y: number, dir: number, loaded: boolean): void {
  put(x - dir, y, "Y");
  put(x, y, "K");
  put(x + dir, y, "Y");
  put(x + 2 * dir, y, "K");
  put(x, y - 1, "W");
  if (loaded) put(x + dir, y + 1, "o");
}

function drawInside(x: number, y: number): void {
  put(x, y, "Y");
  put(x + 1, y, "b");
  put(x + 2, y, "Y");
}

function drawOnFlower(x: number, y: number, dir: number): void {
  put(x, y, "K");
  put(x - dir, y, "K");
  put(x - dir, y - 1, "K");
  put(x - 2 * dir, y - 1, "Y");
  put(x - 3 * dir, y - 1, "Y");
  put(x - 2 * dir, y - 2, "W");
}

function moversBitmap(): string {

  for (let i = 0; i < un; i++) {
    MR[UY[i]][UX[i]] = ".";
    DIRTY[UY[i]] = 1;
  }
  un = 0;
  left = 72;
  right = -1;
  top = MOVE_H;
  bottom = -1;
  const t = tick;
  const winter = season === WINTER;

  const sway = moteSeason === 3 ? 2 : 1;
  for (let i = 0; i < moteX.length; i++) put(ri(moteX[i]) + SWAY[(t + moteP[i]) & 63] * sway, ri(moteY[i]), i & 1 ? "m" : "a");

  if (harvestT >= 10) {
    for (let k = 0; k < 3; k++) {
      const age = harvestT - 10 - k * 5;
      if (age < 0 || age > 14) continue;
      const x = 21 + ((age * 0.3) | 0) + WOB[(age * 2 + k * 9) & 31];
      const y = 12 - ((age * 0.8) | 0);
      put(x + 1, y, age > 10 ? "S" : "s");
      put(x, y + 1, "S");
      put(x + 1, y + 1, age > 10 ? "S" : "s");
      put(x + 2, y + 1, "S");
    }
  }

  const B = bees;
  let home = 0;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    const st = b.state;
    if (st === HOME && b.n === 0) drawBee(ri(b.x), ri(b.y) - ((t >> 1) & 1), b.dir, b.load);
    else if (st === OUT || st === HOME) drawBee(ri(b.x), ri(b.y), b.dir, b.load);
    else if (st === SIP) drawOnFlower(ri(b.x), ri(b.y), b.dir);
    else if (st === HOVER) drawBee(ri(b.x), ri(b.y) + (b.go > 0 && b.go - Date.now() <= TICK_MS ? 1 : (t >> 1) & 1), b.dir, false);
    else if (winter && (st === REST || st === BUZZ)) {
      home++;
      if (st === BUZZ && b.wait < BUZZ_TICKS) put(10 + (t & 1), 11, "W");
    }
    else if (st === DANCE) {
      const j = ((DANCE_TICKS - b.wait) * DANCE_N / DANCE_TICKS) | 0;
      drawInside(DANCE_X + DANCE_DX[j], DANCE_Y + DANCE_DY[j]);
    } else drawInside(ri(b.x), ri(b.y));
  }

  if (home) {
    const ball = BALLS[home <= 2 ? 0 : home <= 4 ? 1 : 2][((t / 6) | 0) & 1];
    const h = ball.length;
    const w = ball[0].length;
    const x0 = 10 - (w >> 1);
    for (let r = 0; r < h; r++) {
      const row = ball[r];
      for (let x = 0; x < w; x++) {
        const ch = row.charAt(x);
        if (ch !== ".") put(x0 + x, 14 - h + r, ch);
      }
    }
  }

  if (swarmOn) {
    const sx = ri(swarmX);
    const sy = ri(swarmY);
    for (let k = 0; k < DEPARTING_BEES; k++) {
      drawBee(sx - k * 4, sy - k * 2 + WOB[(t + k * 7) & 31], 1, false);
    }
  }
  let changed = false;
  for (let y = 0; y < MOVE_H; y++) {
    if (!DIRTY[y]) continue;
    DIRTY[y] = 0;
    const s = MR[y].join("");
    if (s !== MS[y]) {
      MS[y] = s;
      changed = true;
    }
  }
  if (!moverHead) {
    const m = SEASONS[moteSeason].mote;
    moverHead = `. c none\nY c ${BEE_Y}\nK c ${BEE_K}\nW c ${WING}\no c ${POLLEN}\nb c ${BEE_B}\ns c #E4E6EA\nS c #A4A8B0\na c ${m[0]}\nm c ${m[1]}`;
    changed = true;
  }
  if (changed || !moverData) {

    moverX = un ? left : 0;
    moverY = un ? top : 0;
    const width = un ? right - left + 1 : 1;
    const height = un ? bottom - top + 1 : 1;
    let rows = "";
    for (let row = 0; row < height; row++) {
      rows += "\n" + (un ? MS[moverY + row].slice(moverX, moverX + width) : ".");
    }
    moverData = `! XPM2\n${width} ${height} 10 1\n${moverHead}${rows}`;
  }
  return moverData;
}

const FIDS = ["f0", "f1", "f2", "f3", "f4", "f5", "f6"];
const fKey = [-1, -1, -1, -1, -1, -1, -1];
const fData = ["", "", "", "", "", "", ""];
let plateUsed = false;

function front(): Element[] {
  const full = isFull() && !harvesting();
  const hiveKey = ((honey + 0.0001) | 0) + 100 * layers.length + 1000 * (full ? 1 : 0) + 2000 * (snowy() ? 1 : 0) + 4000 * season;
  const look = lookKey();
  const sun = cached("sun", look, sunBitmap);
  const els: Element[] = [
    { id: "sky", type: "rectangle", x: 0, y: 0, width: 72, height: 14, radius: 0, fill: "gradient_v", fill_colors: skyNow(), border_width: 0, z_index: 0 } as Element,
    bitmap("sun", sunX, sunY, sun, 1),
    bitmap("ground", 0, 14, cached("ground", look, groundBitmap), 1),
    bitmap("hive", 0, 0, cached("hive", hiveKey, hiveBitmap), 2),
  ];
  for (let i = 0; i < SLOTS; i++) {
    const f = flowers[i];
    if (!f || life[i] === 0) continue;
    const key = ((((f.id * 5 + life[i]) * 2 + wilt[i]) * 4 + nectar[i]) * 8 + seasonOf(i)) * 2 + (trAt ? 1 : 0);
    if (fKey[i] !== key) {
      fData[i] = flowerBitmap(i);
      fKey[i] = key;
    }
    els.push(bitmap(FIDS[i], f.x - (boxW(f) >> 1), f.y - HEADS[f.head].cy, fData[i], 2));
  }
  const movers = moversBitmap();
  els.push(bitmap("movers", moverX, moverY, movers, 4));

  const on = msg1 !== "";
  if (!on && !plateUsed) return els;
  plateUsed = true;
  const two = on && msg2 !== "";
  const w = on ? msgW : 6;
  els.push(rect("plate", 36 - (w >> 1), 0, w, 16, on ? "#000000B8" : "#00000000", 8));
  els.push(txt("msg", 36, two ? 0 : 3, on ? msg1 : ".", "small", !on ? "#00000000" : two ? "#FFFFFFFF" : msgCol, "top_mid", 9));
  els.push(txt("msg2", 36, 7, two ? msg2 : ".", "small", two ? msgCol : "#00000000", "top_mid", 9));
  return els;
}

let panel: Element[] = [];
let panelSig = -1;
let panelFact = "";
let panelControl = "";

function backPanel(): Element[] {
  const s = SEASONS[season];
  const full = isFull() && !harvesting();
  const winter = season === WINTER;
  let out = 0;
  let act = 0;
  for (let i = 0; i < bees.length; i++) {
    const b = bees[i];
    if (outside(b)) out = 1;
    if (b.state === EAT || (b.state === WALK && b.next === EAT)) act = 1;
    else if (winter && b.state === HOME) act = 2;
    else if (b.state === DANCE) act = 3;
  }
  const n = bees.length;

  const sig = pct() + 128 * (season + 8 * (phase + 4 * (act + 4 * (out + 2 * (harvesting() ? 1 : 0) + 4 * (full ? 1 : 0) + 8 * n + 64 * jars))));
  const control = `${settings.auto_harvest}|${canAddBee()}|${swarmOn}|${honey > 0}`;
  if (sig === panelSig && fact === panelFact && control === panelControl) return panel;
  panelControl = control;
  panelSig = sig;
  panelFact = fact;
  const big = harvesting() ? "HARVEST" : full ? "COMB FULL" : `COMB ${pct()}%`;
  const canSwarm = n === MAX_BEES && !winter && !swarmOn;
  const where = season === 1 ? `ON ${PHASE_NAMES[phase]}` : "FORAGING";
  const winterLine = act === 1 ? "ONE EATS HONEY" : act === 2 ? "HEADING HOME" : act === 3 ? "ONE DANCES" : "CLUSTERED";
  const activity = winter ? winterLine : canSwarm ? "HOLD START send" : out ? where : "AT HOME";
  const beesLine = `> ${n} ${n === 1 ? "BEE" : "BEES"} ${activity}`;
  const honeyLine = winter ? (honey > 0 ? "NO FLOWERS: THEY EAT THEIR STORES" : "NO FLOWERS AND NO STORES LEFT")
    : s.rate > 0 ? `HONEY: ${s.source}, ${s.tone}` : honey > 0 ? "USING STORED HONEY" : "COMB EMPTY UNTIL SUMMER";
  let most = -1;
  for (let i = 0; i < 4; i++) if (byType[i] > 0 && (most < 0 || byType[i] > byType[most])) most = i;
  const harvestLine = jars ? `HARVESTS ${jars}${most >= 0 ? `  MOST: ${SEASONS[most].source}` : ""}` : "NO HARVEST YET";
  const action = canAddBee() ? "START +bee" : "START info";
  const keys = `WHEEL season OK ${full ? "harvest" : "comb"} ${action}`;
  panel = terminal({
    title: "APIARY",
    right: `${s.name} BACK leave`,
    big,
    lines: [beesLine, honeyLine, harvestLine, fact],
    keys,
    keysFont: "small",
  });
  return panel;
}

function frame(): Element[] {
  return front().concat(backPanel());
}

function restore(): void {
  const saved = load(SAVE_KEY, { v: 0, season: 0, sm: 0, colony: 1, layers: [] as unknown[], budget: 0, eaten: 0, jars: 0, by: [] as unknown });
  bees.length = 0;
  layers = [];
  budget = 0;
  hunger = 0;
  harvestT = -1;
  swarmOn = false;
  const num = (v: unknown, lo: number, hi: number, d: number) => {
    return typeof v === "number" && v >= lo && v <= hi ? v : d;
  };
  jars = Math.floor(num(saved.jars, 0, 1e6, 0));
  const by = saved.by as unknown;
  const names = ["blossom", "wildflower", "lavender", "heather"];
  for (let i = 0; i < 4; i++) {
    const v = Array.isArray(by) ? by[i] : by && typeof by === "object" ? (by as Record<string, unknown>)[names[i]] : 0;
    byType[i] = Math.floor(num(v, 0, 1e6, 0));
  }
  const colony = Math.min(MAX_BEES, Math.round(num(saved.colony, 1, 6, 1)));
  for (let i = 0; i < colony; i++) bees.push(newBee());

  const scale = Number(saved.v) >= 3 ? 1 : COMB_CAP / 40;
  let total = 0;
  if (Array.isArray(saved.layers)) {
    for (let i = 0; i < saved.layers.length && i < MAX_LAYERS; i++) {
      const l = saved.layers[i] as unknown;
      if (!Array.isArray(l)) continue;
      const si = Math.round(num(l[0], 0, 3, -1));
      const u = num(l[1], 0, COMB_CAP, 0) * scale;
      if (si < 0 || u <= 0 || total + u > COMB_CAP + 0.01) continue;
      layers.push([si, u]);
      total += u;
    }
  }
  honey = Math.min(COMB_CAP, total);
  if (honey >= COMB_CAP - 0.001) honey = COMB_CAP;
  budget = num(saved.budget, 0, Math.max(0, COMB_CAP - honey), 0);
  fullAt = isFull() ? Date.now() : 0;
  const si = Math.round(num(saved.season, 0, SEASONS.length - 1, 0));
  setSeason(si, true);
  hunger = si === WINTER ? num(saved.eaten, 0, honey, 0) : 0;
  seasonMs = num(saved.sm, 0, 1e12, 0);
  if (yearMs > 0 && seasonMs >= yearMs) seasonMs = yearMs - 1;
  if (season === 1) {

    const p = yearMs > 0 ? Math.min(2, ((seasonMs * 3) / yearMs) | 0) : ((seasonMs / PHASE_STAY_MS) | 0) % 3;
    if (p !== phase) {
      phase = p;
      changeGarden(1, 1, p, 0);
      tell(PHASE_FACTS[p], 0);
    }
  }
}

function main(): void {
  const p = Number(settings.pace);
  paceMin = p === 5 || p === 20 || p === 60 ? p : 20;

  const y = Number(settings.year);
  yearMs = y === 0 ? 0 : (y > 0 && y <= 60 ? y : 20) * 60000;
  restore();
  productionAt = Date.now();
  bedAt = Date.now() + 1500;
  runApp({
    app: APP,
    tickMs: TICK_MS,
    painter,
    drawOnInput: true,
    tick: step,
    frame,
    onExit: () => {
      if (harvesting()) {
        honey = 0;
        layers = [];
      }
      persist();
      if (bedTimer) clearTimeout(bedTimer);
      bedTimer = 0;
    },
    input: (e) => {
      produce();
      if (e.key === "encoder") {
        setSeason((season + (e.delta > 0 ? 1 : SEASONS.length - 1)) % SEASONS.length, false, TR_WHEEL_MS);
        seasonSaveAt = Date.now() + SEASON_SAVE_MS;
        return;
      }
      if (e.action === "long" && e.key === "start") {
        if (bees.length === MAX_BEES && season !== WINTER && !swarmOn) startSwarm();
        else say(season === WINTER ? "WINTER REST" : swarmOn ? "WORKERS OUT" : `GROW TO ${MAX_BEES}`, "", 10, c(NEON.amber));
        return;
      }
      if (e.action !== "short") return;
      if (e.key === "ok") {
        if (isFull() && !harvesting() && Date.now() - fullAt < GUARD_MS) {

          say("COMB FULL", settings.auto_harvest && season !== WINTER ? "HARVEST SOON" : "OK HARVEST", 10, c(NEON.amber));
        } else if (isFull() && !harvesting()) harvest(true);
        else say(`COMB ${pct()}%`, "", 10, c(NEON.amber));
      } else if (e.key === "start") {
        if (canAddBee()) {
          const b = newBee();
          b.wait = season === WINTER ? 0 : 2;
          bees.push(b);
          say("NEW BEE", "", 10, c(BEE_Y));
          tell(FACTS.newbee);
          if (season !== WINTER && !bees.some(flying)) play("newbee", 700);
          if (settings.light_cues) painter.led(BEE_Y);
          persist();
        } else if (swarmOn) say("WORKERS OUT", "", 10, c(NEON.amber));
        else say("HIVE FULL", season === WINTER ? "WINTER REST" : "HOLD START", 10, c(NEON.amber));
      }
    },
  });
}

readSettings(APP, DEFAULTS).then((s) => {
  settings = s;
  main();
});
