import { detectTable, parseCsv, parseTable } from "@/lib/csv";
import { loadDataset, replaceTable } from "@/lib/db";
import { validate } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const form = await req.formData();
  const results: { file: string; table?: string; rows?: number; error?: string }[] = [];
  for (const [, f] of form.entries()) {
    if (typeof f === "string") continue;
    const text = await f.text();
    const key = detectTable(f.name, (parseCsv(text)[0] ?? []).map((x) => x.trim()));
    if (!key) { results.push({ file: f.name, error: "Unrecognised file: name or columns don't match any expected CSV" }); continue; }
    const { rows, error } = parseTable(key, text);
    if (error) { results.push({ file: f.name, table: key, error }); continue; }
    await replaceTable(key, rows);
    results.push({ file: f.name, table: key, rows: rows.length });
  }
  const validation = validate(await loadDataset());
  return Response.json({ results, validation });
}
