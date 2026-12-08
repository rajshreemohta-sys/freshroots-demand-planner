import { TABLES, type Row, type TableKey } from "./csv.ts";

export type Dataset = Record<"skus" | "distributors" | "weekly_sales" | "inventory" | "calendar", Row[]>;

const WEEK = /^\d{4}-W\d{2}$/;
const eg = (xs: string[]) => xs.slice(0, 3).join("; ") + (xs.length > 3 ? `; +${xs.length - 3} more` : "");

export function validate(ds: Dataset): string[] {
  const errs: string[] = [];
  for (const [file, t] of Object.entries(TABLES) as [TableKey, (typeof TABLES)[TableKey]][]) {
    const rows = ds[t.db as keyof Dataset];
    if (!rows.length) { errs.push(`${file}: no data`); continue; }
    for (const c of t.cols) {
      const blank = rows.filter((r) => r[c.db] === null || r[c.db] === undefined);
      if (blank.length) errs.push(`${file}: ${blank.length} blank or invalid ${c.csv} (e.g. ${eg(blank.map((r) => String(r[t.cols[0].db] ?? "?")))})`);
      if (c.t === "num") {
        const neg = rows.filter((r) => typeof r[c.db] === "number" && (r[c.db] as number) < 0);
        if (neg.length) errs.push(`${file}: ${neg.length} negative ${c.csv} (e.g. ${eg(neg.map((r) => `${r[t.cols[0].db]}=${r[c.db]}`))})`);
      }
    }
  }
  const known = new Set(ds.skus.map((r) => r.sku_id as string));
  for (const [file, rows] of [["weekly_sales", ds.weekly_sales], ["current_inventory", ds.inventory]] as const) {
    const unk = [...new Set(rows.map((r) => r.sku_id as string).filter((s) => s && !known.has(s)))];
    if (unk.length) errs.push(`${file}: SKU_IDs not in sku_master: ${eg(unk)}`);
  }
  const badP = ds.skus.filter((r) => r.perishability && !["Low", "High"].includes(r.perishability as string));
  if (badP.length) errs.push(`sku_master: Perishability must be Low or High (e.g. ${eg(badP.map((r) => String(r.sku_id)))})`);
  const badW = ds.weekly_sales.filter((r) => r.week && !WEEK.test(r.week as string));
  if (badW.length) errs.push(`weekly_sales: Week must look like 2026-W27 (e.g. ${eg(badW.map((r) => String(r.week)))})`);

  const inv = new Set(ds.inventory.map((r) => r.sku_id as string));
  const noInv = [...known].filter((s) => !inv.has(s));
  if (noInv.length) errs.push(`current_inventory: no row for ${eg(noInv)}`);
  return errs;
}
