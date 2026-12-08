export type Status = "ok" | "stockout" | "overstock" | "exception";
export const COLORS: Record<Status, string> = { ok: "#CDEFD8", stockout: "#FFD8BE", overstock: "#E3DCFA", exception: "#FFF1B8" };
export const LABEL: Record<Status, string> = { ok: "OK", stockout: "Stockout risk", overstock: "Overstock", exception: "Exception" };

export function statusOf(r: { kind: string; flags: string[] }): Status {
  if (r.kind === "exception") return "exception";
  if (r.flags.includes("R2")) return "stockout";
  if (r.flags.includes("R3")) return "overstock";
  return "ok";
}

export const actionText = (r: { action: string; qty: number; final_qty?: number | null }) =>
  r.action === "reorder" ? `Reorder ${r.final_qty ?? r.qty}` : r.action === "pause" ? "Pause next order" : r.action === "review" ? "Your decision" : "No action";

export const fmtTime = (d: string | Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(d)) + " IST" : "—";
