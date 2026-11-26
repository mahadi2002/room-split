# Build log

How Room Split was built: an idea taken through a PRD, architecture and approval gates, then built test-first in three sessions with the [build-studio](https://github.com/mahadi2002/build-studio) skill for Claude Code. Everything happened on 2026-11-26.

## Planning

- Intake → [idea brief](idea-brief.md) (direction A: a private shared link, no logins)
- [PRD](prd.md) → **gate G1 approved**
- [Architecture](architecture.md), ADR-001 (React + Cloudflare Pages Functions + D1) and threat model → **gate G2 approved**
- Amendment 1: an internal demo that runs locally; no domain, no deploy, so no G3/G4. Link rotation and rate limiting moved to "later"
- [Plan](plan.md) (11 tasks in 3 sessions) and [test plan](test-plan.md)

## Session B1: foundations

- T1 setup: Vite + React + TypeScript, Wrangler with a local D1, Vitest (unit and Workers-runtime projects), ESLint + Prettier
- T2 split math (`src/lib/split.ts`): 16 tests, including 300-round property checks; a deliberately planted rounding bug made 2 of them fail
- T3 room token (`src/lib/token.ts`): 6 tests, including a known SHA-256 vector
- T4 schema (`migrations/0001_init.sql`): 18 tests in the Workers runtime on a local D1
- 37 tests passing

## Session B2: the API

- T5 create and read a room: `POST /api/rooms`, `GET /api/room` (balances and suggested transfers)
- T6 expenses: idempotent add (a repeated `idem_key` returns the first, 200), versioned edit (409 on a stale version), soft delete, 30-day restore (410 after)
- T7 settlements (bKash or cash, idempotent) and the change log (50 per page, `?before=`)
- T8 middleware: CSP, `no-referrer`, `nosniff`, `X-Frame-Options: DENY` on every response; JSON 404 for unknown `/api` paths; JSON 500 without a stack trace
- Amendment 2: the room token moved from the URL path to an `X-Room` header, because the dev server logs request paths. The page keeps it in the URL fragment
- Live tests start a real `wrangler pages dev` and check the headers, and that the token never reaches the server log
- 72 tests passing

## Session B3: the phone UI

- T9 screens (`src/app/`): create room, share link, who-am-I, balances and settle-up, add and edit expense, payment dialog, history with undo and change log, Bangla and English. [Token plan](ui.md) written and checked before any styling. 11 form tests (bad amounts, one request per double tap, Save disabled while pending, defaults, server errors); with the guards removed, the double-tap test sent 3 requests and failed
- T10 web manifest and icons; Edge reports no installability errors
- T11 Playwright: a room of 4 → 10 mixed expenses → balances match a hand-checked table → a payment → delete and undo; a keyboard-only run; a bad link; installability
- Found and fixed in the browser: a tiny ৳ glyph (font fallback), cramped Bangla transfer rows, focus lost when a screen swaps (screen headings now take focus)

## Gap testing

- Two edits at the same instant (5 rounds): exactly one wins, the data matches it, balances total ৳0. Without the in-batch guard both returned 200
- Bugs found and fixed:
  - a refused edit still wrote an "edited" log row (10 rows for 5 edits)
  - a partial edit wiped the note (the patch schema reused the note's default)
  - another phone's changes never showed until a reload
  - a failed background refresh blanked the screen
  - placeholder contrast was 3.61:1
- Edge-case browser tests: edit and the conflict message (typed input kept), restore from the change log, 55 log entries → "Show older changes", offline open, offline save and slow save (one request, Saving… disabled), Bangla mode (Bangla digits typed and shown, survives a reload), axe WCAG 2.2 AA scans of every screen in both languages (0 violations; undecided items measured by hand in [ui.md](ui.md))
- `npm audit`: 0 vulnerabilities; runtime dependency licenses all MIT
- Tested on a real Android phone over Wi-Fi. Over plain http, "Copy link" and home-screen install are unavailable by design (both need https)

## Decisions worth knowing

- Money is whole taka. The split remainder goes ৳1 at a time to the first members by id, so balances always total ৳0
- Room token: 16 random bytes; only its SHA-256 hash is stored
- Pinned: React 19.3.1, Vite 8.3.8, TypeScript 6.0.3 (typescript-eslint needs < 6.1), Wrangler 4.168.0, zod 4.6.7, Vitest 5.1.2, `@cloudflare/vitest-plugin` 1.9.2 (`vitest-pool-workers` is deprecated)
- npm 11 install scripts are approved only for `workerd` and `esbuild` (`allowScripts` in package.json)
- Log columns are `before_json` / `after_json` (`before` and `after` are SQLite keywords)

## Not built yet

Link rotation, rate limiting, offline add, monthly repeating costs, CSV export.
