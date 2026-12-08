import type { SceneSku } from "@/lib/overview";

export const lowestCover = (skus: SceneSku[]) => new Set([...skus].sort((a, b) => a.cover - b.cover).slice(0, 3).map((s) => s.sku_id));
export const shortName = (n: string) => n.split(" ").slice(0, 2).join(" ");
export const actionLabel = (s: Pick<SceneSku, "action" | "qty">) =>
  s.action === "reorder" ? `Reorder ${s.qty}` : s.action === "pause" ? "Pause next order" : s.action === "review" ? "Your decision" : "No action";
