"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useRole } from "./role";
import { btnLight, post } from "./ui";

export function ReceiveButton({ id }: { id: number }) {
  const router = useRouter();
  const { role } = useRole();
  const [busy, setBusy] = useState(false);
  return (
    <button className={`${btnLight} !py-1 !text-xs`} disabled={busy || role !== "Procurement"} title={role !== "Procurement" ? "Switch to Procurement" : ""}
      onClick={async () => { setBusy(true); try { await post("/api/procurement/receive", { id, role }); router.refresh(); } catch {} setBusy(false); }}>
      Mark received
    </button>
  );
}
