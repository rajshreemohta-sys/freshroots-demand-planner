import Link from "next/link";
import { getOverview, timeAgo } from "@/lib/overview";
import { COLORS, actionText, fmtTime } from "@/lib/status";
import { Card } from "@/components/ui";
import { RunNow } from "@/components/run-now";
import { SceneHero } from "@/components/overview/scene-hero";
import { CoverRing } from "@/components/overview/cover-ring";
import { Item, Stagger } from "@/components/overview/reveal";

export const dynamic = "force-dynamic";

const card = "rounded-[20px] p-6 shadow-[0_8px_30px_rgba(31,31,31,0.06)]";
const dark = "inline-flex items-center rounded-full bg-[#1F1F1F] px-6 py-3 text-sm font-bold text-white transition hover:bg-black";

export default async function Overview() {
  const o = await getOverview();
  const stock = o.skus.filter((s) => s.state === "stockout").length;
  const over = o.skus.filter((s) => s.state === "overstock").length;
  const stages = [
    { name: "Raghav", n: o.pipeline.raghav, note: "awaiting your review", bg: COLORS.exception, href: "/review" },
    { name: "Procurement", n: o.pipeline.procurement, note: "approved, awaiting procurement", bg: COLORS.stockout, href: "/procurement" },
    { name: "Zoho", n: o.pipeline.zoho, note: o.pipeline.zohoOn ? `${o.pipeline.zohoPoCount} draft POs created` : "approved · Zoho not connected, use CSV export", bg: COLORS.ok, href: "/procurement" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="flex flex-col justify-between md:col-span-2" bg="#FFF1B8">
          <div>
            <p className="text-2xl font-extrabold tracking-tight">{o.greeting}, Raghav</p>
            {o.pending > 0 ? (
              <>
                <p className="mt-6 text-[7rem] font-extrabold leading-[0.85] tracking-tighter">{o.pending}</p>
                <p className="mt-3 text-xl font-bold leading-snug">{o.pending === 1 ? "SKU needs" : "SKUs need"} you before {o.nextRunDay}&rsquo;s order</p>
              </>
            ) : (
              <p className="mt-6 text-3xl font-extrabold leading-tight">You&rsquo;re all caught up. Nothing needs you before {o.nextRunDay}&rsquo;s order.</p>
            )}
            <Link href="/review" className={`${dark} mt-6`}>Start review →</Link>
          </div>
          <div className="mt-8 space-y-3">
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full px-3 py-1" style={{ background: COLORS.stockout }}>{stock} stockout risk</span>
              <span className="rounded-full px-3 py-1" style={{ background: COLORS.overstock }}>{over} overstock</span>
              <span className="rounded-full bg-white/70 px-3 py-1">{o.skus.filter((s) => s.exception).length} exceptions</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-neutral-700">Last run {fmtTime(o.lastRunAt)}{o.lastRunStatus === "failed" ? " · failed" : ""}</p>
              <RunNow />
            </div>
          </div>
        </Card>
        <Card className="!p-2 md:col-span-3 md:h-[500px]" delay={0.1}>
          {o.skus.length ? <SceneHero data={o} /> : <p className="grid h-full place-items-center text-neutral-500">No data yet. Press Run now to generate the first run.</p>}
        </Card>
      </div>

      <section>
        <h2 className="mb-3 text-2xl font-extrabold tracking-tight">Today&rsquo;s queue</h2>
        {o.queue.length === 0 ? (
          <div className={`${card} bg-white text-neutral-600`}>The queue is clear.</div>
        ) : (
          <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {o.queue.map((q) => (
              <Item key={q.sku_id} className={`${card} flex flex-col gap-3 bg-white`}>
                <div className="flex items-center gap-3">
                  <CoverRing cover={q.cover} max={q.max} state={q.state} />
                  <div className="min-w-0">
                    <p className="text-xs text-neutral-500">{q.sku_id}{q.exception ? " · exception" : ""}</p>
                    <p className="font-extrabold leading-tight">{q.name}</p>
                    <p className="mt-1 text-xs font-semibold" style={{ background: q.state === "stockout" ? COLORS.stockout : q.state === "overstock" ? COLORS.overstock : COLORS.ok, display: "inline-block", borderRadius: 999, padding: "2px 10px" }}>{actionText(q)}</p>
                  </div>
                </div>
                <p className="line-clamp-2 text-xs text-neutral-600">{q.reason}</p>
                <Link href={`/review#sku-${q.sku_id}`} className="mt-auto inline-flex justify-center rounded-full bg-[#F7F4EF] px-4 py-2 text-sm font-bold transition hover:bg-[#EFE9DF]">Review →</Link>
              </Item>
            ))}
          </Stagger>
        )}
      </section>

      <Stagger className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {stages.flatMap((s, i) => [
          <Item key={s.name} className={`${card}`} bg={s.bg}>
            <Link href={s.href} className="block">
              <p className="text-sm font-bold">{s.name}</p>
              <p className="text-6xl font-extrabold leading-none">{s.n}</p>
              <p className="mt-2 text-xs">{s.note}</p>
            </Link>
          </Item>,
          i < 2 ? <Item key={`a${i}`} className="hidden items-center text-2xl font-bold text-neutral-400 md:flex">→</Item> : null,
        ])}
      </Stagger>

      <Stagger>
        <Item className={`${card}`} bg={o.festival.active ? COLORS.exception : "#D6EAF8"}>
          <p className="text-xs font-bold uppercase tracking-wide">Festival calendar</p>
          <p className="mt-1 text-lg font-extrabold">{o.festival.label}</p>
        </Item>
      </Stagger>

      <Stagger className="grid gap-4 md:grid-cols-3">
        {[
          ["Data prep", "2 days → 0", "no more SAP-to-Excel pulls"],
          ["Runs", "monthly → twice a week", "Mon & Thu, 05:00 IST"],
          ["Last decision", timeAgo(o.lastDecisionAt), "by Raghav or procurement"],
        ].map(([k, v, n]) => (
          <Item key={k} className={`${card} bg-white`}>
            <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">{k}</p>
            <p className="mt-1 text-3xl font-extrabold leading-tight">{v}</p>
            <p className="mt-1 text-xs text-neutral-500">{n}</p>
          </Item>
        ))}
      </Stagger>
    </div>
  );
}
