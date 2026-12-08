import type { Result, Rules } from "./engine.ts";
import { GRAMMAR, parseCondition } from "./conditions.ts";

async function geminiJson<T>(prompt: string, schema: object): Promise<T> {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const res = await fetch(`${process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta"}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "", "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const j = await res.json();
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  return JSON.parse(text) as T;
}

const f1 = (n: number) => Number(n.toFixed(1));

type Lim = { min: number; max: number };

/** The one perishable limit a SKU crossed, as an exact phrase; null when none was crossed. */
export function limitPhrase(r: Pick<Result, "perishable" | "flags">, lim: Lim): string | null {
  if (!r.perishable) return null;
  if (r.flags.includes("R2")) return `below the ${lim.min}-week minimum for perishables`;
  if (r.flags.includes("R3")) return `above the ${lim.max}-week maximum for perishables`;
  return null;
}

/** Reason text is acceptable for a perishable only if it names the crossed limit and not the other one. */
export function limitsOk(reason: string, r: Pick<Result, "perishable" | "flags">, lim: Lim): boolean {
  const want = limitPhrase(r, lim);
  if (!r.perishable) return true;
  const t = reason.toLowerCase();
  const minM = new RegExp(`\\b${lim.min}-week minimum`), maxM = new RegExp(`\\b${lim.max}-week maximum`);
  if (!want) return !minM.test(t) && !maxM.test(t);
  return t.includes(want) && !(r.flags.includes("R2") ? maxM : minM).test(t);
}

export function ruleText(r: Result, lim?: Lim): string {
  const bits: string[] = [];
  const phrase = lim ? limitPhrase(r, lim) : null;
  if (r.flags.includes("R1")) bits.push(`R1 high demand: 4-week avg ${f1(r.avg4)} vs 12-week avg ${f1(r.avg12)}`);
  if (r.flags.includes("R2")) bits.push(`R2 stockout risk: ${f1(r.weeks_cover)} weeks cover${phrase ? `, ${phrase}` : ""}`);
  if (r.flags.includes("R3")) bits.push(`R3 overstock: ${f1(r.weeks_cover)} weeks cover${phrase ? `, ${phrase}` : ""}`);
  bits.push(...r.exception_reasons);
  const act = r.action === "reorder" ? `reorder ${r.qty}` : r.action === "pause" ? "pause next order" : r.action === "review" ? "needs your decision" : "no action";
  return `${bits.join("; ")}. ${act}.`;
}

const wordCount = (s: string) => s.trim().split(/\s+/).length;

export async function explainFlagged(flagged: Result[], festival: boolean, rules: Rules): Promise<{ reasons: Record<string, string>; gemini: boolean; error?: string }> {
  const lim = { min: rules.perish_min_weeks, max: rules.perish_max_weeks };
  const fallback = Object.fromEntries(flagged.map((r) => [r.sku_id, ruleText(r, lim)]));
  if (!flagged.length) return { reasons: fallback, gemini: true };
  try {
    const facts = flagged.map((r) => ({
      sku_id: r.sku_id, name: r.sku_name, perishable: r.perishable, flags: r.flags, action: r.action, qty: r.qty,
      on_hand: r.on_hand, in_transit: r.in_transit, avg4: f1(r.avg4), avg12: f1(r.avg12), demand_per_week: f1(r.demand),
      weeks_cover: f1(r.weeks_cover), exception_reasons: r.exception_reasons,
      ...(limitPhrase(r, lim) ? { must_include: limitPhrase(r, lim) } : {}),
    }));
    const out = await geminiJson<{ sku_id: string; reason: string }[]>(
      `You write one plain-English reason per SKU for a demand planner at a food company. Use ONLY the numbers given. Max 25 words each, no jargon, no rule codes. Festival uplift of 25% on demand is ${festival ? "active" : "not active"}. R1 = recent demand spike, R2 = stockout risk, R3 = overstock (above ${lim.max} weeks of cover for perishable items, above ${rules.overstock_weeks} for others; R2 below ${lim.min} for perishable, below ${rules.stockout_weeks} for others). If a SKU has must_include, the reason must contain that exact phrase and mention no other cover limit. Otherwise do not mention cover limits. Return a JSON array of {sku_id, reason} covering every SKU.\n${JSON.stringify(facts)}`,
      { type: "ARRAY", items: { type: "OBJECT", properties: { sku_id: { type: "STRING" }, reason: { type: "STRING" } }, required: ["sku_id", "reason"] } },
    );
    const reasons = { ...fallback };
    let used = 0;
    const byId = Object.fromEntries(flagged.map((r) => [r.sku_id, r]));
    for (const o of out) if (o.sku_id in reasons && o.reason && wordCount(o.reason) <= 25 && limitsOk(o.reason, byId[o.sku_id], lim)) { reasons[o.sku_id] = o.reason.trim(); used++; }
    return { reasons, gemini: used > 0, error: used < flagged.length ? `used Gemini for ${used}/${flagged.length} SKUs` : undefined };
  } catch (e) {
    return { reasons: fallback, gemini: false, error: (e as Error).message };
  }
}

export type Suggestion = { title: string; logic: string; evidence: string };

export async function suggestRules(decisions: { sku_id: string; category: string; decision: string; qty_before: number | null; qty_after: number | null; reason: string; flags: string[]; weeks_cover: number }[]): Promise<Suggestion[]> {
  const out = await geminiJson<Suggestion[]>(
    `You review a demand planner's edit/decline decisions and suggest up to 3 custom rules that route SKUs to the "exception" queue for a human decision. Rules never change quantities. Base each only on patterns in the decisions below and cite them in "evidence" (plain English, under 40 words). "logic" must follow this grammar exactly: ${GRAMMAR}. Return fewer than 3, or an empty array, if the evidence is thin.\n${JSON.stringify(decisions)}`,
    { type: "ARRAY", items: { type: "OBJECT", properties: { title: { type: "STRING" }, logic: { type: "STRING" }, evidence: { type: "STRING" } }, required: ["title", "logic", "evidence"] } },
  );
  return out.filter((s) => s.title && s.evidence && parseCondition(s.logic)).slice(0, 3);
}
