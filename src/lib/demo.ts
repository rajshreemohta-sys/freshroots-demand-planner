import { db, loadDataset, replaceTable } from "./db.ts";
import type { Row, TableKey } from "./csv.ts";
import type { Dataset } from "./validate.ts";

export const DEMO_SKUS = ["SKU016", "SKU017", "SKU018"];
const KEYS: [keyof Dataset, TableKey][] = [
  ["skus", "sku_master"], ["distributors", "distributor_master"], ["weekly_sales", "weekly_sales"],
  ["inventory", "current_inventory"], ["calendar", "calendar"],
];
const wk = (n: number) => `2026-W${String(n).padStart(2, "0")}`;
const sales = (sku_id: string, units: number[]): Row[] => units.map((u, i) => ({ sku_id, week: wk(42 - units.length + 1 + i), units: u }));
const rep = (n: number, v: number) => Array<number>(n).fill(v);
const sku = (sku_id: string, name: string, category: string, std_qty: number, distributor_id: string): Row =>
  ({ sku_id, name, category, perishability: "Low", std_qty, uom: "Units", distributor_id });
const inv = (sku_id: string, units: number): Row => ({ sku_id, location: "Pune Central Warehouse", units, as_of: "2026-10-19" });

const DEMO = {
  skus: [
    sku("SKU016", "Freshroots Cold Brew Launch 250ml", "Beverage", 200, "DIST001"),
    sku("SKU017", "Freshroots Protein Granola 500g", "Snack", 300, "DIST002"),
    sku("SKU018", "Freshroots Trail Mix 250g", "Snack", 150, "DIST003"),
  ],
  weekly_sales: [
    ...sales("SKU016", [40, 55, 70, 85, 100, 120]),
    ...sales("SKU017", [...rep(12, 40), ...rep(4, 70)]),
    ...sales("SKU018", [...rep(15, 50), 150]),
  ],
  inventory: [inv("SKU016", 300), inv("SKU017", 2000), inv("SKU018", 400)],
};

const isDemo = (r: Row) => DEMO_SKUS.includes(r.sku_id as string);

export async function loadDemo() {
  const ds = await loadDataset();
  if (!ds.skus.some(isDemo)) {
    for (const [k] of KEYS) await db()`insert into baseline (table_key, rows) values (${k}, ${JSON.stringify(ds[k])}::jsonb) on conflict (table_key) do update set rows = excluded.rows`;
  }
  await replaceTable("sku_master", [...ds.skus.filter((r) => !isDemo(r)), ...DEMO.skus]);
  await replaceTable("weekly_sales", [...ds.weekly_sales.filter((r) => !isDemo(r)), ...DEMO.weekly_sales]);
  await replaceTable("current_inventory", [...ds.inventory.filter((r) => !isDemo(r)), ...DEMO.inventory]);
}

export async function resetDemo(): Promise<boolean> {
  const ds = await loadDataset();
  if (!ds.skus.some(isDemo)) return false;
  const base = await db()`select table_key, rows from baseline`;
  if (base.length < KEYS.length) return false;
  for (const [k, t] of KEYS) await replaceTable(t, base.find((b) => b.table_key === k)!.rows as Row[]);
  await db()`update recommendations set status = 'superseded' where status = 'pending' and sku_id = any(${DEMO_SKUS})`;
  return true;
}
