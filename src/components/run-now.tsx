"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { btnDark, post } from "./ui";

export function RunNow() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await post<{ status: string; errors?: string[] }>("/api/run");
      setMsg(r.status === "failed" ? `Run failed: ${r.errors?.[0] ?? "see Runs"}` : null);
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-3">
      {msg && <span className="text-sm text-red-700">{msg}</span>}
      <button onClick={go} disabled={busy} className={btnDark}>{busy ? "Running…" : "Run now"}</button>
    </div>
  );
}
