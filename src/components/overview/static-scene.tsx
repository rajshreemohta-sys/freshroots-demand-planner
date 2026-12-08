import type { SceneSku } from "@/lib/overview";

const TONE = { ok: "#CDEFD8", stockout: "#FFD8BE", overstock: "#E3DCFA" };
const SIDE = { ok: "#B5DFC3", stockout: "#F2C09F", overstock: "#CDC3EE" };

export function StaticScene({ skus }: { skus: SceneSku[] }) {
  const cols = 5;
  const cell = (i: number) => { const c = i % cols, r = Math.floor(i / cols); return [200 + (c - r) * 38, 62 + (c + r) * 19] as const; };
  return (
    <svg viewBox="0 0 400 270" role="img" aria-label="Warehouse overview: one rack per SKU, height shows weeks of cover" className="h-auto w-full">
      <rect x="0" y="0" width="400" height="270" fill="#F3EDE2" rx="16" />
      {[...skus.keys()].reverse().map((i) => {
        const s = skus[i], [x, y] = cell(i), h = Math.max(6, Math.min(1, s.cover / s.max) * 46);
        return (
          <g key={s.sku_id}>
            <polygon points={`${x},${y - h} ${x + 18},${y + 9 - h} ${x},${y + 18 - h} ${x - 18},${y + 9 - h}`} fill={TONE[s.state]} stroke="#1F1F1F" strokeOpacity=".25" />
            <polygon points={`${x - 18},${y + 9 - h} ${x},${y + 18 - h} ${x},${y + 18} ${x - 18},${y + 9}`} fill={SIDE[s.state]} stroke="#1F1F1F" strokeOpacity=".25" />
            <polygon points={`${x + 18},${y + 9 - h} ${x},${y + 18 - h} ${x},${y + 18} ${x + 18},${y + 9}`} fill={TONE[s.state]} stroke="#1F1F1F" strokeOpacity=".25" />
            {s.exception && <rect x={x - 5} y={y - h - 14} width="10" height="10" rx="2" fill="#FFF1B8" stroke="#1F1F1F" strokeOpacity=".4" />}
          </g>
        );
      })}
    </svg>
  );
}
