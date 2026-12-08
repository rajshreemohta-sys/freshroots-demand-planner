"use client";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { COLORS, LABEL, type Status } from "@/lib/status";

export function Card({ children, className = "", bg = "#FFFFFF", delay = 0 }: { children: ReactNode; className?: string; bg?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      whileHover={{ y: -2 }}
      className={`rounded-[20px] p-6 shadow-[0_8px_30px_rgba(31,31,31,0.06)] ${className}`}
      style={{ background: bg }}
    >
      {children}
    </motion.div>
  );
}

export function Chip({ status, text }: { status: Status; text?: string }) {
  return (
    <span className="inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold" style={{ background: COLORS[status] }}>
      {text ?? LABEL[status]}
    </span>
  );
}

export const btn = "rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";
export const btnDark = `${btn} bg-[#1F1F1F] text-white hover:bg-black`;
export const btnLight = `${btn} bg-[#F7F4EF] text-[#1F1F1F] hover:bg-[#EFE9DF]`;
export const input = "rounded-full border border-[#E6E0D6] bg-white px-4 py-2 text-sm outline-none focus:border-[#1F1F1F]";

export async function post<T = unknown>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j as T;
}

export const PageTitle = ({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
      {sub && <p className="mt-1 text-sm text-neutral-600">{sub}</p>}
    </div>
    {right}
  </div>
);
