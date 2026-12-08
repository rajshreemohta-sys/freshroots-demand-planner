import { neon } from "@neondatabase/serverless";
import { readFileSync, readdirSync } from "fs";
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2].replace(/^"|"$/g, ""); }
const sql = neon(process.env.DATABASE_URL);
await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
for (const f of readdirSync("db").filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(f)) continue;
  for (const stmt of readFileSync(`db/${f}`, "utf8").split(/;\s*\n/).filter((s) => s.trim())) await sql.query(stmt);
  await sql`insert into schema_migrations(name) values (${f})`;
  console.log("applied", f);
}
console.log("migrations up to date");
