import { execSync } from "node:child_process";
import { neon } from "@neondatabase/serverless";
import { testDbUrl } from "./guard";

export const sql = () => neon(testDbUrl());

/** Back to the original seed data, no runs, no decisions. Test DB only (guarded). */
export async function resetDb() {
  const url = testDbUrl();
  await neon(url)`truncate decisions, recommendations, runs, custom_rules, baseline restart identity cascade`;
  execSync("node db/seed.ts", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url } });
}
