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

## Running an event

- **The Pass is a flag, not a fourth stage.** `orders.at_pass` is only ever true for work in progress that
  asks for a second look (`needs_check`). Reports and filters keep their three stages. The database
  refuses "served" from anyone who does not run the event.
- **Waiting orders** are rows in `order_links`. A circle is refused in the database, one change at a time
  per club, because two people could each add half of one. Waiting warns; it does not lock anything.
- **Burnt** means past the deadline and not excused. `orders.excused` is set by the database when an order
  is 86'd on or before its deadline, in the club's own timezone, and cleared by a new deadline.
- **Readiness has no score** in clubs (`tasteTest.ts`). Each question is worded so that yes means ready,
  names what was looked at, and says "not known" when nobody told the app. The demo keeps its score.
- **Promises** (forfeits) are off by default, can be made only by the person who has the order, are refused
  when they mention money, and are never logged or counted. Indian college rules treat forced forfeits as
  ragging, so nothing in the app may ever suggest, assign or rank them.
- **Checklists and links live inside their order** on the screens and in tables of their own in the
  database, so two people ticking different lines never collide.
- **The demo has none of this.** It stays as it was, in one browser for one person.

## Money

- **It records money and never moves it.** No payments, no bank details, ever.
- **Three tables nobody writes to directly**: `budget_lines`, `expenses`, `ledger_entries`. Every change is a
  database function that takes the club's Till lock, so two people cannot settle the same thing twice.
- **The ledger is only added to.** A trigger refuses changes and deletions from everyone, the database
  owner included. A mistake is reversed by an opposite entry. All totals are sums over it, worked out in one
  place (`utils/till.ts`), in whole paise.
- **Nobody settles their own expense**: not approving, rejecting, paying back or reversing, whether they paid
  or only sent it in. The one exception is a club whose only keyholder is its owner, switched on by the owner,
  refused as soon as a second person has the key, and marked on every expense it is used for.
- **An approval names the version that was looked at**, so an amount cannot be changed in between.
- **Without the Till key there are no amounts**, apart from someone's own expenses. Row rules do this, not the
  screens. Notices and log sentences never contain an amount, even for keyholders.
- **Receipts and sponsor files have no links.** The app reads them with the reader's own sign-in. A signed-in person who may see a
  receipt could still make a temporary link by hand, just as they could pass on a screenshot.
- **Photos are redrawn smaller before sending.** That fits the free gigabyte, and drops hidden data such as the
  place a photo was taken.
- **Money waits for its answer.** Unlike the board, nothing is shown as done before the club has it. New records
  get their id on the device, so sending again after a lost reply records them once.

## Sponsors

- **Everything needs the Sponsors key**, whatever someone's role. The Till key and the Sponsors key stay apart: with
  only the first, someone writing down income sees the names of companies that pledged and nothing else; with only
  the second, someone sees the ledger entries that came from sponsors and no others.
- **Three amounts that are never added up**: an estimate, a pledge, and received money. The last exists only in
  the ledger. Once money has arrived, the pledge cannot be undone unless the entry is reversed first.
- **A promise has no status of its own.** It points at a real order, and whether it is kept or at risk is read from
  that order. Promise and order are made in one step. The crew sees the order, not the sponsor behind it.
- **Forgetting a contact deletes the row.** The log says that a contact was changed or removed, never who or what.
- **The report** holds only what the sponsor may read, on one printed page.

## Service day

- **Times are moments** (`timestamptz`), typed and shown in the timezone of the device. An end before the start means the
  next day.
- **Every member sees** the run of show, place bookings and loans. Whoever runs the event changes the first two. A loan
  belongs to whoever holds the thing, and to whoever runs the event.
- **Running late is one action** (`shift_sessions`): the session and the rest of its day move together or not at all. It
  carries the start that the person saw, so two people pressing at once move the day once.
- **A place on the map is never a booking.** Booked needs the hours and who said yes, and the database insists on both.
- **Clashes are warnings, not refusals**: one room or one person in two places, or a room outside its booked hours. Only
  the club's own plans are compared. What others booked, the app cannot know.
- **The service screen** keeps showing the last known plan without a connection, and says so.

## Guests

People outside the club. Little is kept, for a short time, and it is off until somebody decides otherwise.

- **One switch for the whole installation** (`private.switches`), off by default. While it is off the database refuses every
  sign-up, ticket, scan and door pass, whatever the screens do. SETUP says when and how to turn it on.
- **Guests, door passes and check-ins have no grant at all.** Not even an owner reads the tables. Functions hand out what the
  Guest list key, a ticket link or a door pass allows.
- **Three secrets, each for one thing.** The ticket link opens the guest's page. The QR code is worked out from it, opens the
  door and cannot open the page. The door pass works for hours and can be ended. Only fingerprints are stored. Links carry
  their secret behind the `#`, which browsers do not send to servers.
- **Limits hold under pressure**: sign-ups for one event take turns on a row lock. Entry is decided by a unique index, so one
  ticket gets in once however many phones scan. A phone sends the same request number again after a lost answer.
- **The door shows one name at a time**, and a search needs three letters and gives eight answers at most.
- **Cancelling erases at once.** Everything else is erased by the database every night once an event is `keep_days` old, and
  only numbers stay. Deleting the event erases too.
- **QR codes are drawn and read on the device.** Pictures from the camera never leave it.
- Sign-ups are not announced to the club: a signal for each would make every member's phone read the whole club again. The
  guest list and the door look every 15 seconds.

Known limits: an address is not checked by email, so somebody can sign up with a wrong one, and an address that has signed up
is told so, which reveals to whoever types it that it is on the list. The door needs a connection, and says so when it has none.
Backups made before the erasing still hold the details, so delete old ones.

## Closing, the Recipe Book and handover

- **Closing is one step in the database** (`close_event`). It refuses while an order is open, writes the recipe and completes
  the event, or does none of it. Adding an order waits for a closing in progress and is then refused.
- **A recipe has two halves.** `facts` is the record as it was on closing, and no permission exists to change it. The review
  is editable by whoever ran the event. Amounts of money are not in it, since every member reads the book: the comparison
  and the report read them live from the Till, for people with that key.
- **Starting again copies.** `start_from_recipe` makes a new event with orders, checklists, waiting orders, schedule and
  places moved to the new date, and `projects.made_from` says where it came from. Places arrive as ideas, orders without a
  person. The budget comes along only for somebody who holds the Till key. The new id is chosen by the client, so sending it
  twice makes one event.
- **Opening again** is setting the status back to Active. The recipe says so, and the next closing writes its facts anew.
- **Handover counts, it does not ask.** What is on a person's ring (`private.ring_of`) is worked out from the records each
  time, so nothing can be forgotten. Each thing is offered by name and moves when that person accepts. Both sides are checked
  again at that moment.
- Roles and keys are the owner's to give, and end by themselves when nobody takes them. Work does not: a handover finishes
  only when the ring holds no work and the club has no order, debt or sponsor promise without somebody. A debt always has
  somebody, because the owner holds the Till and a club is never without an owner.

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
