# Architecture: Room Split

Date: 2026-11-26 · Gate: **G2 approved 2026-11-26** (approved together with G1)
**Amendment 1 (owner, 2026-11-26):** demo project for internal use. Runs locally only (`wrangler pages dev` with local D1); no custom domain, no Cloudflare resources, no deploy stage, so no G3 or G4. Link rotation and rate limiting move to "later". A free `*.pages.dev` deploy stays possible later and would go through G3.

## Components and data flow

```
Phone browser (React PWA)
   │  HTTPS, room token in the X-Room header (kept in the page's URL fragment)
   ▼
Cloudflare Pages  ──►  Pages Functions (API, TypeScript)  ──►  D1 (SQLite)
   static UI             validate · rate-limit · log              rooms, members,
                                                                  expenses, settlements, log
Runs locally:  wrangler pages dev  →  http://localhost:8788  (local D1)
```

## Data model (all money in whole taka, integers)

| Table          | Key fields                                                                               | Notes                                                    |
| -------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| rooms          | id, token_hash, name, created_at, deleted_at                                             | token stored only as SHA-256 hash                        |
| members        | id, room_id, name, active                                                                | unique (room_id, name); 2-8 per room                     |
| expenses       | id, room_id, payer_id, amount, note, spent_on, version, created_at, deleted_at, idem_key | unique (room_id, idem_key); `version` for edit conflicts |
| expense_shares | expense_id, member_id                                                                    | who shares this expense (equal split)                    |
| settlements    | id, room_id, from_id, to_id, amount, method, created_at, deleted_at                      | method: bkash or cash                                    |
| log            | id, room_id, actor_name, action, before_json, after_json, at                             | append-only (`before`/`after` are SQLite keywords)       |

Indexes: room_id on every child table; (room_id, spent_on) on expenses. Ownership: every query filters by the room resolved from the token. Retention: until the room is deleted; undo window 30 days on soft deletes.

**Split rule:** share = floor(amount / n); the first (amount mod n) members by id get ৳1 more, so totals always balance to ৳0. **Settle-up:** greedy match of largest debtor to largest creditor (fewest transfers for small groups).

## API contract (under `/api/room`, room token in the `X-Room` header)

**Amendment 2 (B2, 2026-11-26):** the token moved from the URL path to an `X-Room` header, because the dev server (and any host or proxy) logs request paths; the live test proved paths are logged and the token is not. The page keeps the token in the URL fragment (`/#<token>`), which browsers never send to the server. A repeated `idem_key` returns the first record with 200 (not 409). Room delete is "later" with rotation.

| Method | Path                              | Request                                                 | Response                                     | Errors                                                 |
| ------ | --------------------------------- | ------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| POST   | `/api/rooms`                      | name, members[]                                         | room link (token shown once)                 | 422 bad names                                          |
| GET    | `/api/room`                       |                                                         | room, members, balances, suggested transfers | 404 unknown or rotated token                           |
| POST   | `/api/room/expenses`              | payer_id, amount, note, spent_on, share_ids[], idem_key | expense                                      | 422 invalid; repeated idem_key returns the first (200) |
| PATCH  | `/api/room/expenses/{id}`         | fields + version                                        | expense                                      | 409 version changed                                    |
| DELETE | `/api/room/expenses/{id}`         |                                                         | soft delete                                  | 404                                                    |
| POST   | `/api/room/expenses/{id}/restore` |                                                         | expense                                      | 410 past 30 days                                       |
| POST   | `/api/room/settlements`           | from_id, to_id, amount, method, idem_key                | settlement                                   | 422 invalid; repeated idem_key returns the first (200) |
| GET    | `/api/room/log?before=`           |                                                         | 50 entries per page                          |                                                        |
| POST   | `/api/room/rotate`                | confirm: true                                           | new link                                     | (later, amendment 1)                                   |
| DELETE | `/api/room`                       | confirm: room name                                      |                                              | 422 name mismatch (later)                              |

Auth: possession of the room token (`X-Room` header). The acting member comes from the phone's choice (header `X-Member`, a member id) and must belong to the room, else 403. All writes run as one D1 batch and add a log row. Security headers (CSP, `Referrer-Policy: no-referrer`, `nosniff`, `X-Frame-Options: DENY`) are set by `functions/_middleware.ts` on every response; unknown `/api/*` paths return JSON 404 and unexpected errors a JSON 500 without a stack trace.

## ADR-001: Stack

Needs: phone web app, 4 users, small relational data, no realtime (refresh is enough), simple offline later, no AI, ৳0 budget, familiar with React and Python, deadline flexible.

| Stack                                                    | Fit                                                          | Learning cost                          | Free-tier hosting                                                                      | Maturity         | Security track record                       |
| -------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------- |
| **1. React + Cloudflare Pages Functions + D1**           | one host, no cold starts, on a custom domain if you have one | moderate: TypeScript Functions, SQLite | Workers 100k requests/day, D1 5M reads + 100k writes/day, 500 MB/db                    | D1 GA since 2024 | good; small surface, no servers             |
| 2. React (Vercel) + FastAPI (Render) + Supabase Postgres | familiar Python backend                                      | lowest                                 | Render free sleeps when idle (slow first load); Supabase free pauses after 7 days idle | high             | good, but three services and keys to manage |
| 3. React + Supabase only (RPC functions)                 | no backend code                                              | moderate: SQL functions + RLS          | Supabase free; pauses after 7 days idle                                                | high             | good, but a no-login link model fights RLS  |

**Decision: stack 1.** One free host with no sleep or pauses, served on a custom domain or a free `*.pages.dev` address, and the API is small enough that TypeScript Functions are a light lift from React.
**Main trade-off:** backend in TypeScript instead of the team's more familiar Python; D1 is SQLite (fine at this size).
**Revisit when:** more than ~50 rooms, realtime sync wanted, or the daily free limits are approached.
**Versions to pin at build time** (check then, not now): React, Vite, Wrangler, `@cloudflare/workers-types`.
**Hosting (amendment 1):** local only. No DNS, no Cloudflare project. If ever deployed, use the free `*.pages.dev` URL first (G3).

## Threat model (STRIDE, short)

| Threat                 | Example here                      | Mitigation                                                               | Test                        |
| ---------------------- | --------------------------------- | ------------------------------------------------------------------------ | --------------------------- |
| Spoofing               | someone with a leaked link edits  | 128-bit random token, rotate-link, log shows actor                       | rotated token returns 404   |
| Tampering              | edit another room's expense by id | every query filters by token's room                                      | cross-room id returns 404   |
| Repudiation            | "I never deleted that"            | append-only log with before/after                                        | log written on every change |
| Information disclosure | token leaks via referrer or logs  | `Referrer-Policy: no-referrer`; token never logged; only its hash stored | grep logs in test for token |
| Denial of service      | script floods writes              | local demo only: not exposed; rate limiting added if it is ever deployed | n/a for the demo            |
| Elevation of privilege | n/a (no roles)                    |                                                                          |                             |

## Cost

৳0: runs on this PC with local tools. No accounts, no cloud resources, nothing to buy.

## What breaks first

Nothing at demo size. If deployed later: the D1 daily write limit under a flood (add rate limiting then).

## Roles active

- frontend: phone UI, states, Bangla and English copy
- backend + database: Functions API, D1 schema, migrations
- appsec: link token, rate limit, logging without secrets
- qa-sdet: split math, idempotency, conflict tests, one end-to-end flow
- not active: sre (no uptime promise), growth, load-testing, mobile (web app only)
