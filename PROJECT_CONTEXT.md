# PROJECT_CONTEXT.md — ORDER UP

> Continuity record across all three development phases. This document reflects what actually exists in the repository.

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
  - **Display (`--font-display`):** `DM Serif Display` (Georgia fallback) with `-0.025em` tracking for editorial headlines.
  - **Interface (`--font-sans`):** `Inter` for UI controls, body copy (`1.6` line height on longer prose), and navigation.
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
- **Phase 4 Test & Build Results:**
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
- **Sidebar Polish (`src/components/layout/Sidebar.tsx`):** Replaced outdated Phase 02 footer note with `Kitchen OS v0.3`.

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
