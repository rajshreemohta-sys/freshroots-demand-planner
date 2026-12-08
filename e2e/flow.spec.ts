import { expect, test } from "@playwright/test";
import { resetDb, sql } from "./db";
import { setGemini } from "./mock-gemini";

test.describe.configure({ mode: "serial" });

test("reset → run → approve SKU001 → procurement approve → export CSV → run again → SKU001 not re-recommended", async ({ page, request }) => {
  await resetDb();
  await setGemini("ok");

  // run from the UI
  await page.goto("/");
  const run = page.waitForResponse((r) => r.url().includes("/api/run") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Run now" }).click();
  expect((await (await run).json()).status).toBe("done");

  // Raghav approves SKU001 (original data: R1+R2 → 1.5 × 500 = 750)
  await page.goto("/review");
  const row = page.locator("#sku-SKU001");
  await expect(row).toContainText("Reorder 750");
  await expect(row).toContainText("Mock reason");
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(row).toHaveCount(0);

  // Procurement approves
  await page.goto("/procurement");
  await page.getByRole("button", { name: "Procurement", exact: true }).click();
  await expect(page.getByText("Mango Drink 200ml")).toBeVisible();
  await expect(page.getByText("Supplier: Default supplier (assumed)")).toBeVisible();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Approved, not yet received" })).toBeVisible();

  // CSV export has the order
  const csv = await (await request.get("/api/procurement/export")).text();
  expect(csv.split("\n")[0]).toContain("Supplier");
  expect(csv).toContain('"SKU001","Freshroots Mango Drink 200ml","750"');

  // run again: the approved 750 counts as in transit, so SKU001 is not recommended again
  const again = await request.post("/api/run");
  expect((await again.json()).status).toBe("done");
  const latest = await sql()`select action, qty, in_transit, status, kind from recommendations where sku_id = 'SKU001' order by id desc limit 1`;
  expect(latest[0]).toMatchObject({ action: "ok", qty: 0, in_transit: 750, status: "none", kind: "ok" });
  const pending = await sql()`select count(*)::int c from recommendations where sku_id = 'SKU001' and status = 'pending'`;
  expect(pending[0].c).toBe(0);
  await page.goto("/review");
  await expect(page.locator("#sku-SKU001")).toHaveCount(0);
});

test("a new run supersedes older pending recommendations for the same SKU", async ({ request }) => {
  await resetDb();
  await setGemini("ok");
  await request.post("/api/run");
  await request.post("/api/run");
  const rows = await sql()`select status, count(*)::int c from recommendations where sku_id = 'SKU003' group by status order by status`;
  expect(Object.fromEntries(rows.map((r) => [r.status, r.c]))).toEqual({ pending: 1, superseded: 1 });
});

test("an acknowledged pause carries forward while still overstock, and re-asks when the status changes", async ({ page, request }) => {
  await resetDb();
  await setGemini("ok");
  await request.post("/api/run");
  await page.goto("/review");
  const row = page.locator("#sku-SKU006");
  await row.getByRole("button", { name: "Acknowledge pause" }).click();
  await expect(row).toHaveCount(0);

  const again = await (await request.post("/api/run")).json();
  expect(again.summary.carried_pauses).toBe(1);
  const [carried] = await sql()`select status, action, final_qty from recommendations where sku_id = 'SKU006' and run_id = ${again.id}`;
  expect(carried).toMatchObject({ status: "raghav_approved", action: "pause", final_qty: 0 });
  expect((await sql()`select count(*)::int c from decisions where sku_id = 'SKU006' and decision = 'carry_forward'`)[0].c).toBe(1);
  await page.goto("/review");
  await expect(page.locator("#sku-SKU006")).toHaveCount(0);

  // stock drops: no longer overstock → it is a new situation, so Raghav is asked again
  await sql()`update inventory set units = 100 where sku_id = 'SKU006'`;
  const third = await (await request.post("/api/run")).json();
  const [now] = await sql()`select status, action from recommendations where sku_id = 'SKU006' and run_id = ${third.id}`;
  expect(now).toMatchObject({ status: "pending", action: "reorder" });
  await page.goto("/review");
  await expect(page.locator("#sku-SKU006")).toContainText("Reorder");
});

test("R1 does not stack a new reorder on top of an open approved order", async ({ request }) => {
  await resetDb();
  await setGemini("ok");
  const first = await (await request.post("/api/run")).json();
  const [rec] = await sql()`select id from recommendations where sku_id = 'SKU001' and run_id = ${first.id}`;
  await request.post("/api/review", { data: { ids: [rec.id], decision: "approve", role: "Raghav" } });
  const second = await (await request.post("/api/run")).json();
  const [r] = await sql()`select flags, action, qty, status from recommendations where sku_id = 'SKU001' and run_id = ${second.id}`;
  expect(r.flags).toContain("R1");
  expect(r).toMatchObject({ action: "ok", qty: 0, status: "none" });
});
