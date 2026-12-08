const NUM = ["weeks_cover", "avg4", "avg12", "demand", "on_hand", "in_transit", "qty", "history_weeks"];
const TXT = ["category", "perishability", "action"];
export const FIELDS = [...NUM, ...TXT, "flags"];
export const GRAMMAR = `Clauses joined by AND. Each clause: <field> <op> <value>. Fields: ${NUM.join(", ")} (ops > < >= <= ==), ${TXT.join(", ")} (ops == !=), flags (op has, value R1|R2|R3). Example: category == Beverage AND weeks_cover < 8`;

export type Clause = { field: string; op: string; value: string };

export function parseCondition(s: string): Clause[] | null {
  const out: Clause[] = [];
  for (const part of s.split(/\s+AND\s+/i)) {
    const m = part.match(/^\s*(\w+)\s*(==|!=|>=|<=|>|<|\bhas\b)\s*(.+?)\s*$/i);
    if (!m) return null;
    const [, field, op, value] = m;
    const o = op.toLowerCase();
    if (NUM.includes(field)) { if (o === "has" || o === "!=" || Number.isNaN(Number(value))) return null; }
    else if (TXT.includes(field)) { if (o !== "==" && o !== "!=") return null; }
    else if (field === "flags") { if (o !== "has" || !/^R[123]$/.test(value)) return null; }
    else return null;
    out.push({ field, op: o, value });
  }
  return out.length ? out : null;
}

export function matches(cond: Clause[], rec: Record<string, unknown>): boolean {
  return cond.every(({ field, op, value }) => {
    const v = rec[field];
    if (op === "has") return Array.isArray(v) && v.includes(value);
    if (NUM.includes(field)) {
      const [a, b] = [Number(v), Number(value)];
      return op === ">" ? a > b : op === "<" ? a < b : op === ">=" ? a >= b : op === "<=" ? a <= b : a === b;
    }
    const eq = String(v ?? "").toLowerCase() === value.toLowerCase();
    return op === "==" ? eq : !eq;
  });
}
