export interface BusyInfo {

  type: string;
  theme?: string;
  workMs: number;
  restMs: number;

  phase: string;
  leftMs: number;
  paused: boolean;
  at: number;
}

const num = (v: unknown) => (typeof v === "number" && v > 0 && v < 864e5 ? v : 0);

export async function readBusy(): Promise<BusyInfo> {
  const out: BusyInfo = { type: "", workMs: 0, restMs: 0, phase: "", leftMs: 0, paused: false, at: Date.now() };
  const base = (__BUSY_ADDR__.indexOf("://") > 0 ? "" : "http://") + __BUSY_ADDR__ + "/api/busy/";
  try {
    const res = await fetch(base + "profiles/busy");
    if (res.ok) {
      const p = (await res.json()) as {
        busy_bar_settings?: { theme?: unknown };
        timer_settings?: { type?: unknown; interval_work_ms?: unknown; interval_rest_ms?: unknown; total_time_ms?: unknown };
      };
      const theme = p?.busy_bar_settings?.theme;
      if (typeof theme === "string") out.theme = theme;
      const ts = p && p.timer_settings;
      if (ts && typeof ts.type === "string") {
        out.type = ts.type;
        if (ts.type === "INTERVAL") {
          out.workMs = num(ts.interval_work_ms);
          out.restMs = num(ts.interval_rest_ms);
        } else if (ts.type === "SIMPLE") out.workMs = num(ts.total_time_ms);
      }
    }
    const res2 = await fetch(base + "snapshot");
    if (res2.ok) {
      const s = (await res2.json()) as { snapshot?: { type?: unknown; current_interval?: unknown; current_interval_time_left_ms?: unknown; is_paused?: unknown } };
      const sn = s && s.snapshot;
      if (sn && sn.type === "INTERVAL" && typeof sn.current_interval === "number") {
        out.phase = sn.current_interval % 2 ? "rest" : "work";
        out.leftMs = num(sn.current_interval_time_left_ms);
        out.paused = sn.is_paused === true;
      }
    }
  } catch (err) {
    console.error(`busy timer: ${err instanceof Error ? err.message : String(err)}`);
  }
  out.at = Date.now();
  return out;
}
