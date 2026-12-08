import { db } from "./db.ts";
import { lastRun, recsByStatus, recsOfRun, type Rec } from "./queries.ts";
import { zohoConnected } from "./zoho.ts";

export type SceneSku = {
  sku_id: string; name: string; cover: number; perishable: boolean; min: number; max: number;
  state: "ok" | "stockout" | "overstock"; exception: boolean; pending: boolean; action: string; qty: number;
};
export type Festival = { active: boolean; label: string; uplift: number };
export type Overview = {
  greeting: string; pending: number; nextRunDay: string; lastRunAt: string | null; lastRunStatus: string | null;
  skus: SceneSku[]; waiting: number; sent: number;
  queue: (SceneSku & { recId: number; reason: string | null })[];
  pipeline: { raghav: number; procurement: number; zoho: number; zohoPoCount: number; zohoOn: boolean };
  festival: Festival; lastDecisionAt: string | null;
};

const IST = "Asia/Kolkata";
const istParts = (d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: IST, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "long" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, day: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday };
};

export function nextRunDay(now = new Date()): string {
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const p = istParts(d);
    if ((p.weekday === "Monday" || p.weekday === "Thursday") && (i > 0 || p.h < 5)) return p.weekday;
  }
  return "Monday";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymKey = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function festivalInfo(festYm: string[], uplift: number, now = new Date()): Festival {
  const { y, m } = istParts(now);
  const set = new Set(festYm);
  const next = m === 12 ? ymKey(y + 1, 1) : ymKey(y, m + 1);
  const pct = Math.round((uplift - 1) * 100);
  if (set.has(ymKey(y, m)) || set.has(next)) {
    let [ey, em] = set.has(ymKey(y, m)) ? [y, m] : next.split("-").map(Number);
    while (set.has(em === 12 ? ymKey(ey + 1, 1) : ymKey(ey, em + 1))) [ey, em] = em === 12 ? [ey + 1, 1] : [ey, em + 1];
    return { active: true, uplift: pct, label: `Festival uplift (+${pct}% demand) is active through ${lastDay(ey, em)} ${MONTHS[em - 1]} ${ey}` };
  }
  const up = [...set].sort().find((k) => k > ymKey(y, m));
  if (!up) return { active: false, uplift: pct, label: "No festival uplift now, and no further festival months in the calendar" };
  const [fy, fm] = up.split("-").map(Number);
  const [sy, sm] = fm === 1 ? [fy - 1, 12] : [fy, fm - 1];
  return { active: false, uplift: pct, label: `No festival uplift now. Next: festival month ${MONTHS[fm - 1]} ${fy}, uplift starts 1 ${MONTHS[sm - 1]} ${sy}` };
}

export async function getOverview(): Promise<Overview> {
  const sql = db();
  const now = new Date();
  const [any, done] = await Promise.all([lastRun(), lastRun(true)]);
  const [recs, queueRecs, rules, skuRows, counts, dec, fest] = await Promise.all([
    done ? recsOfRun(done.id) : Promise.resolve([] as Rec[]),
    recsByStatus("pending"),
    sql`select key, value from rules`,
    sql`select sku_id, perishability from skus`,
    sql`select status, count(*)::int c, (count(*) filter (where coalesce(final_qty, 0) > 0))::int cq from recommendations group by status`,
    sql`select max(created_at) t from decisions`,
    sql`select year_month from calendar where is_festival`,
  ]);
  const R = Object.fromEntries(rules.map((r) => [r.key as string, r.value as number]));
  const perish = new Set(skuRows.filter((s) => s.perishability === "High").map((s) => s.sku_id as string));
  const cnt = (s: string, q = false) => (counts.find((c) => c.status === s)?.[q ? "cq" : "c"] as number | undefined) ?? 0;

  const toSku = (r: Rec): SceneSku => {
    const p = perish.has(r.sku_id);
    return {
      sku_id: r.sku_id, name: r.sku_name.replace(/^Freshroots /, ""), cover: r.weeks_cover, perishable: p,
      min: p ? R.perish_min_weeks : R.stockout_weeks, max: p ? R.perish_max_weeks : R.overstock_weeks,
      state: r.flags.includes("R2") ? "stockout" : r.flags.includes("R3") ? "overstock" : "ok",
      exception: r.kind === "exception", pending: r.status === "pending", action: r.action, qty: r.qty,
    };
  };
  const rank = (s: SceneSku) => (s.exception ? 0 : s.state === "stockout" ? 1 : s.state === "overstock" ? 2 : 3);
  const queue = queueRecs.map((r) => ({ ...toSku(r), recId: r.id, reason: r.reason }))
    .sort((a, b) => rank(a) - rank(b) || a.cover / a.min - b.cover / b.min).slice(0, 4);

  const hour = istParts(now).h;
  return {
    greeting: hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening",
    pending: cnt("pending"), nextRunDay: nextRunDay(now),
    lastRunAt: any?.started_at ?? null, lastRunStatus: any?.status ?? null,
    skus: recs.map(toSku), waiting: cnt("raghav_approved", true), sent: cnt("proc_approved") + cnt("po_created"),
    queue,
    pipeline: { raghav: cnt("pending"), procurement: cnt("raghav_approved", true), zoho: cnt("proc_approved") + cnt("po_created"), zohoPoCount: cnt("po_created"), zohoOn: zohoConnected() },
    festival: festivalInfo(fest.map((f) => f.year_month as string), R.festival_uplift, now),
    lastDecisionAt: (dec[0]?.t as string | null) ?? null,
  };
}

export function timeAgo(iso: string | null, now = new Date()): string {
  if (!iso) return "none yet";
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) { const h = Math.round(s / 3600); return `${h} hour${h > 1 ? "s" : ""} ago`; }
  const d = Math.round(s / 86400);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}
