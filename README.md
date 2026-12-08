# Freshroots Demand Planner

Replaces a demand planner's two days a month of SAP-to-Excel work. Twice a week (Mon & Thu, 05:00 IST) it runs the planning rules over sales and inventory, sends routine recommendations and exceptions to the planner, then to procurement, and drafts purchase orders.

- **Rules engine** in plain TypeScript (`src/lib/engine.ts`): 4/12-week averages, festival uplift, stockout / overstock / high-demand rules, perishable limits, exception routing.
- **Gemini** writes the plain-English reasons only (one batched call per run, rule-text fallback).
- **Human loop:** review queue, procurement approval, decision log, Zoho Inventory draft POs (CSV export fallback).
- **Stack:** Next.js (App Router), Neon Postgres, Tailwind, react-three-fiber, framer-motion, Vitest, Playwright.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL, GEMINI_API_KEY, ...
npm run migrate && npm run seed
npm run dev                   # http://localhost:3100
```

## Tests
`npm run check` runs typecheck, lint, unit tests and Playwright e2e. E2E needs a separate test database in `.env.test` and refuses to run against the production one.
