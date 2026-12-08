export type OrderRow = { sku_id: string; status: string; final_qty: number | null };
export type PendingRow = { id: number; sku_id: string; run_id: number };

const sum = (rows: OrderRow[], statuses: string[]) => {
  const out: Record<string, number> = {};
  for (const r of rows) if (statuses.includes(r.status) && (r.final_qty ?? 0) > 0) out[r.sku_id] = (out[r.sku_id] ?? 0) + (r.final_qty as number);
  return out;
};

// Zoho off: orders approved by Raghav or procurement and not yet received count as in transit
export const inTransitFromApproved = (rows: OrderRow[]) => sum(rows, ["raghav_approved", "proc_approved"]);
// Any open order (also a Zoho draft PO). Used to stop R1 from stacking another reorder.
export const openOrdersOf = (rows: OrderRow[]) => sum(rows, ["raghav_approved", "proc_approved", "po_created"]);
// Older pending recs for SKUs covered by a new run are superseded
export const idsToSupersede = (pending: PendingRow[], newRunId: number, skuIds: string[]) =>
  pending.filter((p) => p.run_id !== newRunId && skuIds.includes(p.sku_id)).map((p) => p.id);

export type PrevRec = { action: string; status: string } | undefined;
/** A pause Raghav acknowledged stays acknowledged while the SKU is still a routine overstock pause. Any change re-asks. */
export const carriesPause = (prev: PrevRec, next: { action: string; kind: string }) =>
  next.action === "pause" && next.kind === "routine" && prev?.action === "pause" && prev.status === "raghav_approved";
