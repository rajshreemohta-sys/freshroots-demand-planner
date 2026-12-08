// Rewrites the reasons of the latest successful run with the current wording rules (one Gemini call, rule-text fallback).
process.loadEnvFile(".env.local");
const { db } = await import("../src/lib/db.ts");
const { explainFlagged } = await import("../src/lib/gemini.ts");
const { loadRules } = await import("../src/lib/pipeline.ts");
type Result = import("../src/lib/engine.ts").Result;

const sql = db();
const [run] = await sql`select id, festival_active from runs where status = 'done' order by id desc limit 1`;
if (!run) { console.log("no successful run"); process.exit(0); }
const rows = await sql`select r.*, s.perishability, s.category from recommendations r left join skus s on s.sku_id = r.sku_id
  where r.run_id = ${run.id} and (r.action <> 'ok' or r.kind = 'exception')`;
const flagged: Result[] = rows.map((r) => ({
  sku_id: r.sku_id, sku_name: r.sku_name, perishable: r.perishability === "High", category: r.category ?? "", latest_week: r.latest_week,
  history_weeks: r.history_weeks, on_hand: r.on_hand, in_transit: r.in_transit, avg4: r.avg4, avg12: r.avg12, demand: r.demand,
  weeks_cover: r.weeks_cover, flags: r.flags, action: r.action, qty: r.qty, kind: r.kind, exception_reasons: r.exception_reasons,
}));
const ex = await explainFlagged(flagged, run.festival_active, await loadRules());
for (const f of flagged) await sql`update recommendations set reason = ${ex.reasons[f.sku_id]} where run_id = ${run.id} and sku_id = ${f.sku_id}`;
console.log(`run #${run.id}: ${flagged.length} reasons rewritten (gemini: ${ex.gemini}${ex.error ? `, ${ex.error}` : ""})`);
for (const f of flagged) console.log(`${f.sku_id}${f.perishable ? " (perishable)" : ""}: ${ex.reasons[f.sku_id]}`);
export {};
