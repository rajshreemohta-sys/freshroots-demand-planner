import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function GET() {
  const rows = await db()`select r.run_id, r.sku_id, r.sku_name, r.final_qty, s.uom, s.distributor_id, d.name as vendor
    from recommendations r left join skus s on s.sku_id = r.sku_id left join distributors d on d.distributor_id = s.distributor_id
    where r.status in ('raghav_approved', 'proc_approved', 'po_created') and coalesce(r.final_qty, 0) > 0 order by d.name, r.sku_id`;
  const head = ["Supplier", "Demand_From", "Distributor_ID", "SKU_ID", "SKU_Name", "Quantity", "Unit_of_Measure", "Run_ID"];
  const body = rows.map((r) => ["Default supplier (assumed)", r.vendor, r.distributor_id, r.sku_id, r.sku_name, r.final_qty, r.uom, r.run_id].map(q).join(","));
  return new Response([head.join(","), ...body].join("\n"), { headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="po-drafts.csv"' } });
}
