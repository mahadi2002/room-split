# Test plan: Room Split (internal demo)

Date: 2026-11-26 · PRD: [prd.md](prd.md) · Plan: [plan.md](plan.md)

## Levels and tools

| Level                        | Tool                                     | Runs where | Command                     |
| ---------------------------- | ---------------------------------------- | ---------- | --------------------------- |
| Unit                         | Vitest                                   | local      | `npx vitest run tests/unit` |
| Integration (API + local D1) | Vitest + `@cloudflare/vitest-plugin`     | local      | `npx vitest run tests/api`  |
| Component                    | Vitest + Testing Library                 | local      | `npx vitest run src`        |
| End-to-end                   | Playwright on `wrangler pages dev`       | local      | `npx playwright test`       |
| Security scan                | `npm audit --omit=dev`, header test (T8) | local      | `npm audit --omit=dev`      |
| Load                         | none (demo, 4 users)                     |            |                             |

All levels together: `npm test` (unit + API + component), then `npx playwright test`.

## Coverage by story

| Story                       | Unit | Integration       | E2E | Notes                            |
| --------------------------- | ---- | ----------------- | --- | -------------------------------- |
| US-1 create room            |      | T5                | T11 | 2-8 unique names                 |
| US-2 pick "I am …"          |      | T6 (actor in log) | T11 | stored per phone in localStorage |
| US-3 add expense            | T2   | T6                | T11 | limits, idem_key, Bangla note    |
| US-4 balances and settle-up | T2   | T5                | T11 | sums to ৳0, ≤ n-1 transfers      |
| US-5 record payment         | T2   | T7                | T11 | bkash or cash only               |
| US-6 edit, delete, undo     |      | T6, T7            | T11 | version conflict, 30-day restore |

## Likely to break (from the PRD)

| Input                       | Test name                                                     | Level                   |
| --------------------------- | ------------------------------------------------------------- | ----------------------- |
| amount 0, -5, 100001, "12a" | `rejects out-of-range and non-numeric amounts`                | Integration             |
| double tap Save             | `same idem_key saves once` / `save button sends one request`  | Integration / Component |
| ৳100 split 3 ways           | `shares 100 across 3 as 34/33/33`                             | Unit                    |
| two phones editing at once  | `stale version returns 409`                                   | Integration             |
| 201-char note, Bangla note  | `rejects note over 200 chars` / `keeps Bangla note unchanged` | Integration             |
| nobody shares the expense   | `requires at least one sharer`                                | Integration             |
| unknown token               | `unknown token returns 404`                                   | Integration             |

## Access boundaries (no logins; the room token is the key)

- [ ] unknown token → 404
- [ ] another room's expense id with a valid token → 404
- [ ] responses never include the token hash
- [ ] the dev server log never prints a token

## Test data

Each API test applies the migration to a fresh local D1 and seeds its own room with fake names (A, B, C, D). No real names or data. E2E uses a fresh local database per run.

## Pass criteria

- All tests green on the commit being demoed
- `npm audit --omit=dev` shows no high or critical issue (or a written reason)
- Demo walkthrough (PRD success metric) done by hand once, with a 360 px screenshot
