// TEST DB ONLY: reset → run → approve SKU001 (as the Review queue does) → Run now → print the review queue.
import { readFileSync } from "node:fs";
const url = readFileSync(".env.test", "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1];
const prod = readFileSync(".env.local", "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1];
if (!url || new URL(url).host === new URL(prod!).host) throw new Error("refusing: needs a separate test DB in .env.test");
process.env.DATABASE_URL = url;
process.loadEnvFile(".env.local");
const { execSync } = await import("node:child_process");
const { db } = await import("../src/lib/db.ts");
const { runPipeline } = await import("../src/lib/pipeline.ts");
const sql = db();

await sql`truncate decisions, recommendations, runs, custom_rules, baseline restart identity cascade`;
execSync("node db/seed.ts", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url } });
const first = await runPipeline("manual");
const [rec] = await sql`select id, qty from recommendations where run_id = ${first.id} and sku_id = 'SKU001'`;
await sql`update recommendations set status = 'raghav_approved', final_qty = ${rec.qty} where id = ${rec.id}`;
await sql`insert into decisions (rec_id, sku_id, decision, qty_before, qty_after, role) values (${rec.id}, 'SKU001', 'approve', ${rec.qty}, ${rec.qty}, 'Raghav')`;
console.log(`Run #${first.id}: approved SKU001 for ${rec.qty}`);
const second = await runPipeline("manual");
console.log(`Run #${second.id}: ${JSON.stringify((second as { summary?: unknown }).summary)}`);
const q = await sql`select * from recommendations where run_id = ${second.id} and status = 'pending' order by (kind = 'exception') desc, sku_id`;
console.log(`\nREVIEW QUEUE (${q.length} pending)`);
for (const x of q) console.log(`- ${x.sku_id} ${x.sku_name.replace("Freshroots ", "")} [${x.kind}] ${x.action === "reorder" ? `Reorder ${x.qty}` : x.action === "pause" ? "Acknowledge pause" : x.action}  · cover ${x.weeks_cover.toFixed(1)} wks · in transit ${x.in_transit}\n    ${x.reason}`);
const [s1] = await sql`select flags, action, qty, in_transit, weeks_cover, status from recommendations where run_id = ${second.id} and sku_id = 'SKU001'`;
console.log(`\nSKU001 in run #${second.id}: flags ${s1.flags.join("+")}, action ${s1.action}, qty ${s1.qty}, in transit ${s1.in_transit}, cover ${s1.weeks_cover.toFixed(2)} wks, status ${s1.status} (not in the queue)`);
export {};
