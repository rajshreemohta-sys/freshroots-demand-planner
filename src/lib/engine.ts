import type { Row } from "./csv.ts";

export type Rules = Record<string, number>;
export const DEFAULT_RULES: Rules = {
  high_demand_ratio: 1.2,
  high_demand_mult: 1.5,
  stockout_weeks: 6,
  overstock_weeks: 14,
  perish_min_weeks: 3,
  perish_max_weeks: 4,
  festival_uplift: 1.25,
  min_history_weeks: 12,
  deviation_pct: 0.5,
};

export type Flag = "R1" | "R2" | "R3";
export type Action = "reorder" | "pause" | "ok" | "review";
export type Result = {
  sku_id: string;
  sku_name: string;
  perishable: boolean;
  category: string;
  latest_week: string;
  history_weeks: number;
  on_hand: number;
  in_transit: number;
  avg4: number;
  avg12: number;
  demand: number;
  weeks_cover: number;
  flags: Flag[];
  action: Action;
  qty: number;
  kind: "routine" | "exception" | "ok";
  exception_reasons: string[];
};
export type Input = {
  skus: Row[];
  sales: Row[];
  inventory: Row[];
  calendar: Row[];
  inTransit: Record<string, number>;
  openOrders?: Record<string, number>;
  rules: Rules;
  today: string;
  customMatch?: (r: Result) => string | null;
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export function festivalActive(calendar: Row[], today: string): boolean {
  const [y, m] = today.split("-").map(Number);
  const fest = new Set(calendar.filter((r) => r.is_festival === true).map((r) => r.year_month));
  return fest.has(ym(y, m)) || fest.has(m === 12 ? ym(y + 1, 1) : ym(y, m + 1));
}

export function runEngine(inp: Input): { results: Result[]; festival: boolean } {
  const { rules: R } = inp;
  const festival = festivalActive(inp.calendar, inp.today);
  const results = inp.skus.map((s) => {
    const id = s.sku_id as string;
    const weeks = inp.sales
      .filter((r) => r.sku_id === id && typeof r.units === "number")
      .sort((a, b) => ((a.week as string) < (b.week as string) ? -1 : 1));
    const units = weeks.map((w) => w.units as number);
    const avg4 = mean(units.slice(-4));
    const avg12 = mean(units.slice(-12));
    const demand = festival ? avg12 * R.festival_uplift : avg12;
    const on_hand = inp.inventory.filter((r) => r.sku_id === id).reduce((a, r) => a + ((r.units as number) || 0), 0);
    const in_transit = inp.inTransit[id] ?? 0;
    const stock = on_hand + in_transit;
    const weeks_cover = demand > 0 ? stock / demand : stock > 0 ? 999 : 0;
    const open = (inp.openOrders?.[id] ?? 0) > 0;
    const perishable = s.perishability === "High";
    const std = (s.std_qty as number) || 0;
    const minW = perishable ? R.perish_min_weeks : R.stockout_weeks;
    const maxW = perishable ? R.perish_max_weeks : R.overstock_weeks;

    const flags: Flag[] = [];
    if (avg4 > avg12 * R.high_demand_ratio) flags.push("R1");
    if (weeks_cover < minW) flags.push("R2");
    if (weeks_cover > maxW) flags.push("R3");
    const [r1, r2, r3] = [flags.includes("R1"), flags.includes("R2"), flags.includes("R3")];

    let action: Action = "ok";
    let qty = 0;
    if (r1 && r3) action = "review";
    else if (perishable) {
      qty = Math.max(0, Math.ceil(maxW * demand - stock));
      if (((r1 && !open) || r2) && qty > 0) action = "reorder";
      else { qty = 0; if (r3) action = "pause"; }
    } else if (r1 && !open) { action = "reorder"; qty = Math.ceil(R.high_demand_mult * std); }
    else if (r2) { action = "reorder"; qty = std; }
    else if (r3) action = "pause";

    const res: Result = {
      sku_id: id, sku_name: s.name as string, perishable, category: (s.category as string) ?? "", latest_week: (weeks.at(-1)?.week as string) ?? "",
      history_weeks: weeks.length, on_hand, in_transit, avg4, avg12, demand, weeks_cover, flags, action, qty,
      kind: "ok", exception_reasons: [],
    };

    const latest = units.at(-1) ?? 0;
    const why: string[] = [];
    if (r1 && r3) why.push("R1 high demand and R3 overstock both fire");
    if (res.history_weeks < R.min_history_weeks) why.push(`only ${res.history_weeks} weeks of history`);
    if (avg4 > 0 ? Math.abs(latest - avg4) / avg4 > R.deviation_pct : latest > 0) why.push("latest week differs from 4-week average by more than " + Math.round(R.deviation_pct * 100) + "%");
    const custom = inp.customMatch?.(res);
    if (custom) why.push(custom);
    res.exception_reasons = why;
    res.kind = why.length ? "exception" : action === "ok" ? "ok" : "routine";
    return res;
  });
  return { results, festival };
}
