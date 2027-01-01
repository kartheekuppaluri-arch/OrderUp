# How ORDER UP is built

Three things live in one web app:

| Where | What | Kept in |
| --- | --- | --- |
| `/` | Landing page, **locked**. `npm run test:landing` fails on any change | Nothing |
| `/app` | Demo kitchen, no account | This browser |
| `/k/<club>` | A real club's shared kitchen | Supabase (PostgreSQL) |

The demo and a club show the **same screens**. Only what sits underneath differs.

```text
screens ── useKitchenStore ── KitchenKeeper ─┬─ localKeeper   this browser
                                             └─ clubKeeper    data-layer/ ── Supabase
```

## The data layer (`src/data-layer/`)

Only `supabase.ts` imports the Supabase library. Replacing Supabase means rewriting this folder and
the sign-in settings; the tables, rules and functions are plain PostgreSQL in `supabase/migrations`.

- `account.ts` signs people in. `clubs.ts` holds every call to the database. `errors.ts` turns its
  refusals into five kinds a screen can act on: offline, signed out, gone, clash, refused.
- `clubKeeper.ts` shows a change at once, sends it in the background and keeps the order of changes.
  Unsent changes survive a lost connection and a closed tab. Each batch has an id the database
  remembers, so sending it twice does it once.

## Who may do what

The database decides, with row level security, column grants and triggers. Screens only hide what
would be refused. `src/store/clubContext.ts` (`useRights`) mirrors the rules for that purpose.

| | Member | Event lead | Organiser | Owner |
| --- | --- | --- | --- | --- |
| See the club | yes | yes | yes | yes |
| Take an order, move their own | yes | yes | yes | yes |
| Hand out orders and set dates | | their events | all | all |
| Projects, crew, invitations | | | yes | yes |
| Roles, keys, handing over | | | | yes |

- A **lead** is not a role: it is a member trusted with one event.
- **Keys** (Till, Sponsors, Guest List) are separate from roles on purpose, so an organiser does not
  see money or guest details by default. They can be given already; nothing uses them yet.
- A **chef without an account** is a name that can be given orders. An invitation can later turn that
  name into an account, with its orders.
- There is always exactly one owner.

## Two people at once

A change says which fields it sets and what they were. Different fields both survive. If somebody else
already changed the *same* field, nothing is written and the person is asked which one to keep.
Ticket numbers are given out by the database, so two people cannot get the same one.

## Offers and notices

Work given to someone with an account is an *offer* until they take it, start it, or say no. The database
decides that, so nobody can accept for somebody else. `notices` tell one person what concerns them; they
point at records and never repeat their contents.

## History

`activity` is written by the database, with the real author, and nobody can edit it. Imported entries
have no author and say so.

## Decisions worth keeping

- **Invitation links are shown once.** Only a fingerprint is stored, so a leaked database opens no door.
- **Live signals are empty.** The database says "something changed in this club" and each device then
  reads it with its own rights, because an open connection can outlive a membership by up to an hour.
  Devices also look again shortly after connecting, every three minutes, and every half minute where a
  network blocks live connections, so a lost signal only costs time.
- **Each look reads the whole club.** Simple and always consistent. If a large club nears the free plan's
  5 GB a month, read only what changed instead.
- **The demo is never uploaded by itself.** Moving it in is a deliberate step, adds and never replaces,
  can be repeated safely, and can be undone until someone works on it.
- **Free tools only.** Nothing here needs a paid plan. The limits that follow are in `SETUP.md`.
