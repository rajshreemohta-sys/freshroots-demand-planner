# Freshroots Demand Planner
Raghav (demand planner) spends 2 days/month pulling SAP data into Excel. Build a web app that runs his rules twice a week, sends routine recs + exceptions to him, then to procurement, then creates draft POs in Zoho. Rules engine = plain code. Gemini only for language.

## Stack
Next.js (App Router, TS, Tailwind) on Vercel · Neon Postgres (already connected; @neondatabase/serverless, plain SQL, migrations in /db) · Gemini API (GEMINI_API_KEY exists) · Zoho Inventory API (India, .in domain) · @react-three/fiber + drei · framer-motion · vitest. No other libraries. No auth: role switch (Raghav / Procurement) in header. Secrets only in .env.local + Vercel env; never commit or print them.

## Data (attached CSVs, filenames may have suffixes; they stand in for the SAP export)
- sku_master: SKU_ID, SKU_Name, Category, Perishability (Low|High), Standard_Reorder_Qty, Unit_of_Measure, Distributor_ID
- distributor_master: Distributor_ID, Distributor_Name, Region, Status
- weekly_sales: SKU_ID, Week (YYYY-Www), Units_Sold
- current_inventory: SKU_ID, Location, Units_On_Hand, As_Of_Date
- calendar: Year, Month, Year_Month, Is_Festival_Month
Seed Neon from these once; don't re-read the CSVs after. Upload page replaces them with new CSVs (same columns).

## Run pipeline (each run = row in runs)
Trigger: "Run now" button + Vercel cron Mon & Thu 05:00 IST ("30 23 * * 0,3" UTC).
1 Validate: required columns, no blanks/negatives, all SKU_IDs exist in sku_master, each SKU has ≥12 weeks. Fail → run=failed, show reason in UI, stop.
2 Zoho open POs → in_transit qty per SKU (0 if Zoho not connected).
3 Per SKU, latest week = max Week: avg4, avg12 (weekly averages). If current OR next month is festival → demand = avg12 × 1.25, else avg12. weeks_cover = (on_hand + in_transit) / demand.
4 Rules (thresholds in editable rules table):
- R1 high demand: avg4 > avg12 × 1.20 → reorder 1.5 × Standard_Reorder_Qty
- R2 stockout: weeks_cover < 6 → reorder Standard_Reorder_Qty now (if R1 also fires, use 1.5×)
- R3 overstock: weeks_cover > 14 → pause next order
- Perishability High: use min 3 / max 4 weeks instead of 6/14; never 1.5×; reorder qty = ceil(4 × demand − on_hand − in_transit)
- none fire → OK, no action
5 Exception (Raghav must decide) if: R1 and R3 both fire; <12 weeks history; latest week differs from avg4 by >50%; or an accepted custom rule matches. Else routine.
6 ONE batched Gemini call per run, JSON out: ≤25-word plain-English reason per flagged SKU. On failure, keep run and use the rule text as reason.
Unit-test steps 3–5.

## Human loop
- Review queue (Raghav): routine items with bulk approve; exceptions one by one. Approve / edit qty / decline. Edits and declines need a reason. Save all to decisions (decision log).
- Procurement: sees Raghav-approved items → Approve → create draft PO in Zoho for the SKU's vendor, store zoho_po_id. Plus "Export PO drafts CSV" fallback.
- Rules page: editable thresholds + assumptions table. "Suggest rules" button → Gemini reads decision-log reasons → up to 3 suggestions (JSON: title, logic, evidence). Raghav accepts/rejects. Accepted custom rules only route SKUs to exceptions; never change quantities automatically.

## Pages
Overview · Review queue · Procurement · Rules · Runs (history + validation errors) · Upload data.
Overview KPIs: stockout-risk SKUs, overstock SKUs, pending approvals, last run time; banner when festival uplift is active.

## Design
Reference: "Materio" dashboard. Light warm off-white bg (#F7F4EF), white cards, 20px radius, soft shadows, pill top nav, huge numbers, isometric 3D hero. Pastels: peach #FFD8BE, butter #FFF1B8, mint #CDEFD8, lavender #E3DCFA, sky #D6EAF8; text #1F1F1F. Not dark. Font: Plus Jakarta Sans.
Hero: isometric 3D warehouse (orthographic camera, drag to orbit): one box stack per SKU, height = weeks_cover, colour = status (mint OK, peach stockout, lavender overstock, butter exception). Hover → SKU card. Lazy-load; static fallback on mobile. Reuse status colours across the app. Subtle framer-motion on cards.

## Setup checks (first)
1 Confirm Neon + Vercel connection; run migrations.
2 Test GEMINI_API_KEY with a 1-line call; list models; use the latest Flash.
3 Zoho: open https://api-console.zoho.in in my browser. I log in myself. Guide me to create a Self Client (scope ZohoInventory.FullAccess.all) and paste Client ID, Secret and grant code into .env.local. You exchange the code for a refresh token (accounts.zoho.in), get org ID, then create the 15 items + 4 vendors idempotently and save their Zoho IDs.

## Build order (⏸ = stop for my OK)
0 Setup checks ⏸
1 Schema, seed, upload, validation
2 Rules engine + tests; print a table of all SKUs: avg4, avg12, demand, weeks_cover, flags, action, qty, routine/exception ⏸
3 Gemini
4 UI + 3D
5 Zoho POs
6 Deploy to Vercel + cron ⏸
Keep code lean, minimal comments, short status updates.
