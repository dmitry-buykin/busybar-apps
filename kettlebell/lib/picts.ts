export const PACE: Record<string, number> = {
  hinge: 5, dead: 3, swing: 2, pend: 2, dstop: 3, squat: 4, lunge: 4, halo: 3.5, orbit: 2, row: 4, press: 3,
  march: 1.5, rot: 2, ohhold: 6, chest: 5, shrug: 4, raise: 4, buo: 4, apress: 3.5, arow: 3.5,
  chop: 3, fig8: 2.5, rdl: 4, hold: 6,
  calf: 2, splitsq: 4, thruster: 5, suitdl: 4, sas: 2, cleanpr: 5,
  carry: 1.2, bridge: 3, pushup: 3, clean: 3, sldl: 4, getup: 15, pullover: 4, breathe: 6,
};

export const CODE: Record<string, string> = {
  hinge: "hi", dead: "de", swing: "sw", pend: "pd", dstop: "ds", squat: "sq", lunge: "lu", halo: "ha", orbit: "or", row: "ro",
  press: "pr", march: "ma", carry: "ca", bridge: "br", pushup: "pu", clean: "cl", sldl: "sl", getup: "ge", pullover: "pl",
  rot: "rt", ohhold: "oh", chest: "ch", shrug: "sh", raise: "ra", buo: "bu", apress: "ap", arow: "ar",
  chop: "cp", fig8: "f8", rdl: "rd", hold: "ho", breathe: "bt",
  calf: "cf", splitsq: "sp", thruster: "th", suitdl: "sd", sas: "sa", cleanpr: "cx",
};

export const REST_FIG = "rst";
export const FIG_SIZE = 16;
export const FIG_Y = 0;

export function figSection(family: string, way: string, beat: number, view: "in" | "loop" = "loop"): string {
  return CODE[family] + (way === "r" && beat === 0 ? "" : way) + (view === "in" ? "i" : "") + beat;
}

export const FRAME_BOUNDS: Record<string, number[]> = {"breathe":[1,14,3,11,0],"orbit":[0,15,4,10,0],"halo":[0,15,5,10,1],"hinge":[3,12,4,9,0],"march":[2,12,5,11,1],"rot":[0,15,3,9,1],"ohhold":[0,14,4,12,1],"press":[0,14,6,11,1],"chest":[0,15,3,8,1],"row":[3,13,3,13,0],"shrug":[4,12,4,12,0],"raise":[3,12,3,8,0],"dead":[3,12,3,12,0],"squat":[0,15,2,13,1],"dstop":[2,14,4,13,0],"buo":[0,15,3,8,1],"apress":[0,15,3,12,1],"arow":[3,13,3,13,0],"chop":[2,13,5,13,0],"fig8":[0,15,1,15,0],"rdl":[3,12,4,8,0],"swing":[2,14,2,12,0],"pend":[1,15,1,13,0],"lunge":[0,15,9,14,1],"hold":[3,12,3,12,0],"calf":[5,10,5,10,0],"splitsq":[2,13,2,13,0],"thruster":[3,12,3,12,0],"sldl":[0,15,6,10,0],"suitdl":[3,12,3,12,0],"sas":[2,13,2,12,0],"cleanpr":[3,12,3,12,0],"done":[2,14,0,0,0]};
export const canZoom = (family: string) => FRAME_BOUNDS[family]?.[4] === 1;
export const familySpan = (family: string, mirrored: boolean) => {
  const span = FRAME_BOUNDS[family];
  return mirrored ? [FIG_SIZE - 1 - span[1], FIG_SIZE - 1 - span[0]] : [span[0], span[1]];
};
export const stillSpan = (family: string) => FRAME_BOUNDS[family].slice(2, 4);

export const doneSpan = () => FRAME_BOUNDS.done.slice(0, 2);

export const LAYOUT = { leftX: 2, timerR: 5, textR: 71, dotsW: 28, nameW: 39 };

export const centreX = (leftEdge: number, textLeft: number, span: number[]) => Math.round((leftEdge + textLeft - span[0] - span[1]) / 2);
