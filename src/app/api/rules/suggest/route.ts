import { db } from "@/lib/db";
import { suggestRules } from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const sql = db();
  const rows = await sql`select d.sku_id, d.decision, d.qty_before, d.qty_after, d.reason, r.flags, r.weeks_cover, s.category
    from decisions d join recommendations r on r.id = d.rec_id left join skus s on s.sku_id = d.sku_id
    where d.decision in ('edit', 'decline') and coalesce(d.reason, '') <> '' order by d.created_at desc limit 100`;
  if (rows.length < 3) return Response.json({ suggestions: [], note: "Not enough edit/decline reasons in the decision log yet (need at least 3)." });
  try {
    const found = await suggestRules(rows.map((r) => ({
      sku_id: r.sku_id, category: r.category ?? "", decision: r.decision, qty_before: r.qty_before, qty_after: r.qty_after,
      reason: r.reason, flags: r.flags, weeks_cover: Number((r.weeks_cover as number).toFixed(1)),
    })));
    const saved = [];
    for (const s of found) {
      const [row] = await sql`insert into custom_rules (title, logic, evidence) values (${s.title}, ${s.logic}, ${s.evidence}) returning *`;
      saved.push(row);
    }
    return Response.json({ suggestions: saved });
  } catch (e) {
    return Response.json({ suggestions: [], note: `Gemini unavailable: ${(e as Error).message}` }, { status: 502 });
  }
}
