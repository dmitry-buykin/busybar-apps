export interface FocusCheckpoint {
  v: number; source: string; savedAt: number; deadline: number; totalMs: number; leftMs: number; elapsedMs: number; paused: boolean; loop: boolean;
}
export function readFocusCheckpoint(value: unknown, now: number, source: string): FocusCheckpoint | null {
  if (!value || typeof value !== "object" || !Number.isFinite(now)) return null;
  const s = value as FocusCheckpoint;
  if (s.v !== 1 || s.source !== source || typeof s.paused !== "boolean" || typeof s.loop !== "boolean") return null;
  for (const n of [s.savedAt, s.deadline, s.totalMs, s.leftMs, s.elapsedMs]) if (typeof n !== "number" || !Number.isFinite(n)) return null;
  if (s.totalMs <= 0 || s.totalMs > 86400000 || s.leftMs <= 0 || s.elapsedMs < 0 ||
      Math.abs(s.leftMs + s.elapsedMs - s.totalMs) > 1 || Math.abs(s.deadline - s.savedAt - s.leftMs) > 1 || Math.abs(now - s.savedAt) > 86400000) return null;
  const elapsed = s.paused ? 0 : Math.max(0, now - s.savedAt);
  if (elapsed >= s.leftMs) return null;
  return { v: 1, source, totalMs: s.totalMs, paused: s.paused, loop: s.loop, savedAt: now, deadline: now + s.leftMs - elapsed, leftMs: s.leftMs - elapsed, elapsedMs: s.elapsedMs + elapsed };
}
