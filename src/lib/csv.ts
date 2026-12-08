export type TableKey = "sku_master" | "distributor_master" | "weekly_sales" | "current_inventory" | "calendar";
export type Col = { csv: string; db: string; t: "text" | "num" | "bool" };
export type Row = Record<string, string | number | boolean | null>;

export const TABLES: Record<TableKey, { db: string; cols: Col[] }> = {
  sku_master: {
    db: "skus",
    cols: [
      { csv: "SKU_ID", db: "sku_id", t: "text" },
      { csv: "SKU_Name", db: "name", t: "text" },
      { csv: "Category", db: "category", t: "text" },
      { csv: "Perishability", db: "perishability", t: "text" },
      { csv: "Standard_Reorder_Qty", db: "std_qty", t: "num" },
      { csv: "Unit_of_Measure", db: "uom", t: "text" },
      { csv: "Distributor_ID", db: "distributor_id", t: "text" },
    ],
  },
  distributor_master: {
    db: "distributors",
    cols: [
      { csv: "Distributor_ID", db: "distributor_id", t: "text" },
      { csv: "Distributor_Name", db: "name", t: "text" },
      { csv: "Region", db: "region", t: "text" },
      { csv: "Status", db: "status", t: "text" },
    ],
  },
  weekly_sales: {
    db: "weekly_sales",
    cols: [
      { csv: "SKU_ID", db: "sku_id", t: "text" },
      { csv: "Week", db: "week", t: "text" },
      { csv: "Units_Sold", db: "units", t: "num" },
    ],
  },
  current_inventory: {
    db: "inventory",
    cols: [
      { csv: "SKU_ID", db: "sku_id", t: "text" },
      { csv: "Location", db: "location", t: "text" },
      { csv: "Units_On_Hand", db: "units", t: "num" },
      { csv: "As_Of_Date", db: "as_of", t: "text" },
    ],
  },
  calendar: {
    db: "calendar",
    cols: [
      { csv: "Year", db: "year", t: "num" },
      { csv: "Month", db: "month", t: "num" },
      { csv: "Year_Month", db: "year_month", t: "text" },
      { csv: "Is_Festival_Month", db: "is_festival", t: "bool" },
    ],
  },
};

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); f = ""; rows.push(row); row = [];
    } else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

export function detectTable(filename: string, header: string[]): TableKey | undefined {
  const keys = Object.keys(TABLES) as TableKey[];
  const byName = keys.find((k) => filename.toLowerCase().includes(k));
  if (byName) return byName;
  return keys.find((k) => TABLES[k].cols.every((c) => header.includes(c.csv)));
}

export function parseTable(key: TableKey, text: string): { rows: Row[]; error?: string } {
  const [head = [], ...body] = parseCsv(text);
  const h = head.map((x) => x.trim());
  const cols = TABLES[key].cols;
  const missing = cols.filter((c) => !h.includes(c.csv)).map((c) => c.csv);
  if (missing.length) return { rows: [], error: `${key}: missing required columns ${missing.join(", ")}` };
  const rows = body.map((r) => {
    const o: Row = {};
    for (const c of cols) {
      const v = (r[h.indexOf(c.csv)] ?? "").trim();
      if (c.t === "text") o[c.db] = v === "" ? null : v;
      else if (c.t === "num") o[c.db] = v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
      else o[c.db] = /^true$/i.test(v) ? true : /^false$/i.test(v) ? false : null;
    }
    return o;
  });
  return { rows };
}
