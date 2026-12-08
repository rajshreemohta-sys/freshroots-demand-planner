import { describe, expect, it } from "vitest";
import { buildPo, sumInTransit } from "../src/lib/zoho";

describe("zoho helpers", () => {
  it("sums open quantity per SKU across POs, net of received", () => {
    const pos = [
      { line_items: [{ item_id: "i1", quantity: 100 }, { item_id: "i2", quantity: 50, quantity_received: 20 }] },
      { line_items: [{ item_id: "i1", quantity: 40 }, { item_id: "i3", quantity: 10, quantity_received: 10 }, { item_id: "unknown", quantity: 5 }] },
    ];
    expect(sumInTransit(pos, { i1: "SKU1", i2: "SKU2", i3: "SKU3" })).toEqual({ SKU1: 140, SKU2: 30 });
  });
  it("builds a draft PO payload with no status override", () => {
    const po = buildPo("v1", [{ item_id: "i1", quantity: 5 }], "2026-11-06", "Run 4");
    expect(po).toMatchObject({ vendor_id: "v1", reference_number: "Run 4", line_items: [{ item_id: "i1", quantity: 5 }] });
    expect("status" in po).toBe(false);
  });
});
