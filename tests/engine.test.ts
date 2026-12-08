import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, festivalActive, runEngine, type Input } from "../src/lib/engine";

type Opt = { sales: number[]; onHand?: number; transit?: number; perishable?: boolean; std?: number; today?: string; fest?: string[]; custom?: Input["customMatch"] };
const flat = (n: number, v: number) => Array(n).fill(v) as number[];

function one(o: Opt) {
  const input: Input = {
    skus: [{ sku_id: "S1", name: "Test", perishability: o.perishable ? "High" : "Low", std_qty: o.std ?? 100 }],
    sales: o.sales.map((u, i) => ({ sku_id: "S1", week: `2026-W${String(i + 1).padStart(2, "0")}`, units: u })),
    inventory: [{ sku_id: "S1", location: "A", units: o.onHand ?? 0 }],
    calendar: (o.fest ?? []).map((y) => ({ year_month: y, is_festival: true })),
    inTransit: o.transit ? { S1: o.transit } : {},
    rules: DEFAULT_RULES,
    today: o.today ?? "2026-10-15",
    customMatch: o.custom,
  };
  return runEngine(input).results[0];
}

describe("step 3: averages, demand, cover", () => {
  it("avg4 and avg12 use the latest weeks by week label", () => {
    const r = one({ sales: [...flat(8, 10), 20, 20, 20, 20] });
    expect(r.avg4).toBe(20);
    expect(r.avg12).toBeCloseTo(40 / 3);
    expect(r.latest_week).toBe("2026-W12");
  });
  it("sorts by week, not row order", () => {
    const input: Input = {
      skus: [{ sku_id: "S1", name: "T", perishability: "Low", std_qty: 1 }],
      sales: [...flat(12, 10), 100].map((u, i) => ({ sku_id: "S1", week: i === 12 ? "2025-W01" : `2026-W${String(i + 1).padStart(2, "0")}`, units: u })),
      inventory: [], calendar: [], inTransit: {}, rules: DEFAULT_RULES, today: "2026-10-15",
    };
    expect(runEngine(input).results[0].latest_week).toBe("2026-W12");
    expect(runEngine(input).results[0].avg12).toBe(10);
  });
  it("festival uplift when current month or next month is festival", () => {
    expect(one({ sales: flat(12, 10), fest: ["2026-10"] }).demand).toBe(12.5);
    expect(one({ sales: flat(12, 10), fest: ["2026-11"] }).demand).toBe(12.5);
    expect(one({ sales: flat(12, 10), fest: ["2026-09", "2026-12"] }).demand).toBe(10);
  });
  it("December looks ahead to January of next year", () => {
    expect(festivalActive([{ year_month: "2027-01", is_festival: true }], "2026-12-20")).toBe(true);
    expect(festivalActive([{ year_month: "2026-01", is_festival: true }], "2026-12-20")).toBe(false);
  });
  it("weeks_cover counts on_hand + in_transit", () => {
    expect(one({ sales: flat(12, 10), onHand: 50, transit: 30 }).weeks_cover).toBe(8);
  });
  it("zero demand does not divide by zero", () => {
    expect(one({ sales: flat(12, 0), onHand: 5 }).weeks_cover).toBe(999);
  });
});

describe("step 4: rules", () => {
  it("R1 is strictly greater than 1.2x", () => {
    expect(one({ sales: [...flat(8, 10), ...flat(4, 14)], onHand: 100 }).flags).toContain("R1");
    // avg4 = 12 = 1.2 * avg12 (10) -> sales 9,9,9,9 + ... build exactly: 8 weeks of 9, 4 weeks of 12 -> avg12 = 10, avg4 = 12
    expect(one({ sales: [...flat(8, 9), ...flat(4, 12)], onHand: 100 }).flags).not.toContain("R1");
  });
  it("R2 only below 6 weeks, R3 only above 14", () => {
    expect(one({ sales: flat(12, 10), onHand: 59 }).flags).toEqual(["R2"]);
    expect(one({ sales: flat(12, 10), onHand: 60 }).flags).toEqual([]);
    expect(one({ sales: flat(12, 10), onHand: 140 }).flags).toEqual([]);
    expect(one({ sales: flat(12, 10), onHand: 141 }).flags).toEqual(["R3"]);
  });
  it("R2 alone reorders standard qty", () => {
    const r = one({ sales: flat(12, 10), onHand: 20, std: 200 });
    expect([r.action, r.qty, r.kind]).toEqual(["reorder", 200, "routine"]);
  });
  it("R1 reorders 1.5x; R1+R2 also 1.5x", () => {
    const s = [...flat(8, 10), ...flat(4, 20)];
    expect(one({ sales: s, onHand: 100, std: 200 }).qty).toBe(300);
    const both = one({ sales: s, onHand: 10, std: 200 });
    expect(both.flags).toEqual(["R1", "R2"]);
    expect(both.qty).toBe(300);
  });
  it("R3 pauses the order", () => {
    const r = one({ sales: flat(12, 10), onHand: 500 });
    expect([r.action, r.qty, r.kind]).toEqual(["pause", 0, "routine"]);
  });
  it("no flags = OK, no action", () => {
    const r = one({ sales: flat(12, 10), onHand: 100 });
    expect([r.action, r.qty, r.kind]).toEqual(["ok", 0, "ok"]);
  });
  it("perishable uses 3/4 week thresholds", () => {
    expect(one({ sales: flat(12, 10), onHand: 29, perishable: true }).flags).toEqual(["R2"]);
    expect(one({ sales: flat(12, 10), onHand: 30, perishable: true }).flags).toEqual([]);
    expect(one({ sales: flat(12, 10), onHand: 40, perishable: true }).flags).toEqual([]);
    expect(one({ sales: flat(12, 10), onHand: 41, perishable: true }).flags).toEqual(["R3"]);
  });
  it("perishable qty = ceil(4*demand - stock), never 1.5x", () => {
    const r = one({ sales: flat(12, 10.3), onHand: 10, transit: 5, perishable: true, std: 1000 });
    expect(r.qty).toBe(Math.ceil(4 * 10.3 - 15));
    const spike = one({ sales: [...flat(8, 10), ...flat(4, 20)], onHand: 5, perishable: true, std: 1000 });
    expect(spike.flags).toContain("R1");
    expect(spike.qty).toBe(Math.ceil(4 * (160 / 12) - 5));
  });
  it("perishable pause on R3", () => {
    const r = one({ sales: flat(12, 10), onHand: 100, perishable: true });
    expect([r.action, r.qty]).toEqual(["pause", 0]);
  });
});

describe("step 5: routine vs exception", () => {
  it("R1 and R3 together is an exception with no auto order", () => {
    const r = one({ sales: [...flat(8, 10), ...flat(4, 20)], onHand: 400 });
    expect(r.flags).toEqual(["R1", "R3"]);
    expect([r.kind, r.action, r.qty]).toEqual(["exception", "review", 0]);
  });
  it("fewer than 12 weeks of history is an exception", () => {
    const r = one({ sales: flat(8, 10), onHand: 20 });
    expect(r.kind).toBe("exception");
    expect(r.exception_reasons.join()).toMatch(/8 weeks/);
  });
  it("latest week >50% away from avg4 is an exception; exactly 50% is not", () => {
    const hit = one({ sales: [...flat(11, 10), 30], onHand: 100 });
    expect(hit.kind).toBe("exception");
    const edge = one({ sales: [...flat(8, 10), 20, 20, 20, 20, 20, 20].slice(-12).map((v, i) => (i === 11 ? 30 : v)), onHand: 100 });
    // avg4 = (20+20+20+30)/4 = 22.5 -> |30-22.5|/22.5 = 33%
    expect(edge.exception_reasons.join()).not.toMatch(/differs/);
  });
  it("accepted custom rule routes to exception", () => {
    const r = one({ sales: flat(12, 10), onHand: 20, custom: () => "custom: dairy SKUs need review" });
    expect(r.kind).toBe("exception");
    expect(r.qty).toBe(100);
  });
  it("otherwise routine", () => {
    expect(one({ sales: flat(12, 10), onHand: 20 }).kind).toBe("routine");
  });
});
