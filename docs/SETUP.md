# Setting up shared clubs

Everything here is free. Until it is done, the live site keeps working as it does today: the landing
page and the demo, with no sign-in.

**Status: these steps have not been carried out yet.** The app is tested against a Supabase running on
the developer's own computer. Steps marked *untested* could not be tried without your accounts.

## On your own computer

Needs Docker Desktop.

```bash
npm install
npx supabase start          # a complete local Supabase; prints its address and keys
npm run test:database
npm run test:club           # builds into dist-club and runs the two-person tests
```

To use it by hand, copy `.env.example` to `.env.local`, fill in the two `VITE_SUPABASE_` lines with the
API URL and publishable key that `npx supabase status` shows, and run `npm run dev`. Sign-in emails
arrive at http://127.0.0.1:54324, not in a real mailbox.

## Going online

Use two projects, so nothing is tried out on real clubs. The free plan allows exactly two.

### 1. Two Supabase projects

1. Sign up at [supabase.com](https://supabase.com/dashboard) and create `orderup-staging` and `orderup`
   in the Mumbai region. Save each database password in a password manager.
2. In each, open **Connect** and copy the **Session pooler** address (it starts with `postgresql://`).
   The direct address does not work from GitHub.

### 2. Let GitHub create the tables (*untested*)

In the GitHub repository, **Settings > Environments**, create `staging` and `production`. In each, add a
secret `DATABASE_URL` with that project's Session pooler address, including the password.
For `production`, also add yourself under **Required reviewers**.

Then **Actions > Update a database > Run workflow**, first `staging`, and `production` once staging works.
The button appears after this work is merged into `main`.

### 3. Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/), set up the OAuth consent screen and an
   **OAuth client ID** of type **Web application**. The one for Google Calendar can be reused.
2. Under **Authorised redirect URIs**, add `https://<project>.supabase.co/auth/v1/callback` for both projects.
3. In each Supabase project, **Authentication > Sign In / Providers > Google**: paste the client ID and
   secret. The secret belongs only there, never in this repository or in Vercel.

### 4. Where people come back to

In each Supabase project, **Authentication > URL Configuration**:

- **Site URL**: the address of the site.
- **Redirect URLs**: `https://<your site>/auth/confirm?**`. For staging, also add
  `http://localhost:5173/auth/confirm?**`.

### 5. Email links, or switch them off

Supabase's own email service sends 2 emails an hour, only to your own team, and its text cannot be
changed on the free plan. So choose one, in each project:

- **Google only, for now (simplest).** Turn off **Sign In / Providers > Email**. The app stops offering it.
- **Email too (*untested*).** Connect a free email sender such as Brevo (300 a day) under
  **Authentication > Emails > SMTP Settings**. Then, under **Templates**, paste
  `supabase/templates/sign-in.html` into both **Confirm signup** and **Magic link**. Without your own
  domain, such emails may land in spam.

### 6. Connect the site

In Vercel, **Settings > Environment Variables**, add `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` (Supabase, **Project Settings > API Keys**): staging values for
*Preview*, production values for *Production*. Redeploy.

Vercel's free plan is for non-commercial use.

### 7. Keep it awake (*untested*)

A free Supabase project is paused after a week without visitors. In the GitHub repository,
**Settings > Secrets and variables > Actions > Variables**, add `SUPABASE_URL` and
`SUPABASE_PUBLISHABLE_KEY` of production. A small job then asks it one question every three days.
GitHub itself stops such jobs after 60 days without a commit, and emails you first.

### 8. Check it

Sign in, open a club, send yourself an invitation from a second Google account, join with it, and move one
order from each side.

## Backups

The free plan makes **no backups**. Make one every week, and before every database update.

```powershell
$env:DATABASE_URL = "<Session pooler address>"
$env:BACKUP_PASSPHRASE = "<a long passphrase, kept in your password manager>"
npm run backup    # with receipts or sponsor files: also set SUPABASE_URL and SUPABASE_SECRET_KEY first
npm run backup:check -- backups/<the file>
```

`backup:check` restores into a throwaway database on your computer and counts every table. Keep the file
somewhere private: it holds people's names and email addresses. It is encrypted, and lost for good
without the passphrase.

**If the database is lost:** create a new Supabase project, run step 2 for it, set `DATABASE_URL` to it, and run
`npm run backup:restore -- <file>`. It refuses any project that already holds clubs. Then repeat steps 3 to 6
with the new project. Everyone signs in again.

This was rehearsed locally on 1 January 2027: the database was wiped and restored, and people, orders, crew,
activity and ticket counters came back identical. It has not been rehearsed against an online project.

## Guest sign-up, tickets and the door

Built, and **switched off**. First ask the college or a lawyer what the club must do about guests' details, above all when
guests are under 18. The form takes only people who say they are 18 or older, and nobody checks that.

Once you have the answer and have done what it asks, run this in the Supabase SQL editor:

```sql
update private.switches set is_on = true where name = 'guests';
```

The same line with `false` stops all sign-ups, tickets and door passes at once. Check that the nightly erasing is there:
`select jobname, schedule, active from cron.job;`. A paused project erases nothing until it is awake again.

Before the first real event, try a ticket and a door pass on the phones you will use, at the place itself.

## Changing the database later

Never edit a migration that has run online. Add a new one with `npx supabase migration new <name>`, run
`npx supabase db reset` and all tests, then update staging, then back up and update production.
