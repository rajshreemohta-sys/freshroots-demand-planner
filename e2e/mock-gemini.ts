import { createServer, type Server } from "node:http";

export const MOCK_PORT = 3102;
let mode: "ok" | "fail" = "ok";

const body = (req: import("node:http").IncomingMessage) => new Promise<string>((res) => { let s = ""; req.on("data", (d) => (s += d)); req.on("end", () => res(s)); });

export function startMockGemini(): Promise<Server> {
  const server = createServer(async (req, res) => {
    const raw = await body(req);
    if (req.url === "/__mode") { mode = JSON.parse(raw).mode; res.end("ok"); return; }
    if (mode === "fail") { res.statusCode = 500; res.end(JSON.stringify({ error: { message: "mock outage" } })); return; }
    const text: string = JSON.parse(raw).contents[0].parts[0].text;
    const facts: { sku_id: string; must_include?: string }[] = JSON.parse(text.slice(text.lastIndexOf("\n[") + 1));
    const reasons = facts.map((f) => ({
      sku_id: f.sku_id,
      reason: `Mock reason for ${f.sku_id}: cover is ${f.must_include ?? "outside the safe range"}.`,
    }));
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(reasons) }] } }] }));
  });
  return new Promise((r) => server.listen(MOCK_PORT, "127.0.0.1", () => r(server)));
}

export const setGemini = (m: "ok" | "fail") => fetch(`http://127.0.0.1:${MOCK_PORT}/__mode`, { method: "POST", body: JSON.stringify({ mode: m }) });
