# Idea brief: Room Split (working name)

Date: 2026-11-26 · Status: agreed direction A

## The idea in one sentence

Four hostel roommates log shared costs on their phones and always know who owes whom, without anyone signing up.

## Who it is for

- Primary user: the owner and three roommates in one hostel room
- Why they come back: every shared purchase (bazar, Wi-Fi, gas, cleaning), and at month end to settle up

## Problem today

Costs get tracked in heads, WhatsApp messages or a notebook; month-end settling causes arguments and missed amounts.

## Directions considered

| Direction | What it is                                                   | Trade-off                                                                          |
| --------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| A         | Private shared link per room, no logins, every change logged | Cheapest, zero friction; anyone with the link can edit, so the log and undo matter |
| B         | Accounts per roommate                                        | Clear identity; more to build, personal data to protect                            |
| C         | Splitwise or a Google Sheet                                  | No build at all; nothing learned or shipped                                        |

Pick: **A**, because four trusted people share one room and friction kills adoption.

## Weak points and risks

- Splitwise already exists → this wins only on zero sign-up, Bangla, ৳ whole amounts and hostel-style costs. Tested by: do all 4 use it weekly for a month?
- Link leak (screenshot, forwarded message) → long random link, "rotate link" button, edit log with undo.
- "Who did this?" without logins → each phone picks "I am …" once; the log shows it (self-declared, fine among roommates).

## Defaults I filled in (reject any)

- Equal split among the people chosen per expense (default: all 4)
- Whole taka amounts, Bangla and English UI, phone-first web app that can be added to the home screen
- The app records debts only; it never moves money
- Internal demo: runs locally on one PC; no domain, no deploy (amendment 1)

## Not in scope (MVP)

Payments, receipts/photos, notifications, multiple rooms per person, currencies other than ৳.

## Open questions (answer anytime; defaults hold until then)

1. Recurring costs (rent, Wi-Fi, cook's salary): add later as "repeat monthly"?
2. Settling: suggest the fewest transfers (default yes)?
