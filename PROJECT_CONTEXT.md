# PROJECT_CONTEXT.md — ORDER UP

> Continuity record across all three development phases. This document reflects what actually exists in the repository at the end of each phase.

---

## 1. Product

- **Product Purpose:** ORDER UP is a project and task management platform for student clubs, technical societies, college organisations, and event teams. It uses a restaurant kitchen as its visual and conceptual metaphor—not as a restaurant-management app, but to make coordinating club projects, people, and deadlines structured and enjoyable.
- **Target Users:** College student clubs, coding/technical societies, cultural clubs, entrepreneurship cells, and student-led event committees (typically 5–50 active members, without hard limits).
- **Product Hierarchy:**
  - **Workspace:** Student organisation (demo: `VIT Tech Collective`)
  - **Projects:** Events and initiatives (e.g., `TechFest '26`, `HackNight 4.0`, `Design Sprint`)
  - **Orders:** Individual tasks with status, priority, assignee, and deadline
  - **Crew / Chefs:** Club members carrying orders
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
  - **Tomato Red (`#C83E32`):** Primary brand accent (`--accent-primary`), primary CTAs, active navigation highlights, and urgent/rush indicators.
  - **Charcoal (`#292827`):** Main typography, strong borders, ticket drop shadows (`4px 4px 0px #292827`), and high-contrast dark sections (`KitchenRushSection`, `LandingFooter`).
  - Supporting status accents: Herb (`#2F6F4E`) for served/ready states and Mustard (`#C48A1E`) for high-priority/attention states.
- **Typography:**
  - **Display (`--font-display`):** `DM Serif Display` (Georgia fallback) for editorial headlines and section titles.
  - **Interface (`--font-sans`):** `Inter` for UI controls, body copy, and navigation.
  - **Monospace (`--font-mono`):** `JetBrains Mono` for order ticket IDs (`#ORD-104`), deadlines, uppercase labels, and metadata.
- **Design Tokens:** Centralised in `src/index.css` using Tailwind CSS v4 `@theme` and `:root` CSS custom properties.
- **Component Conventions:**
  - Functional React components with TypeScript interfaces.
  - Mixed shape language: sharp `2px–3px` editorial/ticket containers with `1px–2px` charcoal borders and offset ticket shadows alongside `6px–8px` UI controls and cards.
  - Lucide React icons throughout; no emojis as UI icons.
- **Animation Conventions:**
  - `MotionConfig reducedMotion="user"` wraps the application root in `src/App.tsx`.
  - Scroll-linked hero parallax (`useScroll` + `useTransform`) and staggered entrance animations use `motion/react` and respect `useReducedMotion()`.
  - Marquee uses GPU-friendly CSS `translate3d` and disables animation under `prefers-reduced-motion: reduce`.
- **Responsive Design Decisions:**
  - Desktop (`lg+`): Sticky `Sidebar` (`w-68`) + spacious multi-column content area.
  - Mobile/Tablet (`< lg`): Sticky compact top header with slide-down `MobileNavigation` drawer; stacked Kitchen preview columns on small screens.

---

## 3. Technical Architecture

- **Framework & Tooling:**
  - React `19.1.0`, TypeScript `~5.8.3`, Vite `^6.3.5`
  - Tailwind CSS `^4.1.7` (`@tailwindcss/vite`)
  - React Router `^7.6.0` (`react-router-dom`)
  - Zustand `^5.0.5`
  - Motion for React (`motion` `^12.15.0`)
  - Lucide React (`lucide-react` `^0.511.0`)
  - Zod `^3.25.0` (installed for Phase 2/3 schema validation)
  - Vitest `^3.1.4`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
- **Folder Structure:**
  - `src/components/shared/` — Reusable UI primitives (`BrandMark`, `Button`, `Badge`, `Card`, `Avatar`, `OrderTicketCard`, `PhasePlaceholder`)
  - `src/components/layout/` — `AppShell`, `Sidebar`, `MobileNavigation`, `PageHeader`, `navigationConfig.ts`
  - `src/components/landing/` — `LandingNavbar`, `HeroSection`, `EditorialMarquee`, `ChaosSection`, `KitchenPreviewSection`, `CrewSection`, `KitchenRushSection`, `MessageDecoderSection`, `FinalCtaSection`, `LandingFooter`
  - `src/pages/` — `LandingPage.tsx` and `src/pages/app/*` (`OverviewPage`, `KitchenPage`, `CrewPage`, `IntelligencePage`, `DecoderPage`, `SettingsPage`)
  - `src/store/` — `useWorkspaceStore.ts` (minimal Phase 1 workspace & navigation state)
  - `src/data/` — `landingDemoData.ts` (sample orders and crew roster for the landing page storytelling & interactive preview)
  - `src/types/` — `index.ts`
  - `src/utils/` — `cn.ts`
- **Routing (`src/App.tsx`):**
  - `/` → `LandingPage`
  - `/app` → `AppShell` with nested routes:
    - `/app` (index) → `OverviewPage`
    - `/app/kitchen` → `KitchenPage`
    - `/app/crew` → `CrewPage`
    - `/app/intelligence` → `IntelligencePage`
    - `/app/decoder` → `DecoderPage`
    - `/app/settings` → `SettingsPage`
  - `*` → redirects to `/`
- **State Management Decisions:**
  - Minimal Zustand store (`useWorkspaceStore`) holds the demo workspace identity (`VIT Tech Collective`) and mobile drawer state. Interactive landing preview state is local to `KitchenPreviewSection` so it does not pollute `/app` state.

---

## 4. Implementation Status (Phase 1)

- **Pages Created:**
  - `LandingPage` (`/`)
  - `OverviewPage` (`/app`)
  - `KitchenPage` (`/app/kitchen`)
  - `CrewPage` (`/app/crew`)
  - `IntelligencePage` (`/app/intelligence`)
  - `DecoderPage` (`/app/decoder`)
  - `SettingsPage` (`/app/settings`)
- **Completed in Phase 1:**
  - Editorial landing page with staggered hero, rotating chaos phrase, marquee, 5 storytelling sections, interactive 3-column Kitchen preview (reusing `OrderTicketCard` with project tabs, status advancement, and reset), final CTA, and footer.
  - Responsive `/app` application shell with desktop `Sidebar`, mobile drawer `MobileNavigation`, `PageHeader`, and 6 working routes.
  - Design tokens (`src/index.css`) and reusable shared UI components.
- **Intentionally Deferred:**
  - No CRUD persistence, drag-and-drop board, smart assignment, real analytics, or AI/NLP message decoding in Phase 1. All `/app` station pages beyond `Overview` and `Settings` display clear `PhasePlaceholder` roadmaps.

---

## 5. Verification

- **Commands Used:**
  - `npm install`
  - `npm run build` (`tsc -b && vite build`)
  - `npm test` (`vitest run`)
- **Build & Test Results:**
  - `npm run build` (`tsc -b && vite build`): Passed in 5.30s (`dist/index.html` 1.07 kB, `dist/assets/index-kik6v14_.css` 34.09 kB, `dist/assets/index-CDxLrj2A.js` 467.01 kB).
  - `npm test` (`vitest run`): 1 test file passed, 4/4 tests passed (`src/App.test.tsx`).
- **Known Issues:** None identified. Note: `dnd-kit` and `recharts` are deferred to Phase 2 and Phase 3 respectively to avoid unused bundle weight in Phase 1.

---

## 6. Future Phases

### Phase 2 will implement:
- Projects.
- Tasks (Orders).
- Kitchen board (full interactive board with drag-and-drop via `dnd-kit`).
- Crew.
- Smart assignment.
- Persistence.
- Activity history.
- Real dashboard data.

### Phase 3 will implement:
- Kitchen Rush.
- Readiness intelligence.
- Weather.
- Message Decoder.
- Analytics (with `recharts`).
- Final quality and documentation.
