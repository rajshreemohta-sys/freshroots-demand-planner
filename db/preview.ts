import { db, loadDataset } from "../src/lib/db.ts";
import { runEngine } from "../src/lib/engine.ts";

process.loadEnvFile(".env.local");
const ds = await loadDataset();
const rules = Object.fromEntries((await db()`select key, value from rules`).map((r) => [r.key, r.value as number]));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const { results, festival } = runEngine({ skus: ds.skus, sales: ds.weekly_sales, inventory: ds.inventory, calendar: ds.calendar, inTransit: {}, rules, today });
console.log(`today ${today} (IST) · festival uplift ${festival ? "ACTIVE" : "off"}`);
const f = (n: number, d = 1) => Number(n.toFixed(d));
console.table(results.map((r) => ({
  sku: r.sku_id, name: r.sku_name.replace("Freshroots ", ""), perish: r.perishable ? "High" : "Low", wks: r.history_weeks,
  on_hand: r.on_hand, avg4: f(r.avg4), avg12: f(r.avg12), demand: f(r.demand), cover: f(r.weeks_cover),
  flags: r.flags.join("+") || "-", action: r.action, qty: r.qty, kind: r.kind,
})));
for (const r of results.filter((x) => x.exception_reasons.length)) console.log(`${r.sku_id} exception: ${r.exception_reasons.join("; ")}`);
