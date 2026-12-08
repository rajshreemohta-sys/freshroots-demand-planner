import { db } from "@/lib/db";
import type { Run } from "@/lib/queries";
import { fmtTime } from "@/lib/status";
import { Card, Chip, PageTitle } from "@/components/ui";
import { RunNow } from "@/components/run-now";

export const dynamic = "force-dynamic";

export default async function Runs() {
  const runs = (await db()`select * from runs order by id desc limit 50`) as unknown as Run[];
  return (
    <>
      <PageTitle title="Runs" sub="Every run, with validation errors when one fails. Scheduled Mon and Thu 05:00 IST." right={<RunNow />} />
      {runs.length === 0 && <Card><p className="py-10 text-center text-neutral-500">No runs yet.</p></Card>}
      <div className="space-y-3">
        {runs.map((r) => {
          const s = r.summary as Record<string, number | boolean | string | null> | null;
          return (
            <Card key={r.id} className="!p-5">
              <div className="flex flex-wrap items-center gap-3">
                <b>#{r.id}</b>
                <span className="text-sm">{fmtTime(r.started_at)}</span>
                <span className="text-xs text-neutral-500">{r.trigger}</span>
                <Chip status={r.status === "done" ? "ok" : r.status === "failed" ? "stockout" : "exception"} text={r.status} />
                {r.festival_active && <Chip status="exception" text="Festival uplift" />}
                {s && <span className="text-sm text-neutral-600">{s.routine as number} routine · {s.exceptions as number} exceptions · {s.ok as number} OK{s.gemini === false ? " · Gemini unavailable, rule text used" : ""}</span>}
              </div>
              {r.error && <pre className="mt-3 whitespace-pre-wrap rounded-[14px] bg-[#FFD8BE] p-4 text-sm">{r.error}</pre>}
            </Card>
          );
        })}
      </div>
    </>
  );
}
