import { db } from "@/lib/db";
import { editGuard } from "@/lib/guard";

export const dynamic = "force-dynamic";
const err = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json();
  const ids: number[] = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : [];
  const reason = typeof b.reason === "string" ? b.reason.trim() : "";
  if (b.role !== "Raghav") return err("Switch to the Raghav role to review items", 403);
  if (!ids.length) return err("No items selected");
  if (!["approve", "edit", "decline"].includes(b.decision)) return err("Unknown decision");
  if (b.decision !== "approve" && !reason) return err("A reason is required for edits and declines");
  const qty = Number(b.qty);
  if (b.decision === "edit" && (!Number.isInteger(qty) || qty < 0)) return err("Quantity must be a whole number, 0 or more");

  const sql = db();
  const recs = await sql`select id, sku_id, qty from recommendations where id = any(${ids}) and status = 'pending'`;
  if (b.decision === "edit" && !b.confirm) {
    const warn = recs.map((r) => editGuard(r.qty as number, qty)).find(Boolean);
    if (warn) return Response.json({ error: `${warn} Confirm to continue.`, needsConfirm: true }, { status: 409 });
  }
  for (const r of recs) {
    const after = b.decision === "decline" ? 0 : b.decision === "edit" ? qty : r.qty;
    const status = b.decision === "decline" ? "declined" : "raghav_approved";
    await sql`update recommendations set status = ${status}, final_qty = ${after} where id = ${r.id}`;
    await sql`insert into decisions (rec_id, sku_id, decision, qty_before, qty_after, reason, role) values (${r.id}, ${r.sku_id}, ${b.decision}, ${r.qty}, ${after}, ${reason || null}, 'Raghav')`;
  }
  return Response.json({ updated: recs.length });
}
