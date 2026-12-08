import { db } from "@/lib/db";
import { Card, PageTitle, btnLight } from "@/components/ui";
import { ReceiveButton } from "@/components/receive-button";
import { ProcurementList } from "@/components/procurement-list";
import type { Rec } from "@/lib/queries";

export const dynamic = "force-dynamic";

const q = (status: string) => db()`select r.*, d.name as vendor, s.uom from recommendations r
  left join skus s on s.sku_id = r.sku_id left join distributors d on d.distributor_id = s.distributor_id
  where r.status = ${status} and coalesce(r.final_qty, 0) > 0 order by d.name, r.sku_id`;

export default async function Procurement() {
  const [waiting, a1, a2] = await Promise.all([q("raghav_approved"), q("proc_approved"), q("po_created")]);
  const approved = [...a2, ...a1];
  const [{ c: paused }] = await db()`select count(*)::int c from recommendations where status = 'raghav_approved' and coalesce(final_qty, 0) = 0`;
  return (
    <>
      <PageTitle title="Procurement" sub="Orders Raghav has approved, waiting for you"
        right={<a className={btnLight} href="/api/procurement/export">Export PO drafts CSV</a>} />
      {waiting.length ? <ProcurementList items={waiting as unknown as (Rec & { vendor: string | null; uom: string | null })[]} /> : <Card><p className="py-10 text-center text-neutral-500">No approved orders waiting.</p></Card>}
      {(paused as number) > 0 && <p className="mt-3 text-sm text-neutral-500">{paused as number} pause decision(s) acknowledged by Raghav need no order.</p>}
      {approved.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-extrabold">Approved, not yet received</h2>
          <Card bg="#CDEFD8">
            <ul className="space-y-1 text-sm">
              {approved.map((a) => <li key={a.id as number} className="flex flex-wrap items-center gap-2"><ReceiveButton id={a.id as number} /><b>{a.sku_name as string}</b> · {a.final_qty as number} {a.uom as string} · Default supplier (assumed) · demand from {(a.vendor as string) ?? "—"} · {a.zoho_po_id ? `Zoho draft PO ${a.zoho_po_id as string}` : "approved, no Zoho PO"}</li>)}
            </ul>
          </Card>
        </section>
      )}
    </>
  );
}
