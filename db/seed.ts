import { readFileSync, readdirSync } from "node:fs";
import { detectTable, parseCsv, parseTable } from "../src/lib/csv.ts";
import { loadDataset, replaceTable } from "../src/lib/db.ts";
import { validate } from "../src/lib/validate.ts";

process.loadEnvFile(".env.local");
const dir = "data/seed";
for (const f of readdirSync(dir).filter((f) => f.endsWith(".csv"))) {
  const text = readFileSync(`${dir}/${f}`, "utf8");
  const key = detectTable(f, (parseCsv(text)[0] ?? []).map((x) => x.trim()));
  if (!key) { console.log("skip", f); continue; }
  const { rows, error } = parseTable(key, text);
  if (error) throw new Error(error);
  await replaceTable(key, rows);
  console.log(`seeded ${key}: ${rows.length} rows`);
}
const errs = validate(await loadDataset());
console.log(errs.length ? "VALIDATION:\n" + errs.join("\n") : "validation passed");
