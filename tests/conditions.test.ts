import { describe, expect, it } from "vitest";
import { matches, parseCondition } from "../src/lib/conditions";

const rec = { category: "Beverage", weeks_cover: 5.2, flags: ["R2"], action: "reorder", qty: 500 };
const hit = (s: string) => matches(parseCondition(s)!, rec);

describe("conditions", () => {
  it("evaluates numeric, text and flag clauses with AND", () => {
    expect(hit("category == beverage AND weeks_cover < 8")).toBe(true);
    expect(hit("category == Beverage AND weeks_cover > 8")).toBe(false);
    expect(hit("flags has R2")).toBe(true);
    expect(hit("flags has R1")).toBe(false);
    expect(hit("action != pause")).toBe(true);
  });
  it("rejects unknown fields, bad ops and non-numbers", () => {
    for (const s of ["colour == red", "weeks_cover has 3", "category > x", "weeks_cover < lots", "flags has R9", "", "just words"])
      expect(parseCondition(s)).toBeNull();
  });
});
