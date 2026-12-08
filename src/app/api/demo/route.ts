import { loadDemo, resetDemo } from "@/lib/demo";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { action } = await req.json();
  if (action === "load") { await loadDemo(); return Response.json({ message: "Demo scenario loaded: SKU016, SKU017 and SKU018 added. Press Run now to see them." }); }
  if (action === "reset") {
    return (await resetDemo())
      ? Response.json({ message: "Original data restored. Demo recommendations were hidden." })
      : Response.json({ message: "No demo scenario is loaded, so the data is already the original." });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
