"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Object3D } from "three";
import type { Overview } from "@/lib/overview";
import { StaticScene } from "./static-scene";
import { actionLabel, lowestCover, shortName } from "./scene-shared";

const Scene = dynamic(() => import("./warehouse-scene"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse rounded-[20px] bg-[#EFE9DF]" /> });
const webgl = () => { try { return !!document.createElement("canvas").getContext("webgl"); } catch { return false; } };
const TONE = { ok: "#CDEFD8", stockout: "#FFD8BE", overstock: "#E3DCFA" };

export function SceneHero({ data }: { data: Pick<Overview, "skus" | "waiting" | "sent" | "festival"> }) {
  const router = useRouter();
  const [mode, setMode] = useState<"pending" | "3d" | "static">("pending");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reg = useRef(new Map<string, Object3D>());
  const els = useRef(new Map<string, HTMLElement>());
  const lowest = useMemo(() => lowestCover(data.skus), [data.skus]);

  useEffect(() => { setMode(window.innerWidth >= 768 && webgl() ? "3d" : "static"); }, []);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) router.refresh(); }, 30000);
    return () => clearInterval(id);
  }, [router]);

  const over = useCallback((id: string) => { if (timer.current) clearTimeout(timer.current); setHoverId(id); }, []);
  const out = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setHoverId(null), 260); }, []);
  const open = useCallback((id: string) => router.push(`/review#sku-${id}`), [router]);
  const ref = (id: string) => (el: HTMLElement | null) => { if (el) els.current.set(id, el); else els.current.delete(id); };
  const hovered = data.skus.find((s) => s.sku_id === hoverId);
  const dim = (id: string) => (hoverId && hoverId !== id ? "opacity-30" : "");
  const base = "absolute left-0 top-0 invisible transition-opacity duration-200";

  return (
    <div className="relative h-full min-h-[300px] w-full overflow-hidden rounded-[18px]">
      {mode === "3d" && (
        <>
          <Scene skus={data.skus} festival={data.festival.active} waiting={data.waiting} sent={data.sent} hoverId={hoverId} lowest={lowest}
            onOver={over} onOut={out} onOpen={open} reg={reg} els={els} />
          <div className="pointer-events-none absolute inset-0">
            {data.skus.map((s) => (
              <div key={s.sku_id}>
                <div ref={ref(`sign:${s.sku_id}`)} className={`${base} z-10 whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-extrabold leading-none shadow-sm ${dim(s.sku_id)}`}>{shortName(s.name)}</div>
                {s.state === "stockout" && (
                  <div ref={ref(`bub:${s.sku_id}`)} className={`${base} z-20 grid h-6 w-6 place-items-center rounded-full border border-[#E8A27C] bg-[#FFD8BE] text-sm font-black leading-none shadow ${dim(s.sku_id)}`}>!</div>
                )}
                {lowest.has(s.sku_id) && (
                  <div ref={ref(`chip:${s.sku_id}`)} className={`${base} z-20 whitespace-nowrap rounded-full border border-white/80 bg-white/55 px-3 py-1 text-[11px] font-bold shadow-[0_6px_20px_rgba(31,31,31,0.12)] backdrop-blur-md ${dim(s.sku_id)}`}>
                    {shortName(s.name)} · {s.cover.toFixed(1)} wks
                  </div>
                )}
              </div>
            ))}
            <div ref={ref("cold")} className={`${base} z-10 whitespace-nowrap rounded-full bg-[#D6EAF8] px-3 py-1 text-[10px] font-extrabold shadow`}>❄ Cold room · perishables</div>
            <div ref={ref("dock")} className={`${base} z-10 whitespace-nowrap rounded-full bg-white/80 px-3 py-1 text-[10px] font-extrabold shadow backdrop-blur`}>
              Loading dock{data.waiting > 0 ? ` · ${data.waiting} order${data.waiting > 1 ? "s" : ""} waiting` : ""}
            </div>
            {hovered && (
              <div ref={ref(`rack:${hovered.sku_id}`)} data-align="left" data-dx="34" className={`${base} z-50 pointer-events-auto`}
                onMouseEnter={() => over(hovered.sku_id)} onMouseLeave={out}>
                <div className="w-[230px] rounded-[18px] bg-white p-4 shadow-[0_14px_40px_rgba(31,31,31,0.18)]">
                  <p className="text-[10px] font-semibold text-neutral-500">{hovered.sku_id}{hovered.perishable ? " · perishable" : ""}</p>
                  <p className="text-sm font-extrabold leading-tight">{hovered.name}</p>
                  <p className="mt-2 text-4xl font-extrabold leading-none">{hovered.cover.toFixed(1)}<span className="ml-1 text-xs font-semibold text-neutral-500">wks cover</span></p>
                  <p className="mt-1 text-[11px] text-neutral-600">Safe range {hovered.min}–{hovered.max} weeks</p>
                  <p className="mt-2 inline-block rounded-full px-3 py-1 text-[11px] font-bold" style={{ background: TONE[hovered.state] }}>{actionLabel(hovered)}</p>
                  {hovered.exception && <p className="mt-1 text-[11px] font-semibold">Exception: needs your decision</p>}
                  {hovered.pending
                    ? <button onClick={() => open(hovered.sku_id)} className="mt-3 w-full rounded-full bg-[#1F1F1F] py-2 text-xs font-bold text-white">Review →</button>
                    : <p className="mt-3 text-[11px] text-neutral-500">Nothing to review</p>}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {mode === "static" && <StaticScene skus={data.skus} />}
      {mode === "pending" && <div className="h-full w-full animate-pulse rounded-[20px] bg-[#EFE9DF]" />}
    </div>
  );
}
