"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Chip, btnDark, btnLight, input, post } from "./ui";

type Rule = { key: string; label: string; value: number; note: string };
type Custom = { id: number; title: string; logic: string; evidence: string | null; status: string };

export function RulesEditor({ rules, custom }: { rules: Rule[]; custom: Custom[] }) {
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(rules.map((r) => [r.key, String(r.value)])));
  // keep inputs equal to the saved values whenever the server data changes (after save or a refresh)
  useEffect(() => { setVals(Object.fromEntries(rules.map((r) => [r.key, String(r.value)]))); }, [rules]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = rules.filter((r) => Number(vals[r.key]) !== r.value);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setMsg(null);
    try { await fn(); setMsg(ok ?? null); router.refresh(); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  const save = () => run(async () => { for (const r of dirty) await post("/api/rules", { key: r.key, value: Number(vals[r.key]) }); }, "Saved. New values apply from the next run.");
  const suggest = () => run(async () => {
    const r = await post<{ suggestions: unknown[]; note?: string }>("/api/rules/suggest");
    setMsg(r.note ?? (r.suggestions.length ? null : "No suggestions found."));
  });

  return (
    <div className="space-y-6">
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Thresholds</h2>
          <div className="flex items-center gap-3">
            {msg && <span className="text-sm text-neutral-600">{msg}</span>}
            <button className={btnDark} disabled={!dirty.length || busy} onClick={save}>Save changes</button>
          </div>
        </div>
        <div className="divide-y divide-[#F0EAE0]">
          {rules.map((r) => (
            <div key={r.key} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-[240px] flex-1"><p className="font-semibold">{r.label}</p><p className="text-xs text-neutral-500">{r.note}</p></div>
              <input className={`${input} w-28 text-right`} type="number" step="any" min={0} value={vals[r.key]} aria-label={r.label}
                onChange={(e) => setVals({ ...vals, [r.key]: e.target.value })} />
            </div>
          ))}
        </div>
      </Card>

      <Card bg="#E3DCFA">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-extrabold">Custom rules</h2><p className="text-sm">Gemini reads your edit and decline reasons. Accepted rules only send SKUs to exceptions; they never change quantities.</p></div>
          <button className={btnDark} disabled={busy} onClick={suggest}>Suggest rules</button>
        </div>
        {custom.length === 0 && <p className="text-sm">No suggestions yet.</p>}
        <div className="space-y-3">
          {custom.map((c) => (
            <div key={c.id} className="rounded-[16px] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b>{c.title}</b>
                {c.status === "suggested" ? (
                  <div className="flex gap-2">
                    <button className={btnDark} disabled={busy} onClick={() => run(() => post("/api/rules", { kind: "custom", id: c.id, status: "accepted" }))}>Accept</button>
                    <button className={btnLight} disabled={busy} onClick={() => run(() => post("/api/rules", { kind: "custom", id: c.id, status: "rejected" }))}>Reject</button>
                  </div>
                ) : <Chip status={c.status === "accepted" ? "ok" : "overstock"} text={c.status === "accepted" ? "Accepted" : "Rejected"} />}
              </div>
              <p className="mt-1 font-mono text-xs">{c.logic}</p>
              <p className="mt-1 text-sm text-neutral-600">{c.evidence}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
