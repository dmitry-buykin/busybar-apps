import { CIRCUITS, nextProgram, normalizeWorkoutOptions, type WorkoutOptions } from "./workout/circuits";

export function nudgeFocus(leftMs: number, totalMs: number, direction: number): { leftMs: number; totalMs: number } | null {
  const min = 5 * 60000;
  const max = 90 * 60000;
  if (!(leftMs > 0) || (direction < 0 && leftMs < min)) return null;
  const step = min;
  const next = Math.max(min, Math.min(max, direction > 0 ? (Math.floor(leftMs / step) + 1) * step : (Math.ceil(leftMs / step) - 1) * step));
  if (next === leftMs) return null;
  return { leftMs: next, totalMs: totalMs + next - leftMs };
}

export function nextCircuit(current: number, rotation: string, levels: string[]): number {
  if (rotation === "selected") return current;
  for (let n = 1; n <= levels.length; n++) {
    const next = (current + n) % levels.length;
    if (rotation === "all" || levels[next] === "EASY") return next;
  }
  return current;
}

export function nextWorkoutProgram(current: number, program: string, options: WorkoutOptions): number {
  if (program === "selected" || (program !== "rotate" && program !== "easy" && program !== "all")) return current;
  if (program === "all") return (current + 1) % CIRCUITS.length;
  return nextProgram(current, program === "easy" ? normalizeWorkoutOptions({ ...options, experience: "beginner" }) : options);
}
