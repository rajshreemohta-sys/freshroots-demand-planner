import { expect, test } from "@playwright/test";
import { resetDb, sql } from "./db";
import { setGemini } from "./mock-gemini";

test.describe.configure({ mode: "serial" });

test("bad CSV upload fails cleanly and leaves the data untouched", async ({ page, request }) => {
  await resetDb();
  await page.goto("/upload");
  await page.setInputFiles('input[type="file"]', { name: "sku_master.csv", mimeType: "text/csv", buffer: Buffer.from("SKU_ID,Name\nX,y\n") });
  await page.getByRole("button", { name: "Replace data" }).click();
  await expect(page.getByText(/missing required columns/)).toBeVisible();
  expect((await sql()`select count(*)::int c from skus`)[0].c).toBe(15);

  await page.setInputFiles('input[type="file"]', { name: "notes.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") });
  await page.getByRole("button", { name: "Replace data" }).click();
  await expect(page.getByText(/Unrecognised file/)).toBeVisible();

  // malformed values: the upload is accepted, but the run fails with a readable reason and no recommendations
  const csv = "SKU_ID,Week,Units_Sold\nSKU001,2026-W40,\nSKU001,2026-W41,-5\nSKU999,2026-W41,10\n";
  await page.setInputFiles('input[type="file"]', { name: "weekly_sales.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Replace data" }).click();
  await expect(page.getByText("Validation would fail the next run:")).toBeVisible();
  const res = await request.post("/api/run");
  const body = await res.json();
  expect(body.status).toBe("failed");
  expect(body.errors.join("\n")).toMatch(/blank or invalid Units_Sold/);
  expect(body.errors.join("\n")).toMatch(/negative Units_Sold/);
  expect(body.errors.join("\n")).toMatch(/not in sku_master: SKU999/);
  expect((await sql()`select count(*)::int c from recommendations`)[0].c).toBe(0);
  await page.goto("/runs");
  await expect(page.getByText("failed", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/blank or invalid Units_Sold/)).toBeVisible();
});

test("demo scenario creates 3 exceptions, reset restores the original data", async ({ page }) => {
  await resetDb();
  await setGemini("ok");
  await page.goto("/upload");
  await page.getByRole("button", { name: "Load demo scenario" }).click();
  await expect(page.getByText(/Demo scenario loaded/)).toBeVisible();
  await page.goto("/");
  const run = page.waitForResponse((r) => r.url().includes("/api/run") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Run now" }).click();
  expect((await (await run).json()).status).toBe("done");

  await page.goto("/review");
  await expect(page.getByRole("heading", { name: /Needs your decision/ })).toContainText("(3)");
  for (const id of ["SKU016", "SKU017", "SKU018"]) await expect(page.locator(`#sku-${id}`)).toContainText("Why it needs you");
  await expect(page.locator("#sku-SKU016")).toContainText("only 6 weeks of history");
  await expect(page.locator("#sku-SKU017")).toContainText("R1 high demand and R3 overstock both fire");
  await expect(page.locator("#sku-SKU018")).toContainText("differs from 4-week average");

  await page.goto("/upload");
  await page.getByRole("button", { name: "Reset to original data" }).click();
  await expect(page.getByText(/Original data restored/)).toBeVisible();
  expect((await sql()`select count(*)::int c from skus`)[0].c).toBe(15);
});

test("cron route without the secret returns 401", async ({ request }) => {
  expect((await request.get("/api/cron")).status()).toBe(401);
  expect((await request.get("/api/cron", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  await resetDb();
  await setGemini("ok");
  const ok = await request.get("/api/cron", { headers: { authorization: "Bearer e2e-secret" } });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).status).toBe("done");
});

test("Gemini failure falls back to rule text and the run still succeeds", async ({ page, request }) => {
  await resetDb();
  await setGemini("fail");
  try {
    const body = await (await request.post("/api/run")).json();
    expect(body.status).toBe("done");
    expect(body.summary.gemini).toBe(false);
    const [rec] = await sql()`select reason from recommendations where sku_id = 'SKU001' order by id desc limit 1`;
    expect(rec.reason).toContain("R2 stockout risk");
    expect(rec.reason).not.toContain("Mock reason");
    await page.goto("/review");
    await expect(page.locator("#sku-SKU001")).toContainText("R2 stockout risk");
    // perishables fall back to text that names only the crossed limit
    const [per] = await sql()`select reason from recommendations where sku_id = 'SKU004' order by id desc limit 1`;
    expect(per.reason).toContain("below the 3-week minimum for perishables");
    expect(per.reason).not.toMatch(/4-week maximum/);
  } finally {
    await setGemini("ok");
  }
});

test("with Gemini up, perishable reasons name only the crossed limit", async ({ request }) => {
  await resetDb();
  await setGemini("ok");
  const body = await (await request.post("/api/run")).json();
  expect(body.summary.gemini).toBe(true);
  const r = Object.fromEntries((await sql()`select sku_id, reason from recommendations where sku_id in ('SKU004', 'SKU007') and run_id = ${body.id}`).map((x) => [x.sku_id, x.reason]));
  expect(r.SKU004).toBe("Mock reason for SKU004: cover is below the 3-week minimum for perishables.");
  expect(r.SKU007).toBe("Mock reason for SKU007: cover is above the 4-week maximum for perishables.");
});

test("rules page inputs show the saved values on load", async ({ page }) => {
  await resetDb();
  await sql()`update rules set value = 7 where key = 'stockout_weeks'`;
  try {
    await page.goto("/rules");
    for (const r of await sql()`select label, value from rules`) await expect(page.getByLabel(r.label as string, { exact: true })).toHaveValue(String(r.value));
    await expect(page.getByLabel("R2 stockout: weeks cover <", { exact: true })).toHaveValue("7");
  } finally {
    await sql()`update rules set value = 6 where key = 'stockout_weeks'`;
  }
});
