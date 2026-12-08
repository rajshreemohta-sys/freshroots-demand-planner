import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTable, type Row, type TableKey } from "../src/lib/csv";
import { DEFAULT_RULES, runEngine, type Input, type Result } from "../src/lib/engine";

const load = (k: TableKey) => parseTable(k, readFileSync(`data/seed/${k}.csv`, "utf8")).rows;
const seed = { skus: load("sku_master"), sales: load("weekly_sales"), inventory: load("current_inventory"), calendar: load("calendar") };
const run = (over: Partial<Input> & { today: string }) => runEngine({ ...seed, inTransit: {}, rules: DEFAULT_RULES, ...over });
const by = (rs: Result[]) => Object.fromEntries(rs.map((r) => [r.sku_id, r]));
const brief = (r: Result) => [r.action, r.qty, r.kind];

const FESTIVAL_DAY = "2026-11-06"; // Nov is a festival month
const PLAIN_DAY = "2026-08-15"; // neither Aug nor Sep is a festival month

describe("original CSV, festival uplift active (6 Nov 2026)", () => {
  const { results, festival } = run({ today: FESTIVAL_DAY });
  const r = by(results);

  it("uplift is on", () => expect(festival).toBe(true));
  it("SKU001: R1+R2 → 1.5 × 500 = 750", () => {
    expect(r.SKU001.flags).toEqual(["R1", "R2"]);
    expect(brief(r.SKU001)).toEqual(["reorder", 750, "routine"]);
    expect(r.SKU001.avg4).toBeCloseTo(261, 1);
    expect(r.SKU001.avg12).toBeCloseTo(214.9, 1);
    expect(r.SKU001.demand).toBeCloseTo(268.6, 1);
    expect(r.SKU001.weeks_cover).toBeCloseTo(3.35, 2);
  });
  it("SKU003: R2 only → standard 300", () => expect(brief(r.SKU003)).toEqual(["reorder", 300, "routine"]));
  it("SKU004 (perishable): ceil(4 × demand − stock) = 220", () => {
    expect(brief(r.SKU004)).toEqual(["reorder", 220, "routine"]);
    expect(r.SKU004.weeks_cover).toBeCloseTo(1.8, 1);
  });
  it("SKU011 (perishable): 562", () => expect(brief(r.SKU011)).toEqual(["reorder", 562, "routine"]));
  it("SKU013: R2 → 120", () => expect(brief(r.SKU013)).toEqual(["reorder", 120, "routine"]));
  it("SKU006 overstock → pause", () => expect(brief(r.SKU006)).toEqual(["pause", 0, "routine"]));
  it("SKU007 (perishable) pauses at 4.08 weeks, just over the 4-week maximum", () => {
    expect(r.SKU007.flags).toEqual(["R3"]);
    expect(brief(r.SKU007)).toEqual(["pause", 0, "routine"]);
  });
  it("no perishable ever gets the 1.5× multiplier", () => {
    for (const id of ["SKU004", "SKU007", "SKU011"]) expect(r[id].qty).not.toBe(Math.ceil(1.5 * (seed.skus.find((s) => s.sku_id === id)!.std_qty as number)));
  });
  it("the other 8 SKUs are OK with no action", () => {
    for (const id of ["SKU002", "SKU005", "SKU008", "SKU009", "SKU010", "SKU012", "SKU014", "SKU015"]) expect(brief(r[id])).toEqual(["ok", 0, "ok"]);
  });
  it("no exceptions in the original data", () => expect(results.filter((x) => x.kind === "exception")).toEqual([]));
});

describe("original CSV, no festival (15 Aug 2026)", () => {
  const { results, festival } = run({ today: PLAIN_DAY });
  const r = by(results);

  it("uplift is off and demand equals avg12", () => {
    expect(festival).toBe(false);
    expect(r.SKU001.demand).toBeCloseTo(r.SKU001.avg12, 6);
  });
  it("uplift changes outcomes: SKU004 140 (not 220), SKU011 358 (not 562)", () => {
    expect(r.SKU004.qty).toBe(140);
    expect(r.SKU011.qty).toBe(358);
  });
  it("SKU002 becomes an overstock pause without the uplift", () => expect(brief(r.SKU002)).toEqual(["pause", 0, "routine"]));
  it("SKU001 still 750", () => expect(r.SKU001.qty).toBe(750));
});

describe("festival window edges", () => {
  it("next month festival counts (Feb 2026 → March festival)", () => expect(run({ today: "2026-02-10" }).festival).toBe(true));
  it("month after the last festival month is off (Dec 2026)", () => expect(run({ today: "2026-12-10" }).festival).toBe(false));
});

describe("exceptions on seed-derived data", () => {
  const cut = (id: string, keep: number): Row[] => {
    const mine = seed.sales.filter((s) => s.sku_id === id).sort((a, b) => ((a.week as string) < (b.week as string) ? -1 : 1)).slice(-keep);
    return [...seed.sales.filter((s) => s.sku_id !== id), ...mine];
  };
  it("SKU001 with only 8 weeks of history → exception", () => {
    const r = by(run({ today: FESTIVAL_DAY, sales: cut("SKU001", 8) }).results);
    expect(r.SKU001.kind).toBe("exception");
    expect(r.SKU001.exception_reasons.join()).toMatch(/only 8 weeks/);
  });
  it("SKU001 with exactly 12 weeks is not an exception", () => {
    expect(by(run({ today: FESTIVAL_DAY, sales: cut("SKU001", 12) }).results).SKU001.kind).toBe("routine");
  });
  it("R1 and R3 together (lots of stock on SKU001) → exception, no auto order", () => {
    const inventory = seed.inventory.map((i) => (i.sku_id === "SKU001" ? { ...i, units: 20000 } : i));
    const r = by(run({ today: FESTIVAL_DAY, inventory }).results);
    expect(r.SKU001.flags).toEqual(["R1", "R3"]);
    expect([r.SKU001.kind, r.SKU001.action, r.SKU001.qty]).toEqual(["exception", "review", 0]);
  });
  it("latest week 3× the usual → exception", () => {
    const sales = seed.sales.map((s) => (s.sku_id === "SKU005" && s.week === "2026-W42" ? { ...s, units: 300 } : s));
    expect(by(run({ today: FESTIVAL_DAY, sales }).results).SKU005.exception_reasons.join()).toMatch(/differs/);
  });
});

describe("approved orders count as in transit and block R1 stacking", () => {
  it("750 approved for SKU001 (in transit) lifts cover and stops a new reorder", () => {
    const r = by(run({ today: FESTIVAL_DAY, inTransit: { SKU001: 750 }, openOrders: { SKU001: 750 } }).results);
    expect(r.SKU001.in_transit).toBe(750);
    expect(r.SKU001.weeks_cover).toBeCloseTo(6.14, 2);
    expect(brief(r.SKU001)).toEqual(["ok", 0, "ok"]);
    expect(r.SKU001.flags).toEqual(["R1"]); // demand spike is still flagged, but no second reorder
  });
  it("R1 alone never creates a reorder while an approved order is open", () => {
    const withOrder = by(run({ today: FESTIVAL_DAY, inTransit: { SKU001: 750 }, openOrders: { SKU001: 750 } }).results).SKU001;
    expect(withOrder.flags).toContain("R1");
    expect(withOrder.flags).not.toContain("R2");
    expect(withOrder.action).toBe("ok");
    const without = by(run({ today: FESTIVAL_DAY, inTransit: { SKU001: 750 } }).results).SKU001;
    expect(brief(without)).toEqual(["reorder", 750, "routine"]);
  });
  it("R2 still reorders the standard qty (not 1.5×) if cover is low even with the open order", () => {
    const r = by(run({ today: FESTIVAL_DAY, inTransit: { SKU001: 100 }, openOrders: { SKU001: 100 } }).results).SKU001;
    expect(r.flags).toEqual(["R1", "R2"]);
    expect(r.qty).toBe(500);
  });
  it("perishable R1 spike with an open order does not reorder", () => {
    const sales = seed.sales.map((s) => (s.sku_id === "SKU004" && ["2026-W39", "2026-W40", "2026-W41", "2026-W42"].includes(s.week as string) ? { ...s, units: 200 } : s));
    const open = by(run({ today: FESTIVAL_DAY, sales, inTransit: { SKU004: 400 }, openOrders: { SKU004: 400 } }).results).SKU004;
    expect(open.flags).toContain("R1");
    expect(open.action).not.toBe("reorder");
  });
});
