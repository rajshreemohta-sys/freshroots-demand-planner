const STROKE = { ok: "#7CC79A", stockout: "#F2A67A", overstock: "#A99BE0" };

export function CoverRing({ cover, max, state }: { cover: number; max: number; state: "ok" | "stockout" | "overstock" }) {
  const r = 30, c = 2 * Math.PI * r, p = Math.min(1, cover / max);
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0" role="img" aria-label={`${cover.toFixed(1)} weeks of cover`}>
      <circle cx="40" cy="40" r={r} fill="none" stroke="#F0EAE0" strokeWidth="8" />
      <circle cx="40" cy="40" r={r} fill="none" stroke={STROKE[state]} strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 40 40)" />
      <text x="40" y="43" textAnchor="middle" fontSize="17" fontWeight="800" fill="#1F1F1F">{cover.toFixed(1)}</text>
      <text x="40" y="56" textAnchor="middle" fontSize="8" fill="#6b6b6b">weeks</text>
    </svg>
  );
}
