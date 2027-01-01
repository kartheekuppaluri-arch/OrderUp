# Progress

Where the work stands, and why things are the way they are. Update this with every increment.

## Phase 0: safety net — done

| Item | How it is checked |
| --- | --- |
| Landing page locked | `npm run test:landing`: 30 pictures at 1440, 820 and 390 px, full markup, links, behaviour. Zero pixels may differ. Recorded from commit `5213a85` before any change |
| The lock works | Making the shared button one pixel taller failed it (12,739 pixels differed) |
| Two tabs overwrote each other | `twoTabs.test.ts` and a two-tab browser test |
| Failed saves were silent | A warning stays on screen with "Download a copy" and "Try saving again"; tested with a really full browser store |
| Serving an 86'd order kept the blocker | Cleared on serving, and on reopening orders served by older versions |
| Landing visitors downloaded the whole app | First script went from 911 KB to 612 KB; the kitchen is a separate 306 KB, fetched when someone reaches for a link to it |
| Automatic checks | `.github/workflows/checks.yml` |

Also fixed on the way: a half-typed form was wiped when the project list changed; a project's location
could not be cleared; looking at the weather silently edited the project.

### Decisions

- **The landing lock compares with a commit, not only with stored pictures.** Systems draw text
  differently, so CI rebuilds the locked commit and records it on the same machine first. Windows
  pictures are stored for local runs. `tests/browser/landing/REFERENCE` moves only when the owner asks
  for a landing page change.
- **The store no longer knows where it is kept.** `kitchenKeeper.ts` is the seam: this browser is one
  keeper, a shared club is another. The screens did not change.
- **Forms save only what was changed**, so another person's edit to a different field survives.

## Phase 1: the shared kitchen

Four words with exact meanings: **implemented** (the code exists), **locally tested** (automatic tests pass
against a real Supabase on a developer's computer), **externally configured** (your accounts are connected),
**production-verified** (seen working on the live site).

| Item | Implemented | Locally tested | Externally configured | Production-verified |
| --- | --- | --- | --- | --- |
| Clubs, memberships, isolation between clubs | yes | yes | no | no |
| Owner, organiser, member; leads per event | yes | yes | no | no |
| Till, Sponsors and Guest List keys (given, not used yet) | yes | yes | no | no |
| Invitations, group links with approval, chefs without accounts | yes | yes | no | no |
| Email link and code sign-in | yes | yes, with a local mailbox | no | no |
| Google sign-in | yes | **no**, needs a real Google client | no | no |
| Two people changing the same thing; offline; closed tabs | yes | yes | no | no |
| Moving a browser kitchen in, and out again | yes | yes | no | no |
| Backup and restore | yes | yes, including a full wipe and restore | no | no |
| Staging and database update by button; keep-awake job | yes | **no**, needs your accounts | no | no |

What is needed from the owner is in [SETUP.md](./SETUP.md).

### Not built, on purpose or not yet

- The app sends no invitation emails. Links are shared by the person who invites.
- A club cannot be renamed at its address, archived or deleted from the app.
- Unfinished orders of someone who left become free; their name stays only on finished work.

### Found by the tests along the way

- A change made within a moment of closing the tab was lost. Unsent changes are now kept until sent.
- Moving in a kitchen with an unusual ticket number failed. Fixed, with a test.

### Known risks

- `npm audit` reports issues in `zod` 3 (slow on hostile input; forms only see the person's own typing and files)
  and in test-only tools. Fixing them means breaking upgrades, left for a separate change.

## Phase 2: the live board

Implemented and locally tested. Not externally configured or production-verified.

| Done when | How it is checked |
| --- | --- |
| A ticket moved on one phone moves on another within about two seconds | `live.spec.ts`, two phone-sized browsers, with a two-second limit |
| Twenty people press Mine at once and exactly one gets the order | `live.test.ts` |
| Fifty orders created at once have fifty numbers | `live.test.ts` |
| An out-of-date edit is never saved silently | `club.spec.ts`, `rules.test.ts` |

Also: offers that wait for a yes, a "For you" list on the Overview, "Only mine" in the Kitchen.

- The roadmap asks for a pause here, so that two or three real clubs can run an event before more is
  built. The owner asked to continue while the tests pass. The advice stands: a real club's experience
  should still decide the order of Phases 4 to 6.
- The very first live signal after the database service restarts can be missed. The app looks again four
  seconds after connecting for that reason.

## Phase 3: running an event

Implemented and locally tested. Not externally configured or production-verified.

| Done when | How it is checked |
| --- | --- |
| Serving an order releases those waiting on it, and a circle is refused | `event.test.ts`, also with two people closing the circle at once |
| Every warning names its evidence and offers an action | `eventPages.test.ts` checks every readiness question; `event.spec.ts` follows one to its order and back |
| An order 86'd before its deadline never becomes burnt | `event.test.ts`, `eventWork.test.ts` |
| A new member finds what to do within ten seconds | **Partly.** A test proves that the first free order is on the first screen of a phone, with one button. Watching real people is still to do, and only the owner can |

Built: Today (the line-up), Events with list, month and agenda, an event page with its prep sheet and
readiness, The Pass, stations, checklists, comments, waiting orders, burnt orders with ways out, and optional promises.

- In a club, Today replaces the Overview, and Kitchen Intelligence is linked from Events. The demo is unchanged.
- Found by the browser tests: the app sent one field on creation that the database did not accept, so every
  new order was refused. Fixed before it was pushed, with a test that creates things exactly as the app does.

### Not built

- Pulling a ticket sideways as a quiet signal. Comments and 86 cover the need for now.
- Attachments on orders (file storage comes with Phase 4), mentions in comments, repeating orders, and custom board stages.

## Phase 4: the Till

Implemented and locally tested, including receipt storage in a local Supabase. Not externally configured or
production-verified.

| Done when | How it is checked |
| --- | --- |
| Totals on every screen and export match the ledger to the paisa | `till.test.ts` (unit) compares running balance, debts, budgets and both spreadsheets with the same sums |
| Nobody can approve their own expense by any route | `till.test.ts` (database): through every function, by writing to the tables, by changing payer or amount afterwards |
| A receipt link stops working soon, and never works for outsiders | The app makes no links at all. A one-second link made by hand is tested to expire; other members, outsiders and visitors can neither open a receipt nor make a link |
| Without the Till key no amount appears anywhere | A secret amount is searched for in everything an ordinary member and an organiser can read, and in two browsers |

- Backups now include receipts, each encrypted. A full wipe and restore was done locally with them.
- Receipts need about 0.1 to 0.3 MB each, so the free gigabyte holds several thousand.

### Not built, on purpose or not yet

- Payments, bank details, several currencies, and limits above which two approvals are needed.
- Files nobody attached in the end stay in storage, private, until someone cleans them up.
- An expense sent in by someone else for a person without an account can only be corrected by who sent it.

## Phase 5: Sponsors

Implemented and locally tested. Not externally configured or production-verified.

| Done when | How it is checked |
| --- | --- |
| Estimated, pledged and received money are never added together | `sponsors.test.ts` (unit), and the page shows them side by side with what each one means |
| Every promise leads to a real order, and a late order puts its promise at risk | `sponsors.test.ts` (both): made together or not at all, and seven cases of risk; `sponsors.spec.ts` follows one from promise to served |
| A report for one sponsor can be sent as a single page | `sponsors.spec.ts` prints it and counts the pages, and looks for anything internal. That is a report with one promise; a very long list, or several large photos, can take more |

### Not built, on purpose or not yet

- Sending emails to sponsors. The report is copied or saved as a PDF and sent by a person.
- Own pipeline stages, tags, payment schedules with several dates, and approval of proof by a second person.
- Files that were sent but never attached stay in storage, private, as with receipts.

## Phase 6: Service day

### First half: run of show, places and loans

Implemented and locally tested. Not externally configured or production-verified.

| What | How it is checked |
| --- | --- |
| Timed sessions, with clashes of room, person and booked hours named | `service.test.ts` (unit), `service.spec.ts` |
| Running late moves the rest of the day once, however many press | `service.test.ts` (database): three at once, one succeeds |
| The service screen follows within seconds, and says when it lost its connection | `service.spec.ts` with two devices |
| A booking needs hours and a confirmation, and readiness reads it | `service.test.ts` (database), `service.spec.ts` |
| Borrowed things: who has them, when they go back, and a word about anything missing | `service.test.ts` (database), `service.spec.ts` |

### Second half: guests

Implemented and locally tested, and **switched off**. Not externally configured or production-verified.

| Done when | How it is checked |
| --- | --- |
| One hundred people try for the last ten places and exactly ten succeed | `guests.test.ts` (database), a hundred at once |
| One ticket scanned on two phones together is admitted once | `guests.test.ts`: eight scans at once through four passes, one gets in |
| A scan answers in under a second on ordinary mobile data | Partly: `guests.spec.ts` adds 300 ms of travel to the local database. A real phone on a real network is still to be tried |
| A QR code reveals nothing about its guest | `guests.test.ts`: it opens neither the guest's page nor another event |
| Legal advice on guests under 18 has been received and followed | **Open. Needs the owner.** Until then the switch stays off, and the form takes only people who say they are 18 or older |
| Google Calendar is tested with a real account | **Open. Needs the owner's account** |

Not built: email to guests, teams or groups, uploading a list, scanning without a connection, and an inventory of the club's
own equipment.

## Phase 7: Closing the kitchen

Implemented and locally tested. Not externally configured or production-verified.

| Done when | How it is checked |
| --- | --- |
| A new committee can restart last year's event in one sitting, without asking the old one | `closing.spec.ts`: from the recipe to a planned event in one dialog. Whether real people manage is still to be tried |
| Reusing a recipe never changes the original | `closing.test.ts`: the recipe is identical after the copy is edited and both events are deleted |
| No handover completes while an open order, debt or sponsor promise has no owner | `closing.test.ts` and `closing.spec.ts`. For debts see ARCHITECTURE |

Also there: last orders, the searchable Recipe Book, comparing two events, and a report for the college that leaves out what
went wrong.

### Not built, on purpose or not yet

- Photos and files in a recipe, tags, and turning a lesson into a checklist item by itself.
- Guest numbers are typed in, not taken from the door, while guests are switched off.
- A handover for a whole committee at once. Each person hands over their own ring.

### Found by the tests along the way

- An order added in the same moment as the closing got in. Both now take turns.
- On phones, the bottom bar came back under the finger when a tap on a button ended typing, and took the tap. It now waits.
- A change could wait unsent without a word: a reading that was already on its way when a sending failed ended the retries
  and took the warning away. An answer now makes waiting changes try again, and only their arrival ends the warning.
- Browser tests left their pages open, which slowed down the ones after them until one ran out of time. Each puts its own away.
- The landing comparison failed on slow machines with the locked page itself, because of how parts moved by scrolling were
  painted. Reproduced on a slowed-down Linux copy: 8 of 30 runs failed. The check now makes the browser paint afresh before
  each picture, and 30 of 30 passed there. Because the locked page also rounds a few pixels differently now and then, a picture
  may be painted up to four times. Zero pixels may still differ, and letters 0.3 px further apart still fail it. The stored pictures were recorded again from the locked commit; the page is unchanged.
