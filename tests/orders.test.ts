import { describe, expect, it } from "vitest";
import { idsToSupersede, inTransitFromApproved, openOrdersOf, type OrderRow } from "../src/lib/orders";

const rows: OrderRow[] = [
  { sku_id: "SKU001", status: "raghav_approved", final_qty: 750 },
  { sku_id: "SKU001", status: "proc_approved", final_qty: 100 },
  { sku_id: "SKU002", status: "po_created", final_qty: 200 },
  { sku_id: "SKU003", status: "received", final_qty: 300 },
  { sku_id: "SKU004", status: "declined", final_qty: 0 },
  { sku_id: "SKU005", status: "raghav_approved", final_qty: 0 },
  { sku_id: "SKU006", status: "pending", final_qty: null },
];

describe("orders", () => {
  it("in transit = approved by Raghav or procurement, not received, qty > 0", () => {
    expect(inTransitFromApproved(rows)).toEqual({ SKU001: 850 });
  });
  it("open orders also include Zoho draft POs, never received/declined/pending/zero", () => {
    expect(openOrdersOf(rows)).toEqual({ SKU001: 850, SKU002: 200 });
  });
  it("a pause acknowledgement (qty 0) is not an order", () => {
    expect(inTransitFromApproved([{ sku_id: "SKU006", status: "raghav_approved", final_qty: 0 }])).toEqual({});
  });
});

describe("superseding", () => {
  const pending = [
    { id: 1, sku_id: "SKU001", run_id: 3 },
    { id: 2, sku_id: "SKU002", run_id: 3 },
    { id: 3, sku_id: "SKU001", run_id: 4 },
    { id: 4, sku_id: "SKU009", run_id: 2 },
  ];
  it("older pending recs for SKUs in the new run are superseded; the new run's own are kept", () => {
    expect(idsToSupersede(pending, 4, ["SKU001", "SKU002"])).toEqual([1, 2]);
  });
  it("SKUs the new run does not cover are left alone", () => {
    expect(idsToSupersede(pending, 4, ["SKU001"])).toEqual([1]);
  });
});
