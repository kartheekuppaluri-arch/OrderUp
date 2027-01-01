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
- Others' changes appear on coming back to the tab, not live.
- A club cannot be renamed at its address, archived or deleted from the app.
- Unfinished orders of someone who left become free; their name stays only on finished work.

### Found by the tests along the way

- A change made within a moment of closing the tab was lost. Unsent changes are now kept until sent.
- Moving in a kitchen with an unusual ticket number failed. Fixed, with a test.

### Known risks

- `npm audit` reports issues in `zod` 3 (slow on hostile input; forms only see the person's own typing and files)
  and in test-only tools. Fixing them means breaking upgrades, left for a separate change.
