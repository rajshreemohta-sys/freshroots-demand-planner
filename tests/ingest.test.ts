import { describe, expect, it } from "vitest";
import { parseCsv, parseTable } from "../src/lib/csv";
import { validate, type Dataset } from "../src/lib/validate";

const weeks = (sku: string, n: number, units: number | null = 10) =>
  Array.from({ length: n }, (_, i) => ({ sku_id: sku, week: `2026-W${String(10 + i).padStart(2, "0")}`, units }));
const base = (): Dataset => ({
  skus: [{ sku_id: "S1", name: "A", category: "c", perishability: "Low", std_qty: 100, uom: "Units", distributor_id: "D1" }],
  distributors: [{ distributor_id: "D1", name: "X", region: "r", status: "Active" }],
  weekly_sales: weeks("S1", 12),
  inventory: [{ sku_id: "S1", location: "L", units: 5, as_of: "2026-10-19" }],
  calendar: [{ year: 2026, month: 10, year_month: "2026-10", is_festival: false }],
});

describe("csv", () => {
  it("handles BOM, quotes, CRLF", () => {
    expect(parseCsv('﻿a,b\r\n"x,1","y ""z"""\r\n')).toEqual([["a", "b"], ["x,1", 'y "z"']]);
  });
  it("reports missing columns", () => {
    expect(parseTable("weekly_sales", "SKU_ID,Week\nS1,2026-W01").error).toMatch(/Units_Sold/);
  });
  it("maps blanks to null", () => {
    expect(parseTable("weekly_sales", "SKU_ID,Week,Units_Sold\nS1,2026-W01,").rows[0].units).toBeNull();
  });
});

describe("validate", () => {
  it("passes clean data", () => expect(validate(base())).toEqual([]));
  it("flags blanks, negatives and unknown SKUs", () => {
    const ds = base();
    ds.weekly_sales = [...weeks("S1", 12), { sku_id: "S1", week: "2026-W40", units: null }, { sku_id: "S9", week: "2026-W01", units: -3 }];
    const e = validate(ds).join("\n");
    expect(e).toMatch(/blank or invalid Units_Sold/);
    expect(e).toMatch(/negative Units_Sold/);
    expect(e).toMatch(/not in sku_master: S9/);
  });
  it("short history is not a validation error (it routes to exceptions)", () => {
    const ds = base();
    ds.weekly_sales = weeks("S1", 3);
    expect(validate(ds)).toEqual([]);
  });
});
