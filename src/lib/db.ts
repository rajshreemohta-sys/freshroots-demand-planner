import { neon } from "@neondatabase/serverless";
import { TABLES, type Row, type TableKey } from "./csv.ts";
import type { Dataset } from "./validate.ts";

export const db = () => neon(process.env.DATABASE_URL!);

const CAST = { text: "text[]", num: "float8[]", bool: "boolean[]" } as const;

export async function replaceTable(key: TableKey, rows: Row[]) {
  const { db: table, cols } = TABLES[key];
  const q = `with d as (delete from ${table}) insert into ${table} (${cols.map((c) => c.db).join(",")}) select * from unnest(${cols.map((c, i) => `$${i + 1}::${CAST[c.t]}`).join(",")})`;
  await db().query(q, cols.map((c) => rows.map((r) => r[c.db])));
}

export async function loadDataset(): Promise<Dataset> {
  const sql = db();
  const [skus, distributors, weekly_sales, inventory, calendar] = await Promise.all([
    sql`select * from skus order by sku_id`,
    sql`select * from distributors order by distributor_id`,
    sql`select * from weekly_sales`,
    sql`select * from inventory`,
    sql`select * from calendar`,
  ]);
  return { skus, distributors, weekly_sales, inventory, calendar } as Dataset;
}
