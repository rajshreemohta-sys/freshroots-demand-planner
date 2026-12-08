import { readFileSync, writeFileSync } from "node:fs";

process.loadEnvFile(".env.local");
if (!process.env.ZOHO_ORG_ID) {
  const t = await (await fetch("https://accounts.zoho.in/oauth/v2/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: process.env.ZOHO_CLIENT_ID!, client_secret: process.env.ZOHO_CLIENT_SECRET!, refresh_token: process.env.ZOHO_REFRESH_TOKEN! }),
  })).json();
  const o = await (await fetch("https://www.zohoapis.in/inventory/v1/organizations", { headers: { Authorization: `Zoho-oauthtoken ${t.access_token}` } })).json();
  const orgs: { organization_id: string; name: string }[] = o.organizations ?? [];
  if (!orgs.length) { console.log("No Zoho Inventory organization on this account yet. Create one at inventory.zoho.in, then re-run."); process.exit(1); }
  const org = orgs.find((x) => /freshroots/i.test(x.name)) ?? orgs[0];
  writeFileSync(".env.local", readFileSync(".env.local", "utf8").replace(/\n?$/, `\nZOHO_ORG_ID=${org.organization_id}\n`));
  process.env.ZOHO_ORG_ID = org.organization_id;
  console.log("organization:", org.name);
}
const { ensureMasterData } = await import("../src/lib/zoho.ts");
console.log(await ensureMasterData());
