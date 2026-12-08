import { execSync } from "node:child_process";
import { testDbUrl } from "./guard";
import { startMockGemini } from "./mock-gemini";

export default async function globalSetup() {
  const url = testDbUrl();
  execSync("node db/migrate.mjs", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url } });
  const server = await startMockGemini();
  return async () => { server.close(); };
}
