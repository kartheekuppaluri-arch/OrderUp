# PROJECT_CONTEXT.md — ORDER UP

> Continuity record across all development phases and the later reliability pass (section 8). This document reflects what actually exists in the repository.

> **Since January 2027:** shared clubs, accounts and the database are described in [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), and current progress in [docs/PROGRESS.md](./docs/PROGRESS.md). The sections below describe the demo app, which still works as written.

---

## 1. Product

- **Product Purpose:** ORDER UP is a project and task management platform for student clubs, technical societies, college organisations, and event teams. It uses a restaurant kitchen as its visual and conceptual metaphor to make coordinating club projects, people, and deadlines structured and enjoyable.
- **Target Users:** College student clubs, coding/technical societies, cultural clubs, entrepreneurship cells, and student-led event committees (typically 5–50 active members, without hard limits).
- **Product Hierarchy:**
  - **Workspace:** Student organisation (demo: `VIT Tech Collective`)
  - **Projects:** Events and initiatives (`TechFest '26`, `Technical Workshop`, `Recruitment Drive`)
  - **Orders:** Individual tasks with status (`todo`, `in-progress`, `served`), priority (`low`, `medium`, `high`, `urgent`), assignee, and deadline
  - **Crew / Chefs:** Club members carrying orders across projects
- **Kitchen Terminology:**
  - Organisation → **Workspace**
  - Projects & events → **Projects**
  - Tasks → **Orders**
  - Team members → **Chefs / Crew**
  - Task board → **Kitchen**
  - Completed tasks → **Served**
  - Event readiness → **Kitchen Rush**
  - Message-to-task extraction → **Message Decoder**

---

## 2. Design

- **Core Colour Palette:**
  - **Cream (`#F5EEDC`):** Main background canvas (`--bg-canvas`), with `#FAF6EC` (`--bg-surface`) for elevated cards and `#EAE0C8` (`--bg-surface-muted`) for secondary surfaces.
  - **Tomato Red (`#C83E32`):** Primary brand accent (`--accent-primary`), primary CTAs, active navigation highlights, overdue indicators, and scroll-progress rail.
  - **Charcoal (`#292827`):** Main typography, strong borders, ticket drop shadows (`3px 3px 0px #292827`), and high-contrast dark sections (`KitchenRushSection`, `LandingFooter`).
  - Supporting status accents: Herb (`#2F6F4E`) for served/balanced states and Mustard (`#C48A1E`) for high-priority/busy/attention states.
- **Typography:**
  - **Display (`--font-display`):** `Fraunces` (Georgia fallback), weight 540, `-0.02em` tracking (tighter on the largest landing headlines), real italic for emphasis.
  - **Interface (`--font-sans`):** `Instrument Sans` for UI controls, body copy (`1.6` line height on longer prose), and navigation.
  - **Monospace (`--font-mono`):** `JetBrains Mono` with `tabular-nums` for ticket identifiers (`ORD-101`), counts, deadlines, and uppercase labels.

---

## 3. Technical Architecture

- **Framework & Tooling:**
  - React `19.1.0`, TypeScript `~5.8.3`, Vite `^6.3.5`
  - Tailwind CSS `^4.1.7` (`@tailwindcss/vite`)
  - React Router `^7.6.0` (`react-router-dom`)
  - Zustand `^5.0.5`
  - Motion for React (`motion` `^12.15.0`)
  - Lucide React (`lucide-react` `^0.511.0`)
  - Zod `^3.25.0` (form & LocalStorage schema validation)
  - `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` (accessible desktop & touch drag-and-drop)
  - `sonner` (concise toast notifications)
  - Vitest `^3.1.4`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
- **Important Files & Responsibilities:**
  - `src/types/index.ts` — Core domain models (`Workspace`, `Project` with optional `latitude`/`longitude`, `Order`, `CrewMember`, `ActivityEntry`, etc.).
  - `src/utils/dateUtils.ts` — Timezone-safe `YYYY-MM-DD` date utilities.
  - `src/utils/validation.ts` — Zod schemas for forms and versioned LocalStorage persistence (`STORAGE_KEY = 'orderup-kitchen-storage'`, `STORAGE_VERSION = 1`).
  - `src/utils/calculations.ts` — Derived Overview metrics, Project summaries, Crew workloads, filtering, and sorting.
  - `src/utils/smartAssignment.ts` — Deterministic, explainable chef recommendation scorer (`recommendChefsForOrder`).
  - `src/utils/textMatch.ts` — Whole-word phrase matching shared by Smart Assignment and the Message Decoder.
  - `src/utils/recovery.ts` — Salvages readable records from damaged saves and keeps the raw original (`orderup-kitchen-storage-recovery`).
  - `src/utils/intelligence.ts` — Deterministic Kitchen Rush readiness score (0–100, weighted 35/25/15/15/10), status (`READY`, `NEEDS ATTENTION`, `AT RISK`, `LIMITED DATA`), and actionable insights.
  - `src/utils/analytics.ts` — Live workspace analytics (orders by status/priority, project completion comparison, crew workload distribution).
  - `src/services/weatherService.ts` — Public Open-Meteo Geocoding + 16-day Forecast API integration with in-memory caching, weather code interpretation, horizon checks, and graceful error states.
  - `src/utils/messageDecoder.ts` — Deterministic rule-based chat-to-order parser (`parseConversationToOrders`) with confidence levels (`high`, `medium`, `low`) and zero fabricated assignments/deadlines.
  - `src/utils/exportImport.ts` — Versioned JSON export (`buildWorkspaceExportJson`) and Zod + referential-integrity validated import (`parseAndValidateImportJson`).
  - `src/store/useKitchenStore.ts` — Zustand store with LocalStorage persistence, safe hydration, referential integrity, `importKitchenData`, and live `ActivityEntry` logging.
  - `src/pages/app/IntelligencePage.tsx` — `/app/intelligence` UI with project scope selector, Kitchen Rush card, actionable insights, `WeatherPanel`, and `AnalyticsSection`.
  - `src/pages/app/DecoderPage.tsx` — `/app/decoder` UI with paste input, example loader, editable suggestion cards, and explicit approval before creating orders.
  - `src/pages/app/SettingsPage.tsx` — Workspace editing, JSON export/import with confirmation, and Restore Demo Workspace.

---

## 4. Phase 3 Implementation Progress

- **Completed Features:**
  - Kitchen Intelligence (`/app/intelligence`, `src/utils/intelligence.ts`)
  - Open-Meteo Weather Integration (`src/services/weatherService.ts`, `src/components/intelligence/WeatherPanel.tsx`)
  - Live Workspace Analytics (`src/utils/analytics.ts`, `src/components/intelligence/AnalyticsSection.tsx`)
  - Message Decoder (`/app/decoder`, `src/utils/messageDecoder.ts`, `src/pages/app/DecoderPage.tsx`)
  - Settings JSON Export & Import (`src/utils/exportImport.ts`, `src/pages/app/SettingsPage.tsx`)
  - Documentation (`README.md`, `AI_USE.md`, `PROJECT_CONTEXT.md`)
- **Dependencies Added in Phase 3:** None (reused existing stack).
- **Known Limitations:**
  - Client-side `localStorage` persistence only (mitigated with JSON export/import).
  - Rule-based deterministic Message Decoder; unusual phrasing can be edited in the review step.
  - Open-Meteo forecasts cover up to 15 days ahead.
  - Automated tests run in `jsdom`; live browser visual inspection was not run in this session.

---

## 5. Verification

- **Commands Used:**
  - `npm test` (`vitest run`)
  - `npm run build` (`tsc -b && vite build`)
- **Phase 4 Test & Build Results (historical; current results are in section 8):**
  - `npm test`: **5 test files passed, 38/38 tests passed** (`src/store/useKitchenStore.test.ts` 4, `src/utils/kitchenLogic.test.ts` 9, `src/utils/phase3.test.ts` 10, `src/utils/phase4.test.ts` 6, `src/App.test.tsx` 9).
  - `npm run build`: Passed cleanly in 14.79s (`dist/index.html` 1.10 kB, `dist/assets/index-nFiGd4GQ.css` 46.35 kB, `dist/assets/index-Dz9SvCvq.js` 794.13 kB).

---

## 6. Crew UX Refinements & Workload Thresholds

- **Workload Status Thresholds (`src/utils/calculations.ts` -> `getWorkloadStatus`):**
  - `0` active orders → `IDLE`
  - `1` active order → `AVAILABLE`
  - `2–3` active orders → `BALANCED`
  - `4` active orders → `HEAVY`
  - `5+` active orders → `OVERLOADED`
- **Crew Card (`src/components/crew/CrewCard.tsx`):**
  - Replaced permanently visible Edit/Delete buttons with a keyboard-accessible three-dot overflow menu (`MoreHorizontal` with `Edit member` and `Delete member`, Escape & click-outside dismiss).
  - Full names and roles wrap cleanly without truncation.
  - Added priority `OVERDUE` warning banner near the top of cards with overdue orders.
  - Capped card skill tags to 3 with a `+N` overflow chip (full skills and description preserved in `CrewDetailModal`).
- **Crew Page (`src/pages/app/CrewPage.tsx`):**
  - Added live summary strip (`XX CREW · XX ACTIVE ORDERS · XX OVERDUE`).
  - Added search (name, role, skill), quick filters (`ALL`, `OVERDUE`, `AVAILABLE` where `activeCount <= 2`), and sorting (`default`, `workload-asc`, `workload-desc`).
  - Added dashed `+ ADD CHEF` ghost card at the end of the responsive grid.
- **Sidebar Polish (`src/components/layout/Sidebar.tsx`):** Replaced outdated Phase 02 footer note with a `Kitchen OS` version label (now `v0.1`, matching `package.json`).

---

## 7. Phase 4: Kitchen Experience Enhancements (Completed)

- **1. The 86'd Board & Crew Availability:**
  - **Domain & Migration:** Added optional `isBlocked`, `blockedReason`, `blockedNote`, `blockedAt` on `Order`, and optional `isAvailable`, `unavailabilityReason` on `CrewMember` (`src/types/index.ts`, `src/utils/validation.ts`). Existing v1 LocalStorage data hydrates safely without migration loss.
  - **Store & Logic:** `blockOrder`, `unblockOrder`, and `setCrewAvailability` in `src/store/useKitchenStore.ts` preserve original order status/priority/deadline/assignee/project and log `ActivityEntry` events. `recommendChefsForOrder` (`src/utils/smartAssignment.ts`) excludes unavailable chefs, and `calculateProjectReadiness` (`src/utils/intelligence.ts`) surfaces blocked orders as critical insights.
  - **UI:** `BlockOrderModal.tsx` and `EightySixedBoard.tsx` on `/app/kitchen` (with `"Kitchen is clear"` empty state), `86'D` badge and block/unblock actions in `OrderCard.tsx` and `OrderDetailModal.tsx`, plus `UNAVAILABLE` banner and toggle in `CrewCard.tsx` / `CrewPage.tsx`.
- **2. Chef's Specials (Reusable Templates):**
  - **Domain & Persistence:** Added `ProjectTemplate` & `TemplateOrderDef` (`src/types/index.ts`), 3 starter templates (`Workshop`, `Hackathon`, `Club Recruitment` in `src/data/starterTemplates.ts`), and backward-compatible `templates` persistence in `useKitchenStore.ts`.
  - **UI (`src/components/projects/SpecialsModal.tsx`):** Accessible from `/app` (`OverviewPage.tsx`). Supports browsing starter/custom templates, saving an existing project as a custom template, editing/deleting custom templates with confirmation, and applying a template with editable order drafts and relative deadline calculation (never copying old IDs or crew assignments).
- **3. End-of-Shift Z-Report:**
  - **Utility (`src/utils/zReport.ts`):** `generateZReport` & `formatZReportPlainText` compute scoped overview counts, deadline health, crew summary, priority breakdown, deterministic shift observations, and recorded historical activity.
  - **UI (`src/components/reports/ZReportModal.tsx`):** Accessible from `/app` (header & per-`ProjectCard`) and `/app/kitchen`. Supports browser printing (`window.print()` with `@media print` rules in `src/index.css`) and plain-text clipboard copy for WhatsApp/Discord.
- **4. Grease-Pencil Overdue Treatment:**
  - **Visual & Motion (`src/components/orders/OrderCard.tsx`, `src/components/orders/OrderDetailModal.tsx`):** Restrained tomato-red `"LATE"` stamp + hand-drawn SVG underline (`motion.path` drawing once on viewport entry, respecting `useReducedMotion()`). Distinct from `86'D` blocked indicators and never shown on `served` orders.

---

## 8. Reliability Pass (30 December 2026)

No features, dependencies, storage key or `STORAGE_VERSION` changed.

- **Damaged saves (`src/utils/recovery.ts`, `hydrateKitchenData` in `useKitchenStore.ts`):**
  - When a save fails validation, its exact text is copied to `orderup-kitchen-storage-recovery` before anything else. Loading never writes to the live key.
  - Valid records are kept. Safe fields (descriptions, optional details, an unreadable assignee or due date) are cleared; a record with any other invalid field is left out. Nothing is guessed, and every loss is listed.
  - Orders whose project is missing are left out, and assignments to missing chefs are cleared; both are reported.
  - Invalid JSON loads the demo workspace, with the original still kept. If the browser has no room for the copy, saving is paused until the user discards the original.
  - `RecoveryNotice.tsx` (in `AppShell`) explains what happened and offers download or confirmed discard. Repeated damage adds copies and never replaces earlier ones.
- **Backups:** Exports include `templates`. Importing a backup without that field keeps the current templates; an invalid one is rejected before anything changes. The three starters are always present, without duplicates (`withStarterTemplates`).
- **Weather:** Changing a project's location clears its stored coordinates, so the new place is looked up.
- **Message Decoder:** The sender prefix is removed before parsing. A chef is assigned only when addressed or given a duty; several possible owners give no assignee and low confidence. `Rahul: please ...` treats Rahul as the sender. Unmatched drafts have no project, and the user must pick one before creating the order.
- **Smart Assignment:** Skills and roles match whole words (simple plurals allowed). Scoring weights are unchanged.
- **Z-Report printing:** Print CSS outputs only the report, across as many pages as needed.
- **Kitchen drag-and-drop:** The whole ticket is draggable (previously only the grip). Columns are the only drop targets, since order within a column is derived from sorting. Touch uses a 200 ms press and hold so swipes still scroll. Arrow keys move a picked-up ticket between columns. `@dnd-kit/sortable` and `@dnd-kit/utilities` are no longer imported.
- **Repository:** Added `.gitignore`; `node_modules` and `dist` are no longer tracked. Removed the unused `PhasePlaceholder.tsx` and outdated phase wording.
- **Verification:**
  - `npm test`: **8 test files, 97/97 tests passed** (`dataSafety.test.ts` 14, `logicFixes.test.ts` 39, `OrderBoard.test.tsx` 3 and 3 new `App.test.tsx` tests added).
  - `npm run build`: passed, both here and from a clean copy after `npm ci`. Vite still warns about the single ~802 kB JS bundle.
  - Checked in headless Edge: recovery across reloads, live Open-Meteo lookups after a location change, a 3-page printed Z-Report, and ticket dragging by mouse, emulated touch and keyboard.
  - Not checked: other browsers, a paper printer, a physical phone, or a live Vercel deployment.
- **Known limitation:** A project whose location was changed before this fix may still hold the old coordinates. Changing the location to another place and back corrects it.

---

## 9. Phase 5: Motion, Materiality & Mobile (30 December 2026)

No dependency, route, storage key or `STORAGE_VERSION` changed.

- **Motion language (`src/utils/motion.ts`):** Paper slides, ink lands, nothing floats or loops (since section 11 this includes the landing rail). Shared durations and easings; transform, opacity and clip-path only. `useCalmMotion()` gives the final state at once under `prefers-reduced-motion`.
- **One-off cues (`src/store/orderMoments.ts`):** The Kitchen store records "just created", "just served" and "just dropped" outside the persisted state. A cue plays once, so loading, navigating, restoring or importing never replays it.
  - **Printer:** `createOrder` and `applyTemplate` queue tickets. They print at the top of `To Do`, staggered (capped at 8 steps), then slide to their sorted place.
  - **Stamps (`InkStamp.tsx`):** `SERVED`, `86'D` (shakes, then peels off on unblock) and the landing `ORDER UP!`.
  - **Z-Report:** Unrolls on opening. Print CSS removes clipping, masks, transforms and texture, so printing is safe even mid-animation. A `.txt` download was added.
- **Materials (`src/index.css`):** Inline SVG grain and ink masks (no image files), `.paper-slip`, `.perforation`, `.thermal`, `.halftone`.
- **Phones and tablets (below 1024px, `useIsCompact`):** `BottomNavigation.tsx` (replaces `MobileNavigation.tsx`) with a More sheet for Intelligence, Settings and Z-Report. The Kitchen shows one column, chosen with `BoardTab` selectors that are also drop targets. Dialogs are bottom sheets with sticky actions and keyboard-aware height. Toasts appear at the top.
- **Dialogs (`Modal.tsx`):** Focus moves in, is trapped and returns; Escape closes only the top dialog.
- **Accessibility:** Muted text darkened to `#66625C`, small tomato text to `#B03227`, visible focus restored everywhere, form errors use `role="alert"`, 44px targets on phones.
- **Verification:**
  - `npm test`: **9 test files, 104/104 tests passed** (`src/phase5.test.tsx` adds 7). `tsc --noEmit` and `npm run build` passed.
  - Headless Edge, desktop 1280px: printer, batch printing, stamps and no replay, 86'D, mouse and keyboard drag, Z-Report and print output, reduced motion, export/import, live weather.
  - Headless Edge, emulated phones: every route at 320, 360, 375, 390 and 430px without sideways scrolling or undersized targets; dialogs, touch drag and the Decoder flow at each of those widths.
  - Not checked: a physical phone or real on-screen keyboard, Safari, Firefox, a paper printer, or a live Vercel deployment.
- **Known limitations:** The app ships as one ~816 kB JS file (239 kB gzipped). On touch tablets at 1024px and wider, which use the desktop layout, a few secondary controls are smaller than 44px.

---

## 10. Order Story, Evidence & Livelier Demo (30 December 2026)

No dependency, route, storage key or `STORAGE_VERSION` changed.

- **Demo workspace:** Opens mid-shift, with `ORD-110` 86'd and six activity entries whose text and times match their orders. Existing saved workspaces keep their data; Settings > Restore Demo Workspace loads the new demo.
- **Decoder evidence (`messageDecoder.ts`):** Each suggestion carries `evidence`, the positions in `sourceText` that each field was read from. `MarkedMessage.tsx` highlights and labels them. Parsing results are unchanged.
- **Landing:** `OrderStorySection.tsx` (section 02) replaces `MessageDecoderSection.tsx` and keeps its three samples, slightly reworded so the real Decoder reads them fully. It passes the message to `/app/decoder` through router state. `TryItLink.tsx` links each section to its page in the app.
- **Simulate a rush:** Lives on the landing sample board, not in the app, so it cannot add fake orders to a real workspace. Its readiness number is a simplified sample score, not `calculateKitchenRush`.
- **Copy:** "Deterministic" wording in the interface was replaced with plain language.
- **Verification:** `npm test`: **10 test files, 112/112 tests passed** (`src/story.test.tsx` adds 8). `npm run build` passed. Checked in headless Edge at 1280px and with emulated phones at 320 and 375px; not on a physical phone.

---

## 11. Scroll-Driven Landing Story (30 December 2026)

Landing page only. No dependency, route, storage, business logic or order workflow changed. Design rules live in `.claude/skills/orderup-scroll-storytelling/SKILL.md`; read it before changing landing motion.

- **Order story (`components/landing/story/`):** `OrderStorySection.tsx` picks one of two layouts. `StoryScene.tsx` (at least 1024x640, motion allowed) is the page's only pinned scene: CSS `position: sticky` in a 370vh track, one ticket from chat to stamp. `StoryStack.tsx` (everything else, including reduced motion) is five beats in normal flow under a sticky step bar. This replaces the click-through "Next" version described in section 10.
- **Timeline:** `storyData.ts` holds the step, rest and stamp positions as scroll progress. All state is derived from progress, so the scene runs backwards too. React state changes only when the step changes.
- **Five-step process (`StoryProcess.tsx`):** Small numbered tags on a line filled by scroll. Upcoming is outlined in grey, active is tomato, completed is charcoal (see section 13). Steps are buttons that scroll to that step.
- **`useSceneProgress.ts`:** Section progress plus `reach`, how far things may travel: 1 on large screens, 0.35 on compact, 0 for reduced motion.
- **One motion idea per section:** chaos slips gather (01), the ticket travels (02), the Kitchen board stays still (03), the crew falls into line (04), the dark room widens and its headline lights up (05), the stamp lands (CTA). The rail between hero and 01 moves only with scrolling; its endless loop was removed.
- **Verification:** `npm test`: **10 test files, 115/115 tests passed**. `npm run build` passed. Checked in headless Edge: desktop pinning, release, reverse scrolling, step buttons and keyboard; emulated phones at 320, 360, 375, 390 and 430px; reduced motion; and with `IntersectionObserver` disabled. Not checked on a physical phone or in other browsers.

---

## 12. Event Intelligence & External Integrations (31 December 2026)

**Guiding idea:** one *Event details* sheet per project (`EventDetailsModal`: Schedule, Venue, Registration), opened from the project card or Kitchen Intelligence. No new routes or navigation items. Setup, endpoints and limits are in README under "Event Integrations".

**Data model (all optional, `STORAGE_VERSION` stays 1):**
- `Workspace.holidayCountry`, `Workspace.closedDates[]`; `Project.venue`, `Project.registration`.
- Venue coordinates live in the existing `Project.latitude/longitude`, so weather needs no second location model. While a venue is pinned, editing the `location` text keeps the pin (it is just a room note); without one, the old rule still clears the coordinates.
- Recovery checks closed dates one by one, so one damaged entry does not lose the rest.

**Data flow:**
- Holidays: `AppShell` → `useHolidayLoader` → `useHolidayStore` (keyed by place and year) → `holidayService` (TurnShift, 1-day cache). Everything else reads `useSchedule()` and the pure functions in `utils/schedule.ts`.
- Venue: `VenueTab` → `searchVenues` (queue, 1.1 s gap, 30-day cache) → `updateProject` → `WeatherPanel`.
- QR: `QrCodeModal` → `generateQrCode` (draw, then scan the picture) → PNG, SVG or print.
- Calendar: `buildCalendarItems` feeds the Google link, the `.ics` file and `sendToGoogleCalendar` alike.

**Decisions to keep:**
- Holidays and closed dates only warn. They never move a deadline and never change the readiness formula.
- The board marks only nationwide holidays and closed dates. Weekends and regional holidays appear in detail views.
- Holidays come from TurnShift only. Do not hardcode a holiday list in the app; the landing page's January 2027 sample is the one fixed copy and is labelled as a sample.
- Nominatim: no search-as-you-type on the public server.
- Google: public client ID only; token in a module variable in `googleCalendarService.ts`, never in a store, LocalStorage or an export. Call it "sending", not "syncing": it is one way.
- QR codes are static. Do not describe them as dynamic, tracked or usable for attendance.
- `.print-sheet` (was `.z-report-printable`) is the shared print rule for the Z-Report and the QR poster.

**Verified:** 160/160 tests (45 new), TypeScript and build pass. In Edge against the live services: Overview, Kitchen, Intelligence, Settings and Event details at 1280, 375 and 320 px; Event details at 360, 390, 430 and 768 px; services blocked and recovered; QR codes in three styles, SVG and the print layout read by a separate decoder (jsQR). Google's real sign-in script loads; connecting and sending were tested only with a stand-in account.

**Not verified:** a real Google account, physical phones, a paper print, other browsers.

**Next:** run Google with a real client ID; a server for lasting connection and two-way sync; event start times (projects only store dates).

---

## 13. Feature Visibility, TurnShift & Landing Refinement (31 December 2026)

- **Holiday source replaced.** The first holiday service had no data for India, so TurnShift took its place. New optional field `Workspace.holidayRegion` (`IN-TN`); no storage migration. The old cache key is removed after the first good reply.
- **Where the event tools are:** `EventDesk` ("Next up") on Overview, Date/Venue/Sign-up buttons on each project card, "Event details" in the Kitchen when a project is selected, a prompt after creating a project, and "Event planning" in Settings. No new routes or navigation items. `/app` accepts router state `{ eventTab }` to open a tab.
- **Landing grid:** `.page-x` in `index.css` is the shared column (up to 104rem); `.bleed-right` and `--edge` let a piece run off the page on purpose. Do not go back to one narrow centred column.
- **Section numbers:** `SectionMark` (small mono number, rule, plain label). Large numerals are only for real figures such as the readiness score.
- **Section 05, `FrontOfHouseSection`:** fixed sample data in `landingEventData.ts` run through the real `getDateFlags`/`getRunUp`; no network calls. `public/landing/venue-map.svg` is drawn from OpenStreetMap data (ODbL), so its credit must stay. `sample-qr.svg` holds a plain note.
- **Motion:** crew is a roster that slides into line (04); posters and pins are put up (05); hero papers sway on the rail. Kitchen Rush is now 06.
- **Verified:** 167/167 tests, TypeScript, build. Headless Edge: landing at 320, 360, 375, 390, 430, 768, 1024, 1280, 1536, 1920 and 2560 px, reduced motion at 390 and 1280; app at 375 and 1280; live TurnShift, venue, weather and QR; services blocked. Google sending again only with a stand-in account.
- **Not verified:** a real Google account, physical phones, a paper print, other browsers.
