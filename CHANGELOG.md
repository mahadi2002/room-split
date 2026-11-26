# Changelog

## 0.1.1 (2026-11-26)

### Fixed

- An edit that sent only some fields (for example just the amount) wiped the expense's note.
- When two phones saved the same expense at the same instant, the refused save still wrote an "edited" line in the change log.
- Changes made on another phone now show up when you switch tabs or come back to the app; before, only a reload showed them.
- A failed background refresh no longer replaces the screen with an error; the last good data stays.
- Placeholder text is darker (5.3:1 contrast instead of 3.6:1).

## 0.1.0 (2026-11-26)

First demo build, local only.

### Added

- Create a room of 2–8 people and share its private link; pick who you are on each phone.
- Add, edit and delete expenses in whole taka; equal split with the remainder given ৳1 at a time, so balances always total ৳0.
- Balances and the fewest payments to settle; record a payment by bKash or cash.
- History with undo (30 days) and a change log of who did what.
- Bangla and English, with Bangla digits in Bangla mode.
- Home-screen install (web manifest and icons).
- Security: room token stored only as a hash and sent in a header, CSP and other headers on every response, JSON errors without stack traces.
