# Plan: Room Split (internal demo)

Date: 2026-11-26 · G1 and G2 approved; amendment 1 (local demo) applies.
Build is split into 3 sessions so each fits one usage window. Each task: write test → run (fails) → implement → run (passes) → commit.

## Files

```
room-split/
  package.json, package-lock.json, tsconfig.json, vite.config.ts, wrangler.toml, eslint.config.js, .gitignore
  migrations/0001_init.sql
  src/lib/split.ts        pure money math, shared by UI and API
  src/lib/token.ts        room token create + hash
  src/lib/schema.ts       zod request schemas, shared by UI and API
  functions/api/rooms.ts                          POST create room
  functions/api/r/[token]/index.ts                GET room
  functions/api/r/[token]/expenses/index.ts       POST add
  functions/api/r/[token]/expenses/[id].ts        PATCH edit, DELETE soft delete
  functions/api/r/[token]/expenses/[id]/restore.ts
  functions/api/r/[token]/settlements.ts
  functions/api/r/[token]/log.ts
  functions/_lib/db.ts    room lookup by token hash, log writer
  public/_headers         security headers
  src/ui/...              React screens
  tests/unit/*.test.ts, tests/api/*.test.ts, tests/e2e/room.spec.ts
```

Versions pinned in T1 (checked 2026-11-26): React 19.3.1, Vite 8.3.8, TypeScript 6.0.3 (typescript-eslint needs < 6.1), Wrangler 4.168.0, zod 4.6.7, Vitest 5.1.2, `@cloudflare/vitest-plugin` 1.9.2 (`vitest-pool-workers` is deprecated). Playwright is pinned in B3.

## Session B1: foundation and money math

**T1 Project setup.** `git init`, Vite React TS, Wrangler with a local D1 binding `DB`, ESLint + Prettier, Vitest, one smoke test. Serve it on port 8060.
Check: `npm run lint && npm test` green; the dev server answers on http://127.0.0.1:8060.

**T2 Split math** in `src/lib/split.ts`:

- `shares(amount: number, memberIds: number[]): Map<number, number>`
- `balances(members, expenses, settlements): Map<number, number>`
- `settleUp(balances: Map<number, number>): { from: number; to: number; amount: number }[]`
  Tests: `shares(100,[1,2,3])` → 34/33/33; every result sums to the amount; balances always sum to 0; settleUp for 4 people returns at most 3 transfers and clears all balances; all-zero balances → `[]`.
  Check: `npx vitest run tests/unit/split.test.ts`.

**T3 Token** in `src/lib/token.ts`: `newToken(): string` (16 random bytes, base64url, 22 chars), `hashToken(t: string): Promise<string>` (SHA-256 hex).
Tests: length 22, URL-safe characters only, 1,000 tokens all unique, same input same hash.

**T4 Schema** `migrations/0001_init.sql` (tables from architecture.md, unique (room_id, name) on members, unique (room_id, idem_key) on expenses and settlements).
Tests (API pool, local D1): migration applies; duplicate member name and duplicate idem_key are rejected by the database.
Check: `npx wrangler d1 migrations apply DB --local` then `npx vitest run tests/api/schema.test.ts`.

## Session B2: API and security basics

**T5 Create and read a room.** POST `/api/rooms` (2-8 unique names, room name 1-40 chars), GET `/api/r/{token}` (room, members, balances, suggested transfers). Validate with `src/lib/schema.ts`.
Tests: valid room → 201 with token once; 1 or 9 names → 422; duplicate names → 422; unknown token → 404; the response for GET never contains the token hash.

**T6 Expenses.** POST add (idem_key), PATCH edit (version), DELETE soft delete, POST restore (30 days). Every query filters by the token's room. Each change writes a log row.
Tests: amount 0, -5, 100001, "12a" → 422; same idem_key twice → one row, second call returns the first; PATCH with old version → 409; another room's expense id → 404; restore at day 31 → 410; note of 201 chars → 422; Bangla note round-trips unchanged.

**T7 Settlements and log.** POST settlement (bkash or cash, idem_key); GET log, 50 per page.
Tests: settlement moves both balances; method "card" → 422; log page 2 starts after page 1.

**T8 Security headers** in `public/_headers`: CSP (self only), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`.
Tests: fetch `/` and `/api/r/{token}` on `wrangler pages dev` and assert each header; the server log never prints a token (grep the dev log in the test).

## Session B3: UI and end-to-end

**T9 Screens** (frontend role rules: token plan first, all 7 states, 360 px, keyboard): create room, pick "I am …", add expense (defaults: payer = me, shares = everyone), balances + suggested transfers, record payment, history with undo, Bangla/English toggle, privacy note.
Tests: Testing Library for the add form (bad amount shows the error, double tap sends one request, Save disabled while pending).

**T10 Home-screen app**: web manifest and icons (no service worker yet; offline is "later").
Check: Lighthouse installability on http://127.0.0.1:8060.

**T11 End-to-end** `tests/e2e/room.spec.ts` (Playwright on `wrangler pages dev`): create a room of 4 → add 10 mixed expenses → balances match a precomputed table → record a settlement → delete and undo an expense.
Check: `npx playwright test`; screenshot of balances at 360 px.

**Finish:** README (`templates/readme.md`: quick start, demo walkthrough), CHANGELOG 0.1.0, build log updated.

## Likely to bite (untested inputs most likely to hurt a user)

| Input                                   | Task that tests it                       |
| --------------------------------------- | ---------------------------------------- |
| double tap Save on a slow network       | T6 (idem_key), T9 (UI sends one request) |
| ৳100 split 3 ways, totals not ৳0        | T2                                       |
| two phones editing the same expense     | T6 (version conflict → 409)              |
| long or Bangla note                     | T6                                       |
| expense with an empty "who shares" list | T6 (422: at least one member)            |

## Not in this build (amendment 1)

Link rotation, rate limiting, deploy, monitoring, backups. If the demo is ever deployed, those come back with G3 and G4.
