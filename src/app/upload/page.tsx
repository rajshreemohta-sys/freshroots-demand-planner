"use client";
import { useState } from "react";
import { Card, PageTitle, btnDark, btnLight, post } from "@/components/ui";

type Res = { results: { file: string; table?: string; rows?: number; error?: string }[]; validation: string[] };

export default function Upload() {
  const [files, setFiles] = useState<File[]>([]);
  const [res, setRes] = useState<Res | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);

  async function demo(action: "load" | "reset") {
    setBusy(true);
    try { setDemoMsg((await post<{ message: string }>("/api/demo", { action })).message); } catch (e) { setDemoMsg((e as Error).message); }
    setBusy(false);
  }

  async function send() {
    setBusy(true);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    setRes(await (await fetch("/api/upload", { method: "POST", body: fd })).json());
    setBusy(false);
  }

  return (
    <>
      <PageTitle title="Upload data" sub="sku_master, distributor_master, weekly_sales, current_inventory, calendar. Each file replaces its table; same columns as before." />
      <Card>
        <input type="file" accept=".csv" multiple aria-label="CSV files" className="block text-sm" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        <button disabled={!files.length || busy} onClick={send} className={`${btnDark} mt-4`}>{busy ? "Uploading…" : "Replace data"}</button>
      </Card>
      <Card className="mt-4" bg="#E3DCFA">
        <h2 className="text-lg font-extrabold">Demo scenario</h2>
        <p className="mt-1 text-sm">Adds three SKUs: SKU016 (new launch, only 6 weeks of sales), SKU017 (high demand and overstock together) and SKU018 (latest week more than 50% above the 4-week average). Press Run now afterwards.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btnDark} disabled={busy} onClick={() => demo("load")}>Load demo scenario</button>
          <button className={btnLight} disabled={busy} onClick={() => demo("reset")}>Reset to original data</button>
        </div>
        {demoMsg && <p className="mt-3 text-sm font-semibold">{demoMsg}</p>}
      </Card>
      {res && (
        <Card className="mt-4" bg={res.validation.length ? "#FFD8BE" : "#CDEFD8"}>
          {res.results.map((r) => <p key={r.file} className="text-sm">{r.file}: {r.error ?? `${r.rows} rows loaded into ${r.table}`}</p>)}
          <p className="mt-3 font-bold">{res.validation.length ? "Validation would fail the next run:" : "Validation passed. The next run will use this data."}</p>
          <ul className="mt-1 list-disc pl-5 text-sm">{res.validation.map((v) => <li key={v}>{v}</li>)}</ul>
        </Card>
      )}
    </>
  );
}
