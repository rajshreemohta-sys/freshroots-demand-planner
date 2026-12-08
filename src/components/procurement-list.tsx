"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Rec } from "@/lib/queries";
import { useRole } from "./role";
import { Card, btnDark, btnLight, post } from "./ui";

type Item = Rec & { vendor: string | null; uom: string | null };

export function ProcurementList({ items }: { items: Item[] }) {
  const router = useRouter();
  const { role } = useRole();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function approve(ids: number[]) {
    setBusy(true);
    setErr(null);
    try {
      const r = await post<{ updated: number; zoho: string; failed?: string[] }>("/api/procurement", { ids, role });
      setSel(new Set());
      if (r.zoho === "not_connected") setErr("Zoho is not connected, so no PO was created. Use Export PO drafts CSV.");
      else if (r.failed?.length) setErr(`Some POs failed: ${r.failed.join(" | ")}`);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      {role !== "Procurement" && <p className="rounded-[20px] bg-[#D6EAF8] px-5 py-3 text-sm font-semibold">Switch to Procurement (top right) to approve.</p>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {err && <span className="text-sm text-red-700">{err}</span>}
        <button className={btnLight} onClick={() => setSel(new Set(sel.size === items.length ? [] : items.map((i) => i.id)))}>{sel.size === items.length ? "Clear" : "Select all"}</button>
        <button className={btnDark} disabled={!sel.size || busy || role !== "Procurement"} onClick={() => approve([...sel])}>Approve selected ({sel.size})</button>
      </div>
      {items.map((i) => (
        <Card key={i.id} className="!p-5">
          <div className="flex flex-wrap items-center gap-4">
            <input type="checkbox" className="h-4 w-4" checked={sel.has(i.id)} aria-label={`Select ${i.sku_name}`}
              onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(i.id); else n.delete(i.id); return n; })} />
            <div className="min-w-[200px] flex-1">
              <b>{i.sku_name}</b> <span className="text-xs text-neutral-500">{i.sku_id}</span>
              <p className="text-sm text-neutral-600">Supplier: Default supplier (assumed)</p>
              <p className="text-xs text-neutral-500">Demand from: {i.vendor ?? "—"}</p>
            </div>
            <p className="text-2xl font-extrabold">{i.final_qty} <span className="text-sm font-semibold text-neutral-500">{i.uom}</span></p>
            <button className={btnDark} disabled={busy || role !== "Procurement"} onClick={() => approve([i.id])}>Approve</button>
          </div>
        </Card>
      ))}
    </div>
  );
}
