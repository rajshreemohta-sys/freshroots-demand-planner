import { existsSync, readFileSync } from "node:fs";

function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const l of readFileSync(file, "utf8").split("\n")) {
    const m = l.match(/^(\w+)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return out;
}
const host = (u: string) => { try { return new URL(u).host; } catch { return ""; } };

/** The only DB the e2e suite may touch. Throws unless it is clearly a different database from every production URL we know of. */
export function testDbUrl(): string {
  const url = readEnv(".env.test").DATABASE_URL;
  if (!url) throw new Error("e2e needs a test database: put DATABASE_URL=<test Neon URL> in .env.test");
  const prod = [readEnv(".env.local").DATABASE_URL, process.env.PROD_DATABASE_URL].filter(Boolean) as string[];
  if (host(url) === "") throw new Error(".env.test DATABASE_URL is not a valid URL");
  if (prod.some((p) => host(p) === host(url))) throw new Error("REFUSING TO RUN: the test DATABASE_URL points at the same database as production (.env.local). Use a separate Neon database/branch.");
  return url;
}
