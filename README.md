# Room Split


<img src="https://raw.githubusercontent.com/mahadi2002/mahadi2002/main/assets/diagrams/room-split.svg" width="100%" alt="room-split: add an expense → auto-split roommates → who owes what → settle up"/>

[![CI](https://github.com/mahadi2002/room-split/actions/workflows/ci.yml/badge.svg)](https://github.com/mahadi2002/room-split/actions/workflows/ci.yml) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Split shared costs with your roommates and see who owes whom. A small phone web app in English and Bangla, built on Cloudflare Pages and D1.

![Balances on a 360 px phone screen](docs/screenshots/balances-360.png)

## Why

Many shared rooms keep a ruled _khata_ on the wall for shared costs: rice, gas, Wi-Fi, the cook. Settling up at the end of the month turns into arithmetic and arguments. Room Split keeps that book on everyone's phone, splits each cost fairly to the taka, and suggests the fewest payments to settle.

## Features

- **One private link per room.** No accounts and no passwords. Each phone picks "I am …" once.
- **Fair split to the taka.** Equal shares; the leftover taka goes ৳1 at a time to the first members, so balances always total ৳0.
- **Fewest payments to settle**, and a payment dialog for bKash or cash.
- **Safe on bad networks.** Tapping Save twice saves once; two phones editing the same expense get "this changed, reload" instead of overwriting each other.
- **Undo.** Deleted expenses can be restored for 30 days, and a change log shows who did what.
- **Bangla and English**, including Bangla digits typed or shown.
- **Accessible:** keyboard-only use, visible focus, WCAG 2.2 AA contrast; installable to the home screen over https.

## Quick start

You need [Node.js](https://nodejs.org/) (tested on 24) and git. Everything runs locally; no Cloudflare account is needed.

```bash
git clone https://github.com/mahadi2002/room-split.git
cd room-split
npm ci
npm run db:migrate   # creates the local SQLite database under .wrangler/
npm run dev          # builds, then serves on http://127.0.0.1:8060
```

Open http://127.0.0.1:8060.

**Try it:** create a room with a few names → copy the link → pick who you are → add some expenses (the payer defaults to you, shared by everyone) → see the balances and "X pays Y" → tap _Mark paid_ → open _History_ to delete an expense and undo it. The _বাংলা_ button switches the language.

**Testing on a phone on your Wi-Fi:** run `npx wrangler pages dev dist --port 8060 --ip 0.0.0.0` and open `http://<your computer's LAN address>:8060` on the phone. Your OS firewall may ask to allow `workerd`. Over plain http, "Copy link" and home-screen install don't work, because browsers allow both only on https or localhost.

## Deploy your own (Cloudflare, free tier)

Read [SECURITY.md](SECURITY.md) first: anyone with a room link can change that room, and there's no rate limiting or link rotation yet.

```bash
npx wrangler login
npx wrangler d1 create room-split          # copy the printed database_id into wrangler.toml
npx wrangler d1 migrations apply DB --remote
npm run build
npx wrangler pages deploy dist --project-name room-split
```

Wrangler reads the D1 binding from `wrangler.toml`. If the deployed API answers 500, check that the Pages project has the `DB` binding (dashboard → your Pages project → Settings → Bindings). The free tier covers a room or two comfortably (Workers: 100k requests/day; D1: 5M reads and 100k writes/day). Check [Cloudflare's current limits](https://developers.cloudflare.com/d1/platform/limits/) before relying on that.

## Stack

React 19 + Vite (UI) · Cloudflare Pages Functions in TypeScript (API) · D1 / SQLite (data) · zod schemas shared by the UI and the API. Why this stack: [ADR-001](docs/architecture.md#adr-001-stack).

## Project structure

```
src/lib/        split math, room token, request schemas (shared by UI and API)
src/app/        the screens: create room, balances, add/edit expense, history
functions/      Pages Functions: api/ routes (thin) → _lib/ handlers; _middleware.ts security headers
migrations/     D1 schema
public/         web manifest and icons (scripts/make-icons.mjs draws them)
tests/          unit, api (Workers runtime + D1), ui (jsdom), live (real dev server), e2e (Playwright)
docs/           idea brief, PRD, architecture + ADR + threat model, plan, test plan, UI plan, build log
```

## API

The room token travels in the `X-Room` header, never in the URL (servers log URLs). The acting member's id goes in `X-Member`. Errors are JSON `{detail, code}`.

| Method       | Path                              | Purpose                                         |
| ------------ | --------------------------------- | ----------------------------------------------- |
| POST         | `/api/rooms`                      | create a room; returns the token once           |
| GET          | `/api/room`                       | members, expenses, payments, balances, plan     |
| POST         | `/api/room/expenses`              | add (a repeated `idem_key` returns the first)   |
| PATCH/DELETE | `/api/room/expenses/{id}`         | edit with `version` (409 if stale), soft delete |
| POST         | `/api/room/expenses/{id}/restore` | undo a delete within 30 days                    |
| POST         | `/api/room/settlements`           | record a bKash or cash payment                  |
| GET          | `/api/room/log?before=`           | change log, 50 per page                         |

Full contract: [docs/architecture.md](docs/architecture.md#api-contract-under-apiroom-room-token-in-the-x-room-header).

## Tests

| Command            | What it covers                                                                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`         | Vitest: split math, schema, API handlers on a real local D1 (Workers runtime), the add-expense form (jsdom), security headers on a real dev server                                                  |
| `npm run test:e2e` | Playwright: the full flow, keyboard-only use, edit conflicts, restore, offline and slow saves, Bangla mode, axe WCAG 2.2 AA scans, installability. Run `npx playwright install chromium` once first |
| `npm run lint`     | ESLint and Prettier; `npx tsc -b` for types                                                                                                                                                         |

On Windows the browser tests use the installed Microsoft Edge by default; set `PW_CHANNEL=chromium` to use Playwright's Chromium instead.

## Limits

2–8 people per room, amounts ৳1–৳100,000 in whole taka, notes up to 200 characters. Not built yet: link rotation, rate limiting, offline entry, monthly repeating costs, CSV export.

## Contributing

Issues and pull requests are welcome. Please run `npm run lint`, `npx tsc -b`, `npm test` and `npm run test:e2e` before opening a PR, and add a test for any behaviour you change. Security problems: see [SECURITY.md](SECURITY.md).

## Docs

[PRD](docs/prd.md) · [Architecture, ADR and threat model](docs/architecture.md) · [Plan](docs/plan.md) · [Test plan](docs/test-plan.md) · [UI plan](docs/ui.md) · [Build log](docs/build-log.md) · [CHANGELOG](CHANGELOG.md)

Built with the [build-studio](https://github.com/mahadi2002/build-studio) skill for Claude Code.

## License

[Apache License 2.0](LICENSE). Copyright 2026 Mahadi Hasan Tanmay.
