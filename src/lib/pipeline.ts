import { db, loadDataset } from "./db.ts";
import { runEngine, type Result } from "./engine.ts";
import { validate } from "./validate.ts";
import { explainFlagged } from "./gemini.ts";
import { matches, parseCondition } from "./conditions.ts";
import { zohoConnected, zohoInTransit } from "./zoho.ts";
import { carriesPause, idsToSupersede, inTransitFromApproved, openOrdersOf, type OrderRow, type PendingRow, type PrevRec } from "./orders.ts";

export async function loadRules() {
  const rows = await db()`select key, value from rules`;
  return Object.fromEntries(rows.map((r) => [r.key as string, r.value as number]));
}

export async function approvedOrders(): Promise<OrderRow[]> {
  return (await db()`select sku_id, status, final_qty::float8 as final_qty from recommendations where status in ('raghav_approved', 'proc_approved', 'po_created')`) as unknown as OrderRow[];
}

export async function runPipeline(trigger: "manual" | "cron") {
  const sql = db();
  const [{ id }] = await sql`insert into runs (trigger) values (${trigger}) returning id`;
  const fail = async (errors: string[]) => {
    await sql`update runs set status = 'failed', error = ${errors.join("\n")}, finished_at = now() where id = ${id}`;
    return { id: id as number, status: "failed" as const, errors };
  };
  try {
    const [ds, rules] = await Promise.all([loadDataset(), loadRules()]);
    const errs = validate(ds);
    if (errs.length) return await fail(errs);

    const orders = await approvedOrders();
    let zohoNote: string | null = null;
    const inTransit = zohoConnected()
      ? await zohoInTransit().catch((e: Error) => { zohoNote = `In-transit unavailable, used 0: ${e.message}`; return {} as Record<string, number>; })
      : inTransitFromApproved(orders);
    const custom = (await sql`select title, logic from custom_rules where status = 'accepted'`)
      .map((c) => ({ title: c.title as string, cond: parseCondition(c.logic as string) }))
      .filter((c) => c.cond);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const { results, festival } = runEngine({
      skus: ds.skus, sales: ds.weekly_sales, inventory: ds.inventory, calendar: ds.calendar, inTransit, openOrders: openOrdersOf(orders), rules, today,
      customMatch: (r: Result) => {
        const hit = custom.find((c) => matches(c.cond!, { ...r, perishability: r.perishable ? "High" : "Low" }));
        return hit ? `custom rule: ${hit.title}` : null;
      },
    });

    const flagged = results.filter((r) => r.action !== "ok" || r.kind === "exception");
    const ex = await explainFlagged(flagged, festival, rules);
    const prevRows = await sql`select distinct on (sku_id) sku_id, action, status, run_id from recommendations
      where run_id <> ${id} and status <> 'superseded' order by sku_id, id desc`;
    const prev = new Map(prevRows.map((p) => [p.sku_id as string, p as { action: string; status: string; run_id: number }]));
    let carried = 0;
    await Promise.all(results.map(async (r) => {
      const p = prev.get(r.sku_id);
      const carry = carriesPause(p as PrevRec, r);
      const [row] = await sql`insert into recommendations
        (run_id, sku_id, sku_name, latest_week, history_weeks, on_hand, in_transit, avg4, avg12, demand, weeks_cover, flags, action, qty, kind, exception_reasons, reason, status, final_qty)
        values (${id}, ${r.sku_id}, ${r.sku_name}, ${r.latest_week}, ${r.history_weeks}, ${r.on_hand}, ${r.in_transit}, ${r.avg4}, ${r.avg12}, ${r.demand}, ${r.weeks_cover}, ${r.flags}, ${r.action}, ${r.qty}, ${r.kind}, ${r.exception_reasons}, ${ex.reasons[r.sku_id] ?? null},
          ${carry ? "raghav_approved" : r.kind === "ok" ? "none" : "pending"}, ${carry ? 0 : null}) returning id`;
      if (carry) {
        carried++;
        await sql`insert into decisions (rec_id, sku_id, decision, qty_before, qty_after, reason, role)
          values (${row.id}, ${r.sku_id}, 'carry_forward', 0, 0, ${`Pause acknowledged in run #${p!.run_id} still applies: still overstock`}, 'System')`;
      }
    }));
    const stale = idsToSupersede((await sql`select id, sku_id, run_id from recommendations where status = 'pending'`) as unknown as PendingRow[], id as number, results.map((r) => r.sku_id));
    if (stale.length) await sql`update recommendations set status = 'superseded' where id = any(${stale})`;

    const summary = {
      stockout: results.filter((r) => r.flags.includes("R2")).length,
      overstock: results.filter((r) => r.flags.includes("R3")).length,
      exceptions: results.filter((r) => r.kind === "exception").length,
      routine: results.filter((r) => r.kind === "routine").length,
      ok: results.filter((r) => r.kind === "ok").length,
      carried_pauses: carried,
      gemini: ex.gemini, gemini_note: ex.error ?? null, zoho_note: zohoNote,
    };
    await sql`update runs set status = 'done', finished_at = now(), festival_active = ${festival}, summary = ${JSON.stringify(summary)}::jsonb where id = ${id}`;
    return { id: id as number, status: "done" as const, summary };
  } catch (e) {
    return await fail([(e as Error).message]);
  }
}
