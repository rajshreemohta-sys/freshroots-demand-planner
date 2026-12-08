process.loadEnvFile(".env.local");
const { runPipeline } = await import("../src/lib/pipeline.ts");
const { db } = await import("../src/lib/db.ts");
console.log(JSON.stringify(await runPipeline("manual"), null, 1));
const rows = await db()`select sku_id, kind, action, qty, reason from recommendations where run_id = (select max(id) from runs) and kind <> 'ok' order by sku_id`;
for (const r of rows) console.log(`${r.sku_id} [${r.kind}/${r.action} ${r.qty}] ${r.reason}`);
export {};
