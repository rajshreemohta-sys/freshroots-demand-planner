import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await req.json();
  if (b.role !== "Procurement") return Response.json({ error: "Switch to the Procurement role to mark received" }, { status: 403 });
  const sql = db();
  const recs = await sql`select id, sku_id, final_qty from recommendations where id = ${Number(b.id)} and status in ('proc_approved', 'po_created')`;
  for (const r of recs) {
    await sql`update recommendations set status = 'received' where id = ${r.id}`;
    await sql`insert into decisions (rec_id, sku_id, decision, qty_before, qty_after, role) values (${r.id}, ${r.sku_id}, 'received', ${r.final_qty}, ${r.final_qty}, 'Procurement')`;
  }
  return Response.json({ updated: recs.length });
}
