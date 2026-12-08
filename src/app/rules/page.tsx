import { db } from "@/lib/db";
import { fmtTime } from "@/lib/status";
import { Card, PageTitle } from "@/components/ui";
import { RulesEditor } from "@/components/rules-editor";

export const dynamic = "force-dynamic";

const ASSUMPTIONS: [string, string][] = [
  ["Latest week", "The highest Week value per SKU. avg4 and avg12 are weekly averages of the last 4 and 12 weeks."],
  ["Demand", "avg12, multiplied by the festival uplift when the current or next month is a festival month."],
  ["Weeks of cover", "(units on hand across all locations + units in transit) ÷ demand."],
  ["Perishables (High)", "Use the 3 / 4 week limits. Never the 1.5× multiplier. Reorder qty = ceil(4 × demand − on hand − in transit)."],
  ["R1 + R3 together", "Sent to exceptions with no proposed order (qty 0) so Raghav decides."],
  ["History", "A SKU with fewer than the minimum weeks of history never fails a run. It goes to exceptions for Raghav to decide. A run fails only when the data is malformed (missing columns, blanks, negatives, unknown SKU IDs)."],
  ["In transit", "With Zoho connected: quantity on open Zoho POs. With Zoho off: orders approved by Raghav or procurement and not yet marked received, so the same SKU is not ordered twice."],
  ["Supplier", "Supplier is assumed: every order goes to a single \"Default supplier (assumed)\". The distributor in the data is shown as \"Demand from\", not as the supplier."],
  ["Edit guard", "Changing an order to more than 2× or less than 0.5× of the recommendation needs a confirmation."],
  ["Superseded", "When a new run creates a recommendation for a SKU, an older pending one for that SKU is marked superseded and hidden."],
  ["Reasons", "Written by Gemini in plain English. If Gemini is down, the rule text is used instead."],
];

export default async function Rules() {
  const sql = db();
  const [rules, custom, log] = await Promise.all([
    sql`select key, label, value, note from rules order by label`,
    sql`select id, title, logic, evidence, status from custom_rules order by id desc`,
    sql`select d.*, r.sku_name from decisions d join recommendations r on r.id = d.rec_id order by d.created_at desc limit 15`,
  ]);
  return (
    <>
      <PageTitle title="Rules" sub="Thresholds, assumptions and custom rules" />
      <RulesEditor rules={rules as never} custom={custom as never} />
      <Card className="mt-6">
        <h2 className="mb-3 text-xl font-extrabold">Assumptions</h2>
        <dl className="divide-y divide-[#F0EAE0] text-sm">
          {ASSUMPTIONS.map(([k, v]) => <div key={k} className="grid gap-1 py-3 md:grid-cols-[200px_1fr]"><dt className="font-semibold">{k}</dt><dd className="text-neutral-700">{v}</dd></div>)}
        </dl>
      </Card>
      <Card className="mt-6" bg="#D6EAF8">
        <h2 className="mb-3 text-xl font-extrabold">Decision log</h2>
        {log.length === 0 ? <p className="text-sm">No decisions yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr className="text-xs uppercase text-neutral-600"><th className="pb-2">When</th><th>SKU</th><th>Decision</th><th>Qty</th><th>Reason</th><th>By</th></tr></thead>
            <tbody>{log.map((d) => (
              <tr key={d.id as number} className="border-t border-white/70 align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{fmtTime(d.created_at as string)}</td><td className="pr-3">{d.sku_name as string}</td><td className="pr-3">{(d.decision as string).replace("_", " ")}</td>
                <td className="pr-3 whitespace-nowrap">{d.qty_before as number} → {d.qty_after as number}</td><td className="pr-3">{(d.reason as string) ?? "—"}</td><td>{d.role as string}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
