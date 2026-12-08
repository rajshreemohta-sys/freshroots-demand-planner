import { db } from "@/lib/db";
import { createDraftPOs, zohoConnected } from "@/lib/zoho";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const b = await req.json();
  if (b.role !== "Procurement") return Response.json({ error: "Switch to the Procurement role to approve" }, { status: 403 });
  const ids: number[] = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : [];
  if (!ids.length) return Response.json({ error: "No items selected" }, { status: 400 });
  const sql = db();
  const recs = await sql`select id, sku_id, final_qty from recommendations where id = any(${ids}) and status = 'raghav_approved' and coalesce(final_qty, 0) > 0`;
  const log = (r: Record<string, any>) =>
    sql`insert into decisions (rec_id, sku_id, decision, qty_before, qty_after, role) values (${r.id}, ${r.sku_id}, 'procurement_approve', ${r.final_qty}, ${r.final_qty}, 'Procurement')`;

  if (!zohoConnected()) {
    for (const r of recs) { await sql`update recommendations set status = 'proc_approved' where id = ${r.id}`; await log(r); }
    return Response.json({ updated: recs.length, zoho: "not_connected" });
  }
  const results = await createDraftPOs(recs.map((r) => r.id as number));
  let created = 0;
  for (const g of results) {
    if (!g.po_id) continue;
    for (const r of recs.filter((x) => g.rec_ids.includes(x.id as number))) {
      await sql`update recommendations set status = 'po_created', zoho_po_id = ${g.po_id} where id = ${r.id}`;
      await log(r);
      created++;
    }
  }
  const failed = results.filter((g) => g.error).map((g) => `${g.vendor}: ${g.error}`);
  return Response.json({ updated: created, zoho: "connected", failed }, { status: failed.length && !created ? 502 : 200 });
}
