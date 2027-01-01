# ORDER UP

**Your club. One busy kitchen. Zero missed orders.**

ORDER UP is a project and task management platform built for student clubs, technical societies, cultural committees, and college event teams. It uses a restaurant kitchen as its visual and conceptual metaphor to turn scattered group-chat responsibilities into structured, trackable work—with no paid services. The demo at `/app` needs no account; a real club signs in and shares one kitchen once Supabase's free plan is connected ([setup guide](./docs/SETUP.md)).

---

## The Kitchen Metaphor

| Product Concept | ORDER UP Term | Meaning |
|---|---|---|
| Organisation | **Workspace** | Your student club or committee (demo: `VIT Tech Collective`) |
| Events & Initiatives | **Projects** | Hackathons, workshops, fests, or recruitment drives |
| Tasks | **Orders** | Individual deliverables with ticket numbers (`ORD-101`), priority, owner, and deadline |
| Team Members | **Crew / Chefs** | Club members carrying orders across projects |
| Task Board | **Kitchen** | 3-column workflow: **To Do**, **In Progress**, and **Served** |
| Blocked Work | **The 86'd Board** | Orders temporarily off the line with a clear blocker reason |
| Event Readiness | **Kitchen Rush** | Weighted `0–100` readiness score and actionable blockers |
| Reusable Playbooks | **Chef's Specials** | Starter and custom project/order templates |
| Shift Summary | **Z-Report** | Printable and chat-ready project status report |
| Chat Extraction | **Message Decoder** | Paste group-chat messages and review structured order drafts |

---

## Problem Being Solved

Student organisations often coordinate multi-week events across scrolling WhatsApp or Discord threads, scattered spreadsheets, and verbal reminders:

- Action items get buried in chat history.
- Deadlines slip until the night before the event.
- A few reliable members end up overloaded without anyone noticing.
- Club leads lack a clear, honest answer to *"Are we actually ready for event day?"*

ORDER UP brings projects, orders, crew workload, blockers, event readiness, outdoor weather checks, and chat-to-order extraction into one cohesive workspace.

---

## Getting Started (Local Setup)

### Prerequisites

- **Node.js** `18+` (verified on `v24.20.0`)
- **npm** (included with Node.js)

### 1. Install dependencies

```bash
npm install
```

### 2. Start the development server

```bash
npm run dev
```

Vite will print a local URL in your terminal (typically `http://localhost:5173`). Open it in your browser:

- Visit `/` for the editorial landing page and interactive Kitchen preview.
- Click **Enter the Kitchen** (or navigate to `/app`) to open the live workspace pre-loaded with the **`VIT Tech Collective`** demo dataset (`3` projects, `5` crew members, `10` orders).

### 3. Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server with hot module replacement |
| `npm run build` | Run TypeScript type-checking (`tsc -b`) and build the production bundle into `dist/` |
| `npm run preview` | Serve the production `dist/` build locally for final verification |
| `npm test` | Run the full Vitest unit and integration test suite (`vitest run`) |
| `npm run test:landing` | Compare the landing page with its locked reference |
| `npm run test:app` | The demo in a real browser |
| `npm run test:database` | Permissions and rules, against a local Supabase |
| `npm run test:club` | Two people on two devices in one club, against a local Supabase |
| `npm run backup`, `backup:check`, `backup:restore` | Encrypted backups of shared clubs |

The last three need Docker and `npx supabase start`. See [docs/SETUP.md](./docs/SETUP.md).

---

## Features & Routes

### Landing Page (`/`)
- Editorial storytelling experience with Cream (`#F5EEDC`), Tomato Red (`#C83E32`), and Charcoal (`#292827`) visual identity.
- Interactive 3-column Kitchen preview with project filter tabs, ticket status advancement, and reduced-motion support.
- **The Story of an Order:** Scroll one sample message from the group chat to `SERVED` in five steps. On large screens the scene pins while the ticket travels; on phones, in short windows and with reduced motion the same story reads in normal page flow. It runs the app's real Decoder and can hand the message over to the Decoder page.
- **Simulate a Rush:** Three orders print onto the sample board, one gets 86'd and a sample readiness score reacts. It never touches the workspace.
- A kitchen rail in the hero holding an order, a holiday and a sign-up code, and an inked `ORDER UP!` stamp on the closing call to action.
- **Front of House:** The event side of the product. Move a sample event around January 2027 and the app's own date checks answer; see a venue map and a poster with a working sample QR code. Links open the matching tab on the demo event.

### Overview Dashboard (`/app`)
- Live derived metrics: total orders, pending/in-progress counts, completion percentage, and overdue count.
- **Next Up:** The nearest event's date, venue and sign-ups side by side, with the next step for each: check holidays, add to calendar, find the venue, make the QR code.
- **Projects Grid:** Create, edit, and safely delete projects (with confirmation), inspect per-project completion, open a project directly in the Kitchen, or generate a project **Z-Report**. Each card has **Date**, **Venue** and **Sign-up** buttons.
- **Chef's Specials:** Apply starter templates (**Workshop**, **Hackathon**, **Club Recruitment**) or save any existing project as a custom reusable template, with editable order drafts and relative deadline calculation.
- **Crew Workload, Upcoming Deadlines & Recent Activity:** Live snapshot derived from actual store state.

### The Kitchen (`/app/kitchen`)
- **3-Column Order Board:** `To Do`, `In Progress`, and `Served` with `@dnd-kit` drag-and-drop from anywhere on a ticket (press and hold on touch), arrow-key moves between columns from the grip, and an accessible per-card status `<select>` fallback.
- **Ticket Printer & Served Stamp:** New orders print out at the top of `To Do`, and an order gets an inked `SERVED` stamp when it is completed. Both play once for a real change, never on load or navigation.
- **Phones & Tablets:** One column at a time with `To Do` / `In Progress` / `Served` selectors and counts, a one-tap next step on every ticket, foldable filters, and press-and-hold dragging onto a selector.
- **Search, Filters & Sorting:** Search by title, description, ticket number, project, or chef; combine filters for project, chef, priority, status, and overdue-only; sort by deadline, priority, created, or updated.
- **Grease-Pencil Overdue Treatment:** Overdue tickets receive a restrained tomato-red `LATE` stamp and hand-drawn SVG underline (never applied to `Served` orders, and respects `prefers-reduced-motion`).
- **The 86'd Board:** Mark any active order as blocked with a predefined reason and optional note. Blocked orders appear in a dedicated 86'd Board section with one-click unblocking and an intentional `"Kitchen is clear"` empty state when none are blocked.
- **Smart Chef Assignment:** Inside the New/Edit Order modal, deterministic scoring recommends available chefs based on active workload, urgent/high load, overdue pressure, and skill/specialty match—always requiring explicit user approval.
- **End-of-Shift Z-Report:** Generate a printable (`window.print()`) chat-ready (`Copy for Chat`) or downloadable (`.txt`) summary scoped to the selected project or all projects.

### Crew (`/app/crew`)
- **Summary Strip & Controls:** Live `CREW · ACTIVE ORDERS · OVERDUE` strip, search by name/role/skill, quick filters (`ALL`, `OVERDUE`, `AVAILABLE`), and workload sorting.
- **Crew Cards:** Full names and roles without header truncation, three-dot overflow menu (`Edit member`, `Mark unavailable / available`, `Delete member`), `OVERDUE` priority warning banner, max 3 skill tags with `+N` overflow chip, 5-segment workload bar (`IDLE`, `AVAILABLE`, `BALANCED`, `HEAVY`, `OVERLOADED`), and a dashed `+ ADD CHEF` ghost card.
- **Safe Removal & Availability:** Deleting a chef unassigns their orders without deleting them; marking a chef unavailable preserves assignments while excluding them from Smart Assignment recommendations.

### Kitchen Intelligence (`/app/intelligence`)
- **Kitchen Rush Score (`0–100`):** Transparent weighted formula (35% completion, 25% overdue health, 15% urgent/high pending health, 15% deadline pressure, 10% crew balance) mapped to `READY`, `NEEDS ATTENTION`, `AT RISK`, or `LIMITED DATA`.
- **Actionable Insights:** Sorted, data-backed observations linking directly to `/app/kitchen` or `/app/crew`.
- **Open-Meteo Outdoor Weather:** Automatic geocoding and 16-day forecast lookup for outdoor projects with location and target date.
- **Schedule warnings:** Says when an event or deadline lands on a public holiday, closed date or weekend, and how many working days are really left. The readiness score itself is unchanged, and no date is ever moved for you.
- **Workspace Analytics:** Live distributions for orders by status, orders by priority, project completion comparison, and crew workload.

### Event Details (from Overview, any project card, the Kitchen with a project selected, or Kitchen Intelligence)
- **Schedule:** Days left and working days left, holidays and closed dates near the event, and deadlines to double-check.
- **Calendar:** Whether Google is connected, and three one-way exports: add the event day in Google, download a calendar file, or send directly once set up.
- **Venue:** Search OpenStreetMap, pin the place, and see its address, map and event-day forecast together.
- **Registration:** Save the sign-up link, then make a tested QR code and a printable poster from it.

### Message Decoder (`/app/decoder`)
- Paste raw WhatsApp/Discord conversations and run the rule-based local parser to extract draft orders with `high` / `medium` / `low` confidence indicators.
- **Shows its evidence:** The words each chef, deadline, project and priority were read from are highlighted and labelled in the original message.
- Never invents missing assignees, deadlines, or projects. The sender of a message is not assumed to own the task, and a draft that matches no project needs one selected; every draft is editable and requires explicit approval (`Create selected orders`) before entering the Kitchen.

### Settings (`/app/settings`)
- Edit workspace name and description.
- **Holidays & Closed Dates:** Choose a country and state for public holidays and add college holidays, exams or days the campus is shut.
- **Google Calendar:** Connect or disconnect and choose which calendar receives events (needs setup, see below).
- **QR Codes:** Make a code for any link or short text.
- **Export & Import JSON:** Download a versioned backup (`order-up-<workspace>.json`), including custom templates, or import a JSON file validated with Zod and referential integrity checks before replacing current data.
- **Damaged Save Recovery:** If saved data cannot be fully read, ORDER UP loads every readable record, lists what was affected, and keeps the original for download until you discard it.
- **Restore Demo Workspace:** Reset back to the original `VIT Tech Collective` dataset with confirmation.

---

## External API: Open-Meteo Integration

For any project marked as an **Outdoor event**, or with a pinned venue, and a target date within Open-Meteo's 16-day forecast window:

1. **Geocoding:** Resolves the project location via the public Open-Meteo Geocoding API and caches coordinates in memory and on the project.
2. **Forecast:** Fetches daily weather code, min/max temperature, and precipitation probability for the exact event date (no API key required).
3. **Advisory:** Translates WMO codes into `Favourable`, `Needs Attention`, or `Unfavourable` advisories.
4. **Resilience:** Empty locations, invalid locations, out-of-horizon dates (> 15 days), or network errors degrade gracefully without blocking any core workflow.

---

## Event Integrations

| Service | Used for | Key needed | Status |
|---|---|---|---|
| [TurnShift](https://turnshift.app/docs/public-api) `GET /api/v1/free/holidays` | Public holidays by country and state (list from `/countries`) | No | Works, including all 36 Indian states and union territories |
| [Nominatim](https://nominatim.org) `GET /search` | Venue search | No | Works |
| [goQR.me](https://goqr.me/api/) `create-qr-code`, `read-qr-code` | QR codes and their scan test | No | Works |
| Google Calendar links and `.ics` files | One-way copy of a schedule | No | Works |
| [Google Calendar API v3](https://developers.google.com/calendar/api) | Sending and updating events directly | Client ID | Built and tested against a stand-in; **not yet run with a real Google account** |

**Public holidays.** India is the default country; choosing a state in Settings gives the days that state really keeps (the demo uses Tamil Nadu). Without a state, holidays kept only in some states are labelled "some regions" and do not trigger warnings. Festivals whose date can still move are marked "date may change". Replies are cached in LocalStorage for a day; if the service is down, the last real answer is shown and marked as saved, and the page can try again.

**Venues.** A search runs only when the button is pressed, never while typing. Requests are at least 1.1 seconds apart (across tabs), results are cached for 30 days, and OpenStreetMap is credited. The public server is for light use: the usage policy counts the whole app, so a busy deployment needs its own Nominatim server or a paid provider. The pin's coordinates are stored in the project's existing `latitude`/`longitude`, which the weather panel already reads.

**QR codes.** Codes are static: they hold the link itself, with no scan counts, attendance or later edits. The text is sent to goQR.me. Each picture is scanned after it is made, by the browser's own reader where there is one and otherwise by goQR.me's reader, and is rejected if it does not read back exactly. Weak colour pairs and borders under 4 modules are not allowed.

### Google Calendar

Works with no setup: **Add event day in Google** opens a filled-in event, and **Download calendar file** saves the whole schedule as `.ics`.

To let people send schedules directly:

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
2. Set up the OAuth consent screen with these two scopes, and add your testers' Google accounts:
   - `https://www.googleapis.com/auth/calendar.events.owned`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
3. Create an **OAuth client ID** of type **Web application**. Under Authorised JavaScript origins, add your site and `http://localhost:5173`.
4. Copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID`. On Vercel, add the same variable and redeploy.

Only the public client ID is used. **Never put a client secret in a `VITE_` variable**: those are visible to every visitor. Until Google verifies the app, only the testers you list can connect.

How it behaves:
- **One way only.** ORDER UP adds, updates and removes its own events; changes made in Google do not come back.
- **No duplicates.** Each project and order has a fixed event ID, and a hidden project tag finds what was sent before. Other events are never touched.
- **All-day events.** ORDER UP stores dates without times, so timezones cannot shift them.
- **Nothing is saved.** The access token stays in memory for up to an hour and is gone after a reload. Order titles, notes and chef names are included in what is sent to Google.

Still needs a server: staying connected for longer, background updates and two-way sync, because each requires storing a refresh token safely.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Routing & State:** React Router v7, Zustand, LocalStorage persistence (`orderup-kitchen-storage`)
- **Validation:** Zod
- **Interactions & Motion:** Motion for React, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `sonner`, `lucide-react`
- **Testing:** Vitest, React Testing Library, `@testing-library/jest-dom`, `jsdom`

---

## Project Structure

```text
src/
├── components/
│   ├── crew/          # CrewCard, CrewFormModal, CrewDetailModal
│   ├── events/        # EventDesk ("Next up"), EventDetailsModal (Schedule, Calendar, Venue, Registration tabs), CalendarExport, QrCodeModal
│   ├── intelligence/  # WeatherPanel, AnalyticsSection
│   ├── kitchen/       # OrderBoard, OrderColumn, BoardTab, BlockOrderModal, EightySixedBoard
│   ├── landing/       # Editorial landing sections & interactive preview
│   ├── layout/        # AppShell, Sidebar, BottomNavigation, PageHeader, RecoveryNotice, ScrollManager
│   ├── orders/        # OrderCard, OrderFilters, OrderFormModal, OrderDetailModal
│   ├── projects/      # ProjectCard, ProjectFormModal, SpecialsModal
│   ├── reports/       # ZReportModal
│   ├── settings/      # ClosedDatesCard, CalendarCard, QrCodeCard
│   └── shared/        # BrandMark, Button, Badge, Card, Avatar, Modal, ConfirmationDialog, DateNote, CrewWorkloadBar, EmptyState, InkStamp, MarkedMessage, ProgressBar, CountUp
├── data/              # demoWorkspaceData.ts, starterTemplates.ts, landingDemoData.ts, landingEventData.ts
├── hooks/             # useMediaQuery.ts, useRetained.ts, useSceneProgress.ts, useSchedule.ts
├── pages/             # LandingPage.tsx + app/* (Overview, Kitchen, Crew, Intelligence, Decoder, Settings)
├── services/          # weatherService.ts, holidayService.ts, venueService.ts, qrService.ts, googleCalendarService.ts
├── store/             # useKitchenStore.ts, useWorkspaceStore.ts, orderMoments.ts (one-off animation cues, never saved), useHolidayStore.ts, useCalendarStore.ts (connection state, never saved)
├── types/             # Domain & UI TypeScript interfaces
└── utils/             # calculations.ts, dateUtils.ts, validation.ts, smartAssignment.ts, intelligence.ts, analytics.ts, messageDecoder.ts, exportImport.ts, recovery.ts, download.ts, textMatch.ts, zReport.ts, motion.ts, schedule.ts, calendarEvents.ts, http.ts
```

---

## Known Limitations

- **The demo keeps its data in this browser only** (use **Settings → Export Workspace JSON** for a copy). Shared clubs keep theirs in Supabase, and what they do not do yet is listed in [docs/PROGRESS.md](./docs/PROGRESS.md).
- **Rule-based Message Decoder:** Uses deterministic pattern matching rather than an external LLM API, so unconventional phrasing may need quick manual edits during review.
- **Weather forecast horizon:** Open-Meteo daily forecasts cover up to 15 days ahead from today; events further out display an informational horizon notice.
- **Holiday coverage:** TurnShift covers 2025 to 2030 and publishes no uptime promise or request limit. Colleges often differ from the public list, and weekends are always treated as Saturday and Sunday.
- **Google Calendar:** Direct sending needs a client ID and has not been run with a real Google account yet.
- **External services:** Holidays, venues, weather and QR codes need a connection; the rest of the app does not.
- **Test environment:** Automated tests run in `jsdom` and Chromium. Phone layouts were checked with device emulation, not on physical phones or in other browsers.

For transparency on AI-assisted tooling used during development, see [AI_USE.md](./AI_USE.md). For how it is built, see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md); for the history of the demo app, see [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md).
