import { db } from "./db.ts";

export type Rec = {
  id: number; run_id: number; sku_id: string; sku_name: string; latest_week: string; history_weeks: number;
  on_hand: number; in_transit: number; avg4: number; avg12: number; demand: number; weeks_cover: number;
  flags: string[]; action: string; qty: number; kind: string; exception_reasons: string[]; reason: string | null;
  status: string; final_qty: number | null; zoho_po_id: string | null;
};
export type Run = { id: number; started_at: string; finished_at: string | null; trigger: string; status: string; error: string | null; festival_active: boolean; summary: Record<string, unknown> | null };

export async function lastRun(onlyDone = false) {
  const rows = onlyDone ? await db()`select * from runs where status = 'done' order by id desc limit 1` : await db()`select * from runs order by id desc limit 1`;
  return (rows[0] as Run | undefined) ?? null;
}
export const recsOfRun = async (id: number) => (await db()`select * from recommendations where run_id = ${id} order by sku_id`) as unknown as Rec[];
export const recsByStatus = async (status: string) => (await db()`select * from recommendations where status = ${status} order by (kind = 'exception') desc, sku_id`) as unknown as Rec[];
