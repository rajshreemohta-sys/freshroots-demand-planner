import { readFileSync, writeFileSync } from "fs";
const env = {};
for (const l of readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, ""); }
const r = await fetch("https://accounts.zoho.in/oauth/v2/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", client_id: env.ZOHO_CLIENT_ID, client_secret: env.ZOHO_CLIENT_SECRET, code: env.ZOHO_GRANT_CODE }) });
const j = await r.json();
if (!j.refresh_token) { console.log("FAILED:", j.error ?? JSON.stringify(Object.keys(j))); process.exit(1); }
const o = await (await fetch("https://www.zohoapis.in/inventory/v1/organizations", { headers: { Authorization: `Zoho-oauthtoken ${j.access_token}` } })).json();
console.log("orgs:", (o.organizations ?? []).map((x) => `${x.organization_id} ${x.name}`), o.message ?? "");
let t = readFileSync(".env.local", "utf8").replace(/^ZOHO_GRANT_CODE=.*$/m, "ZOHO_GRANT_CODE=");
t += `\nZOHO_REFRESH_TOKEN=${j.refresh_token}\n`;
if (o.organizations?.length === 1) t += `ZOHO_ORG_ID=${o.organizations[0].organization_id}\n`;
writeFileSync(".env.local", t);
console.log("refresh token saved");
