import { db } from "./db.ts";

const API = "https://www.zohoapis.in/inventory/v1";
const TOKEN_URL = "https://accounts.zoho.in/oauth/v2/token";
let cache: { token: string; exp: number } | null = null;

export const zohoConnected = () =>
  Boolean(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && process.env.ZOHO_REFRESH_TOKEN && process.env.ZOHO_ORG_ID);

async function accessToken(): Promise<string> {
  if (cache && cache.exp > Date.now() + 60_000) return cache.token;
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token", client_id: process.env.ZOHO_CLIENT_ID!,
      client_secret: process.env.ZOHO_CLIENT_SECRET!, refresh_token: process.env.ZOHO_REFRESH_TOKEN!,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`Zoho auth failed: ${j.error ?? r.status}`);
  cache = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cache.token;
}

async function zoho(method: "GET" | "POST", path: string, o: { query?: Record<string, string>; body?: unknown } = {}) {
  const url = new URL(API + path);
  url.searchParams.set("organization_id", process.env.ZOHO_ORG_ID!);
  for (const [k, v] of Object.entries(o.query ?? {})) url.searchParams.set(k, v);
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Zoho-oauthtoken ${await accessToken()}`, "content-type": "application/json" },
    body: o.body ? JSON.stringify(o.body) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 0) throw new Error(`Zoho: ${j.message ?? r.status}`);
  return j;
}

type PoLine = { item_id: string; quantity: number; quantity_received?: number };

export function sumInTransit(pos: { line_items?: PoLine[] }[], itemToSku: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const po of pos)
    for (const l of po.line_items ?? []) {
      const sku = itemToSku[l.item_id];
      const open = l.quantity - (l.quantity_received ?? 0);
      if (sku && open > 0) out[sku] = (out[sku] ?? 0) + open;
    }
  return out;
}

export function buildPo(vendorId: string, lines: { item_id: string; quantity: number }[], date: string, ref: string) {
  return { vendor_id: vendorId, date, reference_number: ref, notes: "Draft from Freshroots Demand Planner", line_items: lines };
}

async function mapOf(kind: "item" | "vendor") {
  const rows = await db()`select key, zoho_id from zoho_map where kind = ${kind}`;
  return Object.fromEntries(rows.map((r) => [r.key as string, r.zoho_id as string]));
}
const saveMap = (kind: string, key: string, id: string) =>
  db()`insert into zoho_map (kind, key, zoho_id) values (${kind}, ${key}, ${id}) on conflict (kind, key) do update set zoho_id = excluded.zoho_id`;

export async function zohoInTransit(): Promise<Record<string, number>> {
  if (!zohoConnected()) return {};
  const items = await mapOf("item");
  const itemToSku = Object.fromEntries(Object.entries(items).map(([sku, id]) => [id, sku]));
  const list = await zoho("GET", "/purchaseorders", { query: { status: "open", per_page: "200" } });
  const pos = [];
  for (const p of list.purchaseorders ?? []) pos.push((await zoho("GET", `/purchaseorders/${p.purchaseorder_id}`)).purchase_order);
  return sumInTransit(pos, itemToSku);
}

export async function ensureMasterData() {
  const sql = db();
  const skus = await sql`select s.sku_id, s.name, s.uom, s.distributor_id, d.name as vendor from skus s left join distributors d on d.distributor_id = s.distributor_id order by s.sku_id`;
  const items = await mapOf("item");
  const vendors = await mapOf("vendor");
  let newItems = 0, newVendors = 0;
  for (const s of skus) {
    if (!vendors.default) {
      const vname = "Default supplier (assumed)";
      const found = (await zoho("GET", "/contacts", { query: { contact_type: "vendor", contact_name_contains: vname } })).contacts ?? [];
      let id = found.find((c: { contact_name: string }) => c.contact_name === vname)?.contact_id as string | undefined;
      if (!id) { id = (await zoho("POST", "/contacts", { body: { contact_name: vname, contact_type: "vendor" } })).contact.contact_id; newVendors++; }
      await saveMap("vendor", "default", id!);
      vendors.default = id!;
    }
    const sku = s.sku_id as string;
    if (!items[sku]) {
      const found = (await zoho("GET", "/items", { query: { sku } })).items ?? [];
      let id = found.find((i: { sku: string }) => i.sku === sku)?.item_id as string | undefined;
      if (!id) {
        id = (await zoho("POST", "/items", { body: { name: s.name, sku, unit: s.uom ?? "Units", item_type: "inventory", product_type: "goods", rate: 0, purchase_rate: 0 } })).item.item_id;
        newItems++;
      }
      await saveMap("item", sku, id!);
      items[sku] = id!;
    }
  }
  return { items: Object.keys(items).length, vendors: Object.keys(vendors).length, newItems, newVendors };
}

export type PoResult = { vendor: string; rec_ids: number[]; po_id?: string; error?: string };

export async function createDraftPOs(recIds: number[]): Promise<PoResult[]> {
  const sql = db();
  const recs = await sql`select r.id, r.run_id, r.sku_id, r.final_qty, s.distributor_id, d.name as vendor
    from recommendations r join skus s on s.sku_id = r.sku_id left join distributors d on d.distributor_id = s.distributor_id
    where r.id = any(${recIds})`;
  let items = await mapOf("item"), vendors = await mapOf("vendor");
  if (!vendors.default || recs.some((r) => !items[r.sku_id as string])) {
    await ensureMasterData();
    [items, vendors] = [await mapOf("item"), await mapOf("vendor")];
  }
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const groups = new Map<string, typeof recs>();
  groups.set("default", recs);
  const out: PoResult[] = [];
  for (const [dist, rows] of groups) {
    const res: PoResult = { vendor: "Default supplier (assumed)", rec_ids: rows.map((r) => r.id as number) };
    try {
      const body = buildPo(vendors[dist], rows.map((r) => ({ item_id: items[r.sku_id as string], quantity: r.final_qty as number })), date, `Run ${rows[0].run_id}`);
      res.po_id = (await zoho("POST", "/purchaseorders", { body })).purchase_order.purchaseorder_id;
    } catch (e) {
      res.error = (e as Error).message;
    }
    out.push(res);
  }
  return out;
}
