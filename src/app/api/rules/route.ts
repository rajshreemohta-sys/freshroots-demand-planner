import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await req.json();
  const sql = db();
  if (b.kind === "custom") {
    if (!["accepted", "rejected"].includes(b.status)) return Response.json({ error: "Bad status" }, { status: 400 });
    await sql`update custom_rules set status = ${b.status} where id = ${Number(b.id)}`;
    return Response.json({ ok: true });
  }
  const v = Number(b.value);
  if (typeof b.key !== "string" || !Number.isFinite(v) || v < 0) return Response.json({ error: "Value must be a number, 0 or more" }, { status: 400 });
  const r = await sql`update rules set value = ${v} where key = ${b.key} returning key`;
  return r.length ? Response.json({ ok: true }) : Response.json({ error: "Unknown rule" }, { status: 404 });
}
