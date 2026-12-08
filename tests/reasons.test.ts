import { describe, expect, it } from "vitest";
import { limitPhrase, limitsOk, ruleText } from "../src/lib/gemini";
import { carriesPause } from "../src/lib/orders";
import type { Result } from "../src/lib/engine";

const lim = { min: 3, max: 4 };
const res = (o: Partial<Result>): Result => ({
  sku_id: "S", sku_name: "N", perishable: true, category: "", latest_week: "", history_weeks: 16, on_hand: 0, in_transit: 0,
  avg4: 10, avg12: 10, demand: 10, weeks_cover: 1.8, flags: [], action: "ok", qty: 0, kind: "routine", exception_reasons: [], ...o,
});

describe("perishable reasons name only the limit that was crossed", () => {
  it("stockout → below the 3-week minimum", () => expect(limitPhrase(res({ flags: ["R2"] }), lim)).toBe("below the 3-week minimum for perishables"));
  it("overstock → above the 4-week maximum", () => expect(limitPhrase(res({ flags: ["R3"] }), lim)).toBe("above the 4-week maximum for perishables"));
  it("no limit crossed or not perishable → nothing", () => {
    expect(limitPhrase(res({ flags: ["R1"] }), lim)).toBeNull();
    expect(limitPhrase(res({ perishable: false, flags: ["R2"] }), lim)).toBeNull();
  });
  it("rule-text fallback uses the single phrase", () => {
    const t = ruleText(res({ flags: ["R2"], action: "reorder", qty: 220 }), lim);
    expect(t).toContain("below the 3-week minimum for perishables");
    expect(t).not.toMatch(/4-week maximum/);
    const o = ruleText(res({ flags: ["R3"], weeks_cover: 4.1, action: "pause" }), lim);
    expect(o).toContain("above the 4-week maximum for perishables");
    expect(o).not.toMatch(/3-week minimum/);
  });
  it("Gemini text is rejected if it names both limits or the wrong one", () => {
    const r2 = res({ flags: ["R2"] });
    expect(limitsOk("Cover is 1.8 weeks, below the 3-week minimum for perishables. Reorder 220.", r2, lim)).toBe(true);
    expect(limitsOk("Cover 1.8 weeks, below the 3-week minimum and 4-week maximum limits.", r2, lim)).toBe(false);
    expect(limitsOk("Cover is low. Reorder 220.", r2, lim)).toBe(false);
    expect(limitsOk("Above the 4-week maximum for perishables.", res({ flags: ["R3"] }), lim)).toBe(true);
    expect(limitsOk("Demand is up.", res({ perishable: false, flags: ["R2"] }), lim)).toBe(true);
  });
});

describe("acknowledged pauses carry forward", () => {
  const ack = { action: "pause", status: "raghav_approved" };
  it("still overstock after an acknowledged pause → carried, no new question", () => expect(carriesPause(ack, { action: "pause", kind: "routine" })).toBe(true));
  it("status changed (now reorder or ok) → ask again", () => {
    expect(carriesPause(ack, { action: "reorder", kind: "routine" })).toBe(false);
    expect(carriesPause(ack, { action: "ok", kind: "ok" })).toBe(false);
  });
  it("becomes an exception → ask again", () => expect(carriesPause(ack, { action: "pause", kind: "exception" })).toBe(false));
  it("previous pause never acknowledged, declined or absent → ask", () => {
    expect(carriesPause({ action: "pause", status: "pending" }, { action: "pause", kind: "routine" })).toBe(false);
    expect(carriesPause({ action: "pause", status: "declined" }, { action: "pause", kind: "routine" })).toBe(false);
    expect(carriesPause(undefined, { action: "pause", kind: "routine" })).toBe(false);
  });
});
