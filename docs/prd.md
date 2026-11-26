# PRD: Room Split

Version: 0.2 · Date: 2026-11-26 · Gate: **G1 approved 2026-11-26**
**Amendment 1 (owner):** internal demo, runs locally. US-7 (rotate link) moves to "later"; success is measured on the demo, not by 4 weeks of real use.
Idea brief: [idea-brief.md](idea-brief.md)

## Problem and goal

Roommates lose track of shared costs and argue at month end. Goal: every shared cost logged in under 15 seconds, and balances anyone can trust.

## Users

- Roommate (all 4 are equal): adds expenses, records payments, sees balances
- No admin role; any roommate can rotate the room link

## User stories and acceptance criteria

### US-1 Create a room

As the first roommate, I want to create a room with 4 names so that I can share one link.

- Given no room, when I enter a room name and 2-8 member names, then a room is created and I get a private link to share.
- Given a duplicate or empty member name, when I submit, then I see which name to fix.

### US-2 Say who I am on this phone

- Given I open the link the first time, when I pick my name, then this phone remembers it and every change I make is logged with that name.

### US-3 Add an expense

As a roommate, I want to add what I paid so that it counts toward the split.

- Given the room, when I enter amount (whole ৳), what it was for, who paid (default: me) and who shares it (default: everyone), then it is saved and balances update.
- Given amount 0, negative, or above ৳100,000, when I submit, then I see an error and nothing is saved.
- Given I tap Save twice quickly, then only one expense is saved.

### US-4 See balances and how to settle

- Given expenses exist, when I open the room, then I see each person's balance (+ is owed, − owes) and a short list of suggested transfers with the fewest payments ("Rahim pays Karim ৳450").
- Given ৳100 split 3 ways, then shares are ৳34, ৳33, ৳33 and balances still add up to ৳0.

### US-5 Record a payment

- Given a suggested transfer, when I tap "Paid" and confirm the amount and method (bKash or cash), then a settlement is recorded and balances update.

### US-6 Fix mistakes safely

- Given an expense, when I edit or delete it, then the change is logged (who, when, before and after) and a delete can be undone for 30 days.
- Given two phones edit the same expense at once, then the second save is refused with "This changed, reload" instead of silently overwriting.

### US-7 Protect the room

- Given the link leaked, when a roommate taps "Rotate link" and confirms, then the old link stops working and the new link is shown to share.

## MVP vs later

| Story                                    | MVP | Later                  |
| ---------------------------------------- | --- | ---------------------- |
| US-1 to US-6                             | yes |                        |
| US-7 rotate link, rate limiting, deploy  |     | yes (if ever deployed) |
| Repeat monthly costs (rent, Wi-Fi, cook) |     | yes                    |
| Month report / export CSV                |     | yes                    |
| Offline add (sync when back online)      |     | yes                    |
| Receipts, notifications, multiple rooms  |     | maybe                  |

## Non-goals

Moving money or bKash integration, accounts and passwords, other currencies, public listing of rooms.

## Success metrics

- Demo walkthrough works end to end: create a room of 4, add 10 mixed expenses, balances match a hand check, settle up, undo a delete
- Adding an expense takes under 15 seconds (timed once by hand)

## Likely to break

| Input or situation                   | Expected behavior                                                    | Story |
| ------------------------------------ | -------------------------------------------------------------------- | ----- |
| empty or 0 amount, letters in amount | error, nothing saved                                                 | US-3  |
| double tap Save                      | one expense saved (idempotency key)                                  | US-3  |
| uneven split (৳100 / 3)              | ৳34/33/33, total balance ৳0                                          | US-4  |
| very long or Bangla note             | saved and shown in full up to 200 characters, cut with a clear limit | US-3  |
| two phones editing at once           | second save refused, asks to reload                                  | US-6  |
| slow or lost network                 | clear "not saved, retry" message; no silent loss                     | US-3  |
| expense shared by nobody             | error: pick at least one member                                      | US-3  |
| member leaves with a balance         | later: members are fixed at room creation in the demo                | US-1  |
| old link after rotation              | "This link no longer works" page                                     | US-7  |

## Data and privacy

- Stored: room name, first names, amounts, notes, dates, a log of changes. No phone numbers, emails or passwords.
- Retention: kept until a roommate deletes the room (delete wipes everything after a confirm).
- Privacy note on the room page: who can see the data (anyone with the link) and how to delete it.
