# UI plan: Room Split (session B3)

**Product:** Room Split. **Audience:** 4 hostel roommates in Bangladesh, on their phones, often on slow mobile data. **Main job:** answer "who owes whom right now?" at a glance, and add an expense in about 10 seconds.

## Token plan

Concept: the shared _khata_. Many hostel rooms keep a ruled exercise book on the wall where everyone writes what they spent. The app looks like a page of that book: pale blue rule lines, the red margin line, amounts in ballpoint blue, "owes" in red ink and "is owed" in green ink.

| Token      | Hex       | Role                                                    |
| ---------- | --------- | ------------------------------------------------------- |
| `--paper`  | `#F4F7F6` | page background (cool off-white, like printed ruling)   |
| `--ink`    | `#1D2B4F` | text and primary buttons (ballpoint blue)               |
| `--rule`   | `#C9D8E2` | rule lines between rows, input borders                  |
| `--margin` | `#C2362F` | the margin line, "owes", errors                         |
| `--owed`   | `#14715A` | "is owed", success                                      |
| `--marker` | `#FFE45C` | highlighter behind suggested transfers (the one accent) |

Type: one family, the system UI stack (`system-ui, "Segoe UI", "Nirmala UI", "Noto Sans Bengali", sans-serif`), so Bangla renders with the phone's own font and nothing is downloaded (the CSP is `'self'` only). Amounts use `tabular-nums`, right-aligned, so columns line up like a ledger. Scale: 0.875 / 1 / 1.25 / 1.75 rem.

Layout: one left-aligned column, at most 32 rem wide, with the red margin line down the left edge on wider screens. A bar at the bottom of the phone screen switches between the three views.

```
| Room 4B · I am Rafi (switch)      EN|বাং |
|‖ Balances                              |
|‖ Rafi (you)                     +৳750  |   green
|‖ Tanim                          −৳250  |   red
|‖ ── Settle up ──────────────────────── |
|‖ Tanim pays Rafi  [৳250]   [Mark paid] |   amount on highlighter
|                                        |
| [ Balances ]  [ Add expense ]  [ History ] |
```

Principles:

1. The balance is the first thing you read. Everything else is quieter.
2. No cards and no shadows. Rows sit on rule lines, like the book.
3. The highlighter is used only on what someone has to pay. Nothing else gets the accent.

**Check (second pass):** the first draft used rounded white cards with a soft shadow on a grey page, plus an indigo accent. That is the generic dashboard look, so I replaced it with ruled rows on paper and moved the single accent onto the transfers. The serif "notebook" heading was dropped too: serif headings on an off-white page are another default, and one system family reads better in Bangla.

## Contrast (WCAG 2.2 AA, measured)

| Pair                          | Ratio   | Note                                                   |
| ----------------------------- | ------- | ------------------------------------------------------ |
| ink on paper                  | 12.90:1 |                                                        |
| ink-soft on paper             | 6.69:1  | secondary text                                         |
| "owes" red on paper           | 5.04:1  |                                                        |
| "is owed" green on paper      | 5.50:1  |                                                        |
| ink on highlighter            | 10.92:1 | axe can't read text on a gradient, so measured by hand |
| white on ink (primary button) | 13.90:1 |                                                        |
| placeholder on white          | 5.27:1  | was 3.61:1, darkened to `#636c80`                      |
| input bottom border on white  | 7.21:1  | non-text, needs 3:1                                    |

Rule lines are decorative and disabled buttons are exempt. The axe scan in `tests/e2e/edge-cases.spec.ts` runs on every screen in both languages and fails on any violation.

## Screens and states

| Screen             | Default                          | Loading              | Empty                                 | Error                                       |
| ------------------ | -------------------------------- | -------------------- | ------------------------------------- | ------------------------------------------- |
| Create room        | name + 2-8 member fields         | "Creating…" disabled | 2 blank member rows                   | field-level messages, server detail         |
| Share link         | link + "Copy link"               |                      |                                       | copy failed → "select and copy it yourself" |
| Who are you        | one button per member            |                      |                                       |                                             |
| Balances           | balances + transfers             | "Opening the room…"  | "No expenses yet. Add the first one." | bad link → "This room link doesn't work"    |
| Add / edit expense | amount, for, paid by, date, who  | "Saving…" disabled   |                                       | per-field messages; 409 → "This changed…"   |
| Record payment     | dialog: amount + bKash or cash   | "Saving…" disabled   |                                       | server detail in the dialog                 |
| History            | expenses + payments + change log | "Loading changes…"   | "Nothing here yet."                   | "Couldn't load. Try again"                  |

Buttons have default, hover, active (pressed), disabled and loading looks. Focus is a 3 px ballpoint-blue ring offset from the control, always visible. Motion: none apart from the press feedback; `prefers-reduced-motion` turns that off too.

## Where state lives

- **URL fragment:** `#<token>` or `#<token>/add` or `#<token>/history`. The fragment never goes to the server, and Back works between views.
- **Server state:** one `GET /api/room` load, refetched after each change. A cache library would be more than this needs: one room, 4 people, refresh is fine (ADR-001).
- **localStorage** (versioned key `rs.v1`, reads wrapped in try/catch): the language and which member "I am" per room. The token itself is never stored there.
