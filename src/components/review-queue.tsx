"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { actionText, statusOf } from "@/lib/status";
import type { Rec } from "@/lib/queries";
import { editGuard } from "@/lib/guard";
import { useRole } from "./role";
import { Card, Chip, btnDark, btnLight, input, post } from "./ui";

function Row({ rec, checked, onCheck }: { rec: Rec; checked?: boolean; onCheck?: (v: boolean) => void }) {
  const router = useRouter();
  const { role } = useRole();
  const [mode, setMode] = useState<null | "edit" | "decline">(null);
  const [qty, setQty] = useState(String(rec.qty));
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState<string | null>(null);
  const off = role !== "Raghav" || busy;

  async function send(decision: "approve" | "edit" | "decline", confirm = false) {
    if (decision === "edit" && !confirm) {
      const w = editGuard(rec.qty, Number(qty));
      if (w) { setWarn(w); return; }
    }
    setWarn(null);
    setBusy(true);
    setErr(null);
    try {
      await post("/api/review", { ids: [rec.id], decision, qty: Number(qty), reason, role, confirm });
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div id={`sku-${rec.sku_id}`} className="scroll-mt-24 rounded-[20px] transition-shadow">
    <Card className="!p-5">
      <div className="flex flex-wrap items-start gap-4">
        {onCheck && <input type="checkbox" className="mt-1.5 h-4 w-4" checked={!!checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`Select ${rec.sku_name}`} />}
        <div className="min-w-[220px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <b>{rec.sku_name}</b><span className="text-xs text-neutral-500">{rec.sku_id}</span>
            <Chip status={statusOf(rec)} /><Chip status="ok" text={actionText(rec)} />
          </div>
          <p className="mt-2 text-sm">{rec.reason}</p>
          {rec.exception_reasons.length > 0 && <p className="mt-1 text-xs font-semibold text-neutral-600">Why it needs you: {rec.exception_reasons.join("; ")}</p>}
          <p className="mt-1 text-xs text-neutral-500">
            {rec.on_hand} on hand · {rec.in_transit} in transit · avg4 {rec.avg4.toFixed(1)} · avg12 {rec.avg12.toFixed(1)} · {rec.weeks_cover.toFixed(1)} wks cover
          </p>
        </div>
        <div className="flex gap-2">
          <button className={btnDark} disabled={off} onClick={() => send("approve")}>{rec.action === "pause" ? "Acknowledge pause" : "Approve"}</button>
          <button className={btnLight} disabled={off} onClick={() => setMode(mode === "edit" ? null : "edit")}>Edit qty</button>
          <button className={btnLight} disabled={off} onClick={() => setMode(mode === "decline" ? null : "decline")}>Decline</button>
        </div>
      </div>
      {mode && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F0EAE0] pt-4">
          {mode === "edit" && <input className={`${input} w-28`} type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} aria-label="New quantity" />}
          <input className={`${input} min-w-[240px] flex-1`} placeholder={mode === "edit" ? "Why change the quantity? (required)" : "Why decline? (required)"} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className={btnDark} disabled={off || !reason.trim()} onClick={() => send(mode, false)}>{mode === "edit" ? "Save edit" : "Confirm decline"}</button>
          {warn && (
            <div className="flex w-full flex-wrap items-center gap-2 rounded-[14px] bg-[#FFF1B8] px-4 py-3 text-sm">
              <span className="flex-1 font-semibold">Warning: {warn} That is a big change from the recommendation.</span>
              <button className={btnDark} disabled={off} onClick={() => send("edit", true)}>Confirm anyway</button>
            </div>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
    </Card>
    </div>
  );
}

export function ReviewQueue({ recs }: { recs: Rec[] }) {
  useEffect(() => {
    const el = location.hash.startsWith("#sku-") ? document.getElementById(location.hash.slice(1)) : null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.boxShadow = "0 0 0 3px #1F1F1F";
    const t = setTimeout(() => { el.style.boxShadow = ""; }, 2200);
    return () => clearTimeout(t);
  }, []);
  const router = useRouter();
  const { role } = useRole();
  const exceptions = recs.filter((r) => r.kind === "exception");
  const routine = recs.filter((r) => r.kind !== "exception");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggle = (id: number, v: boolean) => setSel((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; });
  async function bulk() {
    setBusy(true);
    setErr(null);
    try {
      await post("/api/review", { ids: [...sel], decision: "approve", role });
      setSel(new Set());
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  if (!recs.length) return <Card><p className="py-10 text-center text-neutral-500">Nothing waiting for review.</p></Card>;
  return (
    <div className="space-y-8">
      {role !== "Raghav" && <p className="rounded-[20px] bg-[#D6EAF8] px-5 py-3 text-sm font-semibold">You are viewing as Procurement. Switch to Raghav (top right) to approve, edit or decline.</p>}
      {exceptions.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-extrabold">Needs your decision <span className="text-neutral-400">({exceptions.length})</span></h2>
          <div className="space-y-3">{exceptions.map((r) => <Row key={r.id} rec={r} />)}</div>
        </section>
      )}
      {routine.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold">Routine <span className="text-neutral-400">({routine.length})</span></h2>
            <div className="flex items-center gap-3">
              {err && <span className="text-sm text-red-700">{err}</span>}
              <button className={btnLight} onClick={() => setSel(new Set(sel.size === routine.length ? [] : routine.map((r) => r.id)))}>{sel.size === routine.length ? "Clear" : "Select all"}</button>
              <button className={btnDark} disabled={!sel.size || busy || role !== "Raghav"} onClick={bulk}>Approve selected ({sel.size})</button>
            </div>
          </div>
          <div className="space-y-3">{routine.map((r) => <Row key={r.id} rec={r} checked={sel.has(r.id)} onCheck={(v) => toggle(r.id, v)} />)}</div>
        </section>
      )}
    </div>
  );
}
