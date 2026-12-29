# AI Use Disclosure (`AI_USE.md`)

This document records how AI-assisted development tools were used while building **ORDER UP**, in the interest of transparency and academic/engineering honesty.

## Tools Used

- **Antigravity (AI Coding Assistant):** Used across Phases 1, 2, and 3 to scaffold the React + TypeScript + Vite project, implement UI components, Zustand state management, Zod validation schemas, deterministic utilities (readiness scoring, smart assignment, message decoder, analytics), Open-Meteo integration, and Vitest test suites, as well as to maintain `PROJECT_CONTEXT.md`.
- **ChatGPT / LLM Planning (Specification Authoring):** Used to structure the three-phase product specification documents (`ORDER_UP_01_FOUNDATION.md`, `ORDER_UP_02_CORE_PRODUCT.md`, `ORDER_UP_03_INTELLIGENCE_AND_POLISH.md`).

## Human Direction & Verification

- **Product & Architecture Decisions:** The kitchen metaphor, visual identity (Cream `#F5EEDC`, Tomato Red `#C83E32`, Charcoal `#292827`), feature scope, and phase boundaries were defined by the developer in the specification documents.
- **Runtime & Build Verification:** Automated unit and integration tests (`npm test`) and production builds (`npm run build`) were executed in the workspace to verify TypeScript compilation, store persistence, business logic, and component integration.
- **No External AI Runtime Dependency:** The application itself does **not** call any paid LLM or AI API at runtime. Both Smart Chef Assignment and the Message Decoder are implemented as deterministic, inspectable TypeScript utilities.
