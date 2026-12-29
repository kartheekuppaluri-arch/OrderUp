**# ORDER UP — PHASE 2: CORE PRODUCT IMPLEMENTATION**



**## 0. YOUR ROLE AND IMPLEMENTATION RULES**



**You are implementing Phase 2 of ORDER UP, a polished, kitchen-themed project management application for student clubs and teams.**



**Phase 1 has already established the project's visual identity, landing page, application shell, navigation, component foundation, design tokens, and initial tests.**



**Your responsibility is to turn that foundation into a fully functional project-management application while preserving and improving the existing visual experience.**



**This is not a request to build a generic task manager with restaurant-related labels. The kitchen metaphor must influence the product's interaction design, information hierarchy, terminology, and visual details.**



**### Non-negotiable implementation principles**



**1. Inspect the existing codebase before changing anything.**

**2. Read `ORDER\_UP\_01\_FOUNDATION.md` and `PROJECT\_CONTEXT.md`.**

**3. Extend the existing architecture. Do not rebuild working Phase 1 components unnecessarily.**

**4. Preserve the established cream, tomato-red, and charcoal identity.**

**5. Reuse existing components, tokens, utilities, and animation patterns where appropriate.**

**6. Do not introduce unnecessary dependencies or duplicate functionality.**

**7. Every visible interactive control must work.**

**8. All displayed statistics must come from actual application data.**

**9. Validate user input and persisted data.**

**10. Make the application fully usable on desktop, tablet, and mobile.**

**11. Keep the application usable even if optional integrations or external services are unavailable.**

**12. Write and run meaningful tests.**

**13. Update `PROJECT\_CONTEXT.md` to describe the actual implementation.**

**14. Do not claim something is implemented unless it has actually been implemented and tested.**



**Do not sacrifice product quality to finish quickly. Prefer a smaller, correctly implemented feature over a large collection of incomplete features.**



**---**



**# 1. PRODUCT CONCEPT AND DESIGN LANGUAGE**



**ORDER UP is a project-management platform for student clubs.**



**Its central metaphor:**



**- Workspace = Kitchen.**

**- Projects = Events or initiatives being prepared.**

**- Tasks = Orders.**

**- Members = Chefs.**

**- Assigned tasks = Orders assigned to chefs.**

**- To Do = Orders waiting to be prepared.**

**- In Progress = Orders being cooked.**

**- Served = Completed orders.**



**The metaphor should be apparent without making the interface difficult to understand.**



**Use familiar language where it improves clarity. For example, an order card can show an assigned chef, deadline, priority, and status. Avoid inventing kitchen terminology for every small interaction.**



**### Visual identity**



**Preserve the existing palette:**



**- Cream: `#F5EEDC`**

**- Tomato red: `#C83E32`**

**- Charcoal: `#292827`**



**Continue using the established typography:**



**- DM Serif Display for major editorial headlines.**

**- Inter for general interface text.**

**- JetBrains Mono for ticket identifiers, metadata, counts, timestamps, and compact labels.**



**Maintain the established editorial direction:**



**- Strong typography.**

**- Asymmetric layouts where appropriate.**

**- Ticket-inspired components.**

**- Thin borders and deliberate shadows.**

**- Clear spacing and visual hierarchy.**

**- Subtle paper, receipt, and kitchen-ticket references.**

**- Restrained use of red for important actions and status emphasis.**



**Avoid:**



**- Generic SaaS dashboard styling.**

**- Excessive gradients.**

**- Excessive rounded cards.**

**- Glassmorphism.**

**- Decorative elements that do not communicate anything.**

**- Unnecessary animation.**

**- Random icons or emojis replacing meaningful interface design.**



**The product should feel like ORDER UP, not an unrelated admin template.**



**---**



**# 2. GLOBAL APPLICATION BEHAVIOUR**



**## 2.1 Scroll position and navigation**



**Implement consistent scroll behaviour throughout the application.**



**Requirements:**



**- Opening or refreshing the landing page should begin at the top of the page.**

**- Opening or refreshing an application route should begin at the top of the destination page.**

**- Navigating between application routes should reset the scroll position to the top.**

**- Valid hash navigation, such as `/#features`, must still scroll to the correct section.**

**- Updating filters, changing order status, opening a modal, or changing local component state must not unexpectedly reset the scroll position.**

**- Browser back and forward navigation must behave sensibly.**

**- Avoid conflicts between React Router and browser scroll restoration.**



**Implement this centrally rather than adding scroll-reset logic independently to every page.**



**## 2.2 Navigation**



**Preserve the existing application routes:**



**- `/app` — Overview**

**- `/app/kitchen` — Order board**

**- `/app/crew` — Crew management**

**- `/app/intelligence` — Kitchen Intelligence**

**- `/app/decoder` — Message Decoder**

**- `/app/settings` — Settings**



**All routes should render meaningful application content.**



**Do not leave placeholder pages with dead navigation links.**



**Phase 2 should implement the overview, kitchen, and crew experiences properly. The intelligence and decoder pages may retain clearly labelled Phase 3 functionality, but their navigation and existing Phase 1 presentation must remain intact.**



**---**



**# 3. APPLICATION DATA ARCHITECTURE**



**Create a coherent data model that supports multiple projects, orders, and crew members.**



**Do not hardcode individual project or member data inside page components.**



**Use TypeScript interfaces or types with clear separation between source data and derived calculations.**



**## 3.1 Workspace**



**Suggested structure:**



**- id**

**- name**

**- description**

**- createdAt**

**- updatedAt**



**The initial workspace can be named `VIT Tech Collective`.**



**Workspace information should be editable through Settings.**



**## 3.2 Project**



**A project represents an event, recruitment drive, workshop, or other club initiative.**



**Suggested structure:**



**- id**

**- name**

**- description**

**- category**

**- status**

**- startDate**

**- deadline**

**- location (optional)**

**- isOutdoorEvent**

**- createdAt**

**- updatedAt**



**Project status should be derived or updated consistently.**



**Possible project statuses:**



**- Planning**

**- Active**

**- Completed**

**- Archived**



**A project should contain multiple orders.**



**Projects must be independently selectable and manageable.**



**## 3.3 Order**



**An order is the central task entity.**



**Suggested structure:**



**- id**

**- ticketNumber**

**- title**

**- description**

**- projectId**

**- assigneeId (nullable)**

**- status**

**- priority**

**- dueDate (nullable)**

**- createdAt**

**- updatedAt**



**Status values:**



**- `todo`**

**- `in-progress`**

**- `served`**



**Priority values:**



**- `low`**

**- `medium`**

**- `high`**

**- `urgent`**



**Ticket numbers should be readable and unique within the workspace.**



**Example:**



**`ORD-104`**



**Do not reuse ticket numbers after an order has been deleted.**



**## 3.4 Crew member**



**Suggested structure:**



**- id**

**- name**

**- role**

**- specialty**

**- skills**

**- description**

**- avatar (optional)**

**- createdAt**



**A crew member can be assigned orders across multiple projects.**



**Do not restrict a chef to one project.**



**## 3.5 Activity entry**



**Maintain a lightweight activity history.**



**Suggested structure:**



**- id**

**- actionType**

**- entityType**

**- entityId**

**- description**

**- timestamp**



**Record meaningful events such as:**



**- Order created.**

**- Order edited.**

**- Order deleted.**

**- Order moved between statuses.**

**- Order assigned.**

**- Order unassigned.**

**- Priority changed.**

**- Deadline changed.**

**- Project created or updated.**

**- Crew member added or removed.**



**Activity entries must reflect actual actions.**



**Do not generate fake activity history to make the dashboard look populated.**



**---**



**# 4. STATE MANAGEMENT AND PERSISTENCE**



**Use the existing Zustand setup.**



**Create a clean store architecture. It is acceptable to divide the store into smaller slices or modules if that improves maintainability.**



**The store should manage:**



**- Workspace.**

**- Projects.**

**- Orders.**

**- Crew members.**

**- Activity history.**

**- Relevant application preferences.**



**Do not place all application logic inside one enormous Zustand component or page.**



**## 4.1 Persistence**



**Use LocalStorage for frontend persistence.**



**Requirements:**



**- Changes must survive page refreshes.**

**- Create, update, delete, assign, and status changes must persist.**

**- Projects and crew members must persist.**

**- Activity history must persist.**

**- Data must be restored correctly after reload.**



**Use Zustand persistence middleware if appropriate.**



**## 4.2 Persistence safety**



**Implement:**



**- A versioned storage schema.**

**- Zod validation when loading stored data.**

**- Safe handling of malformed or partially missing data.**

**- Sensible fallback behaviour.**

**- A migration strategy if the storage schema changes.**

**- A way to restore the demo workspace.**



**Do not allow malformed LocalStorage data to crash the entire application.**



**Do not persist values that can be calculated from existing data, such as completion percentages or total order counts.**



**Calculate these dynamically.**



**## 4.3 Data consistency**



**Handle relationships carefully.**



**Examples:**



**- An order must reference an existing project.**

**- An assigned chef must exist.**

**- Removing a chef must not leave broken assignee references.**

**- Deleting a project must not leave orphaned orders.**

**- Updating an order should update its `updatedAt` timestamp.**

**- Moving an order to Served should update its completion-related information consistently.**



**Use confirmation dialogs for destructive operations.**



**Do not use browser `alert()` or `confirm()`.**



**---**



**# 5. OVERVIEW DASHBOARD**



**Route: `/app`**



**The overview should provide a meaningful summary of the kitchen's current state.**



**It should not look like a generic collection of statistical cards.**



**## 5.1 Main summary**



**Display actual values for:**



**- Total orders.**

**- Pending orders.**

**- Orders in progress.**

**- Served orders.**

**- Overdue orders.**

**- Active projects.**

**- Overall completion percentage.**



**Definitions:**



**- Total = all orders.**

**- Pending = To Do orders.**

**- In Progress = orders currently being worked on.**

**- Served = completed orders.**

**- Overdue = orders with a deadline before today that are not Served.**



**Completion percentage:**



**`Served orders / Total orders × 100`**



**Handle an empty workspace without dividing by zero.**



**## 5.2 Kitchen overview**



**Include a visual summary of the three order states.**



**Use actual counts and meaningful visual indicators.**



**The user should be able to navigate directly to the Kitchen board.**



**## 5.3 Project overview**



**Show active projects with:**



**- Project name.**

**- Project category.**

**- Deadline.**

**- Number of orders.**

**- Completion percentage.**

**- Current status.**



**Allow users to open a project directly.**



**Include a clear action to create a new project.**



**## 5.4 Crew overview**



**Show each chef's current workload.**



**Include:**



**- Chef name.**

**- Active orders.**

**- Orders in progress.**

**- Served orders.**

**- Overdue orders, if applicable.**



**Active workload means To Do + In Progress.**



**Use actual calculated data.**



**## 5.5 Recent activity**



**Show recent real activity.**



**Examples:**



**- `Meera moved Poster Design to In Progress.`**

**- `Rahul was assigned Registration Setup.`**

**- `Venue Booking was marked Served.`**



**Use timestamps and readable descriptions.**



**If there is no activity, show an intentional empty state.**



**## 5.6 Upcoming deadlines**



**Show relevant upcoming deadlines.**



**Clearly distinguish overdue, due today, and upcoming orders.**



**Provide direct navigation to the corresponding order or project.**



**---**



**# 6. PROJECT MANAGEMENT**



**Projects are essential because ORDER UP must support multiple club initiatives simultaneously.**



**## 6.1 Project selection**



**Provide a way to view:**



**- All Projects.**

**- A specific project.**



**The Kitchen board and project-related summaries should respect the selected project context.**



**The user must be able to switch projects without losing data.**



**## 6.2 Project creation**



**Create a polished project form.**



**Fields:**



**- Project name.**

**- Description.**

**- Category.**

**- Start date.**

**- Event/deadline date.**

**- Location (optional).**

**- Outdoor event toggle.**



**Validate required fields.**



**Prevent invalid dates where appropriate.**



**## 6.3 Project editing**



**Allow users to edit project details.**



**Existing orders should retain their relationships when a project is edited.**



**## 6.4 Project deletion**



**Before deleting a project:**



**- Show a confirmation dialog.**

**- Explain that its associated orders will also be deleted, or provide an alternative safe archival approach.**

**- Never silently delete associated data.**



**If archival is implemented, make it clear how archived projects and their orders behave.**



**---**



**# 7. THE KITCHEN — ORDER BOARD**



**Route: `/app/kitchen`**



**This is the central product experience.**



**The order board should feel like a physical kitchen ticket system translated into a polished digital interface.**



**## 7.1 Three-column structure**



**Display three clearly differentiated sections:**



**1. TO DO**

**2. IN PROGRESS**

**3. SERVED**



**Each section should display:**



**- Status label.**

**- Number of orders.**

**- Appropriate visual treatment.**

**- Order cards belonging to that status.**



**Use a layout that works on desktop and adapts intelligently to smaller screens.**



**Do not force users to horizontally scroll through an excessively wide board on mobile.**



**## 7.2 Order cards**



**Every card must display:**



**- Order title.**

**- Ticket number.**

**- Deadline.**

**- Priority.**

**- Assigned chef.**

**- Project name.**



**Also show useful contextual information such as overdue state.**



**Use clear priority distinctions:**



**- Low.**

**- Medium.**

**- High.**

**- Urgent.**



**Avoid relying exclusively on colour to communicate priority.**



**Cards should have appropriate hover, focus, and pressed states.**



**## 7.3 Creating orders**



**Provide a prominent `New Order` action.**



**The form should contain:**



**- Order title.**

**- Description.**

**- Project.**

**- Assigned chef (optional).**

**- Priority.**

**- Deadline (optional).**



**Validation requirements:**



**- Title is required.**

**- Title must not be whitespace only.**

**- Project must be valid.**

**- Assignee must be valid if supplied.**

**- Priority must be a supported value.**

**- Deadline must be a valid date.**

**- Display useful field-level validation messages.**



**After successful creation:**



**- Add the order to the appropriate board column.**

**- Persist the data.**

**- Update the overview and workload summaries.**

**- Record an activity event.**

**- Show a concise success toast.**



**New orders should default to To Do.**



**## 7.4 Editing orders**



**Users must be able to edit:**



**- Title.**

**- Description.**

**- Project.**

**- Assignee.**

**- Priority.**

**- Deadline.**



**Changes should immediately update the interface and persist.**



**Do not lose unrelated order data when editing.**



**## 7.5 Deleting orders**



**Provide a clear delete action.**



**Use a confirmation dialog.**



**After deletion:**



**- Remove the order from the board.**

**- Update all derived statistics.**

**- Update crew workloads.**

**- Record a deletion event in the activity history.**



**## 7.6 Moving orders**



**Orders must move between:**



**- To Do.**

**- In Progress.**

**- Served.**



**Desktop:**



**Use a proper drag-and-drop implementation.**



**Mobile and touch:**



**Support touch-friendly drag interactions and provide an alternative way to change status, such as a clearly accessible action menu or status selector.**



**Do not make dragging the only way to change status.**



**Use `@dnd-kit` if it is compatible with the existing React setup.**



**Recommended packages, subject to compatibility checks:**



**- `@dnd-kit/core`**

**- `@dnd-kit/sortable`**

**- `@dnd-kit/utilities`**



**Use accessible keyboard sensors and appropriate drag overlays.**



**Do not install an obsolete or incompatible drag-and-drop library merely to get the feature working.**



**## 7.7 Ticket-like movement animations**



**Use Motion to make status changes feel tactile.**



**When an order moves between columns:**



**- Animate its layout transition.**

**- Use a crisp spring response.**

**- Give the card a subtle sense of sliding along a physical ticket rail.**

**- Avoid excessive rotation, bouncing, or elastic movement.**

**- Keep the transition short and responsive.**



**The interaction should feel like moving a paper ticket to another section of the kitchen.**



**Animations must not interfere with drag-and-drop functionality.**



**Respect reduced-motion preferences.**



**---**



**# 8. SEARCH, FILTERING AND SORTING**



**Provide practical tools for finding orders.**



**## 8.1 Search**



**Search by:**



**- Order title.**

**- Description.**

**- Ticket number.**

**- Project name.**

**- Chef name.**



**Search should be case-insensitive.**



**## 8.2 Filters**



**Provide filters for:**



**- Project.**

**- Chef.**

**- Priority.**

**- Status.**

**- Overdue orders.**



**Filters must work together.**



**For example:**



**A user should be able to select:**



**- TechFest '26.**

**- Meera Rao.**

**- High priority.**

**- In Progress.**



**The resulting board should show only orders matching all selected conditions.**



**## 8.3 Sorting**



**Support useful sorting options:**



**- Deadline: earliest first.**

**- Priority: urgent first.**

**- Recently created.**

**- Recently updated.**



**## 8.4 Filter experience**



**Display active filters clearly.**



**Provide an easy way to clear all filters.**



**When no orders match, show a useful empty state rather than a blank board.**



**Do not accidentally modify underlying order data when filtering or sorting.**



**---**



**# 9. CREW MANAGEMENT**



**Route: `/app/crew`**



**The Crew page should make it easy to understand who is working on what.**



**## 9.1 Crew overview**



**Display all workspace members.**



**Each member should have:**



**- Name.**

**- Role.**

**- Specialty or skills.**

**- Description.**

**- Active workload.**

**- Served order count.**

**- Overdue order count.**



**Use a consistent visual identity for crew cards.**



**## 9.2 Crew creation**



**Provide a form to add a crew member.**



**Fields:**



**- Name.**

**- Role.**

**- Specialty.**

**- Skills.**

**- Description.**



**Validate the name and other required fields.**



**## 9.3 Crew editing**



**Allow members to update their information.**



**Existing order assignments must remain intact.**



**## 9.4 Crew deletion**



**Before deleting a crew member:**



**- Show a confirmation dialog.**

**- Explain that their assigned orders will become unassigned.**

**- Remove the member safely.**

**- Do not delete their associated orders.**

**- Update workload summaries.**

**- Record the activity.**



**## 9.5 Member detail view**



**Allow the user to inspect a chef's workload.**



**Show:**



**- Assigned orders.**

**- To Do orders.**

**- In Progress orders.**

**- Served orders.**

**- Overdue orders.**

**- Relevant project names.**



**Allow navigation to an individual order.**



**---**



**# 10. WORKLOAD VISUALISATION**



**Workload must be meaningful and calculated from real assignments.**



**## 10.1 Active workload**



**Active workload:**



**`To Do + In Progress`**



**Served orders should not contribute to active workload.**



**## 10.2 Workload indicator**



**Each chef should have a visual workload indicator.**



**Use a five-segment ticket-slot bar.**



**Example:**



**`4 / 5`**



**The bar should show four filled segments out of five.**



**Workload labels:**



**- BALANCED.**

**- BUSY.**

**- OVERLOADED.**



**Define sensible thresholds and keep them consistent across the application.**



**The workload indicator should appear in:**



**- Crew cards.**

**- Relevant overview sections.**

**- Assignment recommendations.**



**Do not hardcode workload values.**



**If a member has no assigned orders, show a clear zero-workload state.**



**If a member exceeds the visual capacity of five, display the actual count while visually capping the five-segment bar.**



**---**



**# 11. SMART CHEF ASSIGNMENT**



**Implement a transparent assignment recommendation utility.**



**This is a recommendation system, not an automatic assignment system.**



**When creating or editing an order, provide an option to recommend an appropriate chef.**



**## 11.1 Recommendation factors**



**Consider:**



**1. Current active workload.**

**2. Number of urgent and high-priority active orders already assigned.**

**3. Skill or specialty match.**

**4. Existing deadlines and time pressure.**



**Use a transparent, deterministic scoring approach.**



**Do not introduce machine learning or external AI APIs for this feature.**



**## 11.2 Recommendation explanation**



**When suggesting a chef, explain why.**



**Examples:**



**- `Recommended because Meera has the lowest active workload.`**

**- `Recommended because Rahul has relevant design experience.`**

**- `This chef has fewer urgent orders than the other available members.`**



**Show relevant workload information.**



**## 11.3 User control**



**- The user must approve a recommendation.**

**- Never silently reassign an existing order.**

**- Always allow manual assignment.**

**- Allow an order to remain unassigned.**

**- Handle a workspace with no crew members.**



**Keep the scoring logic in a separate, testable utility.**



**---**



**# 12. LANDING PAGE POLISH AND MICRO-INTERACTIONS**



**Preserve the Phase 1 landing page structure and visual identity.**



**These changes should improve the existing implementation rather than replace it.**



**Inspect the current components and apply the following refinements.**



**## 12.1 Kitchen Preview — project filter tabs**



**Section: `02 / Kitchen Preview`**



**Use Motion's shared layout animation through `layoutId` for the active project filter.**



**Tabs include examples such as:**



**- All Projects.**

**- TechFest '26.**

**- Technical Workshop.**

**- Recruitment Drive.**



**Requirements:**



**- The active indicator should slide smoothly between tabs.**

**- Use a crisp spring animation.**

**- Make the active state visually obvious.**

**- Keep keyboard interaction accessible.**

**- Avoid layout jumps.**

**- Keep the existing project preview functionality intact.**



**When clicking `Start cooking` or `Mark served`, use a subtle ticket-rail transition.**



**The preview should demonstrate the feeling of moving a paper ticket through a kitchen.**



**These preview interactions must remain local to the landing-page preview and must not accidentally modify actual application data.**



**## 12.2 Kitchen Rush — readiness animation**



**Section: `04 / Kitchen Rush`**



**The existing readiness presentation includes a readiness percentage and warning information.**



**Refine its motion.**



**Requirements:**



**- Animate the percentage counter when the section first enters the viewport.**

**- Animate the readiness bar once on scroll entry.**

**- Use a viewport trigger equivalent to `viewport={{ once: true, amount: 0.4 }}`.**

**- Use a restrained animation duration.**

**- Add a subtle amber pulse only to the `2 ITEMS NEED ATTENTION` callout.**

**- Do not pulse the entire card.**

**- Do not continuously restart the counter.**

**- Ensure the final value remains visible under reduced-motion settings.**



**The existing preview values can remain illustrative in the landing page, but the actual application must never present illustrative values as real workspace analytics.**



**## 12.3 Marquee refinements**



**The editorial strip:**



**`PLAN IT. ASSIGN IT. TRACK IT. SERVE IT.`**



**Requirements:**



**- Slow the existing marquee slightly.**

**- Preserve its continuous movement.**

**- Pause on hover.**

**- Add a subtle directional shift based on scroll velocity if this can be implemented without causing performance issues.**

**- Keep the effect restrained.**

**- Avoid sudden speed changes or jitter.**

**- Disable movement under reduced-motion preferences.**



**Use the existing Motion infrastructure where possible.**



**Do not introduce a large animation dependency solely for this effect.**



**## 12.4 Message Decoder — sample pill animation**



**Section: `05 / Message Decoder`**



**When cycling through sample chat lines:**



**- Animate the three parsed pills into view.**

**- Use approximately 25ms stagger between pills.**

**- Apply a subtle ink-stamp settling effect.**

**- Avoid large scaling or bouncing.**

**- Keep text readable throughout.**

**- Respect reduced-motion settings.**



**The Phase 1 preview should remain a demonstration. Do not accidentally turn it into a fake functioning decoder.**



**## 12.5 Typography refinements**



**Preserve the existing font choices.**



**Display headlines:**



**- Use tighter tracking around `-0.025em`.**

**- Use approximately `1.03–1.08` line height on desktop.**

**- Preserve appropriate wrapping on mobile.**

**- Avoid excessive font sizes that cause overflow.**



**Body text:**



**- Target `16–18px` where appropriate.**

**- Use approximately `1.6` line height for longer copy.**

**- Maintain readable contrast.**



**Ticket metadata:**



**- Use JetBrains Mono.**

**- Use uppercase labels.**

**- Use tabular numerals.**

**- Apply to ticket IDs, timestamps, and counts.**



**Small labels:**



**- `RUSH`**

**- `BALANCED`**

**- `READY`**



**Use clean roman uppercase styling rather than unnecessary italics.**



**Do not apply these styles indiscriminately to every element.**



**## 12.6 Kitchen Rush eyebrow alignment**



**In `04 / Kitchen Rush`:**



**- Add approximately 14–18px of spacing between the kicker/eyebrow and the main headline.**

**- Align the right-hand readiness card's top border with the left-hand kicker baseline.**

**- Preserve the existing asymmetrical editorial composition.**

**- Avoid changing the section's overall character.**



**## 12.7 Sticky scroll-progress rail**



**Add a subtle 2px terracotta scroll-progress indicator directly beneath the landing-page navigation.**



**It should:**



**- Track actual page scroll progress.**

**- Begin at zero at the top.**

**- Progress smoothly as the user scrolls.**

**- Reach full width near the bottom.**

**- Remain visually unobtrusive.**

**- Work across viewport sizes.**



**On desktop, also provide a subtle active-section indicator using the existing `01–05` section numbering.**



**The indicator should reflect the section currently occupying the relevant viewport area.**



**Do not make it compete with the navigation.**



**On mobile, simplify or hide the numbered indicator if space is limited.**



**The progress indicator must not cause horizontal overflow.**



**## 12.8 Crew workload bars on landing page**



**Section: `03 / The Crew`**



**The existing crew preview includes workload information such as:**



**`ACTIVE ORDERS 4 / 5`**



**Add a five-segment ticket-slot bar under each chef's name or workload label.**



**Requirements:**



**- Five clear segments.**

**- Filled segments reflect the displayed workload.**

**- `4 / 5` should be immediately understandable visually.**

**- `BUSY` should remain readable.**

**- Use the same visual language as the actual Crew workload indicator.**



**Keep the landing preview data illustrative and separate from live workspace data.**



**## 12.9 Kitchen Rush spacing**



**Increase vertical breathing room between:**



**- Orders Served.**

**- Outstanding orders.**

**- Attention warning strip.**



**The warning strip should not feel squeezed against the metric cards.**



**Preserve the clean white readiness card and its existing framing.**



**## 12.10 Reduced-motion support**



**Respect `prefers-reduced-motion` throughout the application.**



**Use the existing Motion configuration and reduced-motion hooks.**



**Requirements:**



**- Marquee movement is disabled or made static.**

**- Scroll-velocity effects are disabled.**

**- Counter animations resolve immediately.**

**- Ticket transitions become instant or extremely restrained.**

**- Staggered pill animations become immediate.**

**- Drag-and-drop remains fully usable.**

**- Functional status changes must never depend on animation completion.**



**Do not remove important information when animations are disabled.**



**---**



**# 13. COMPONENT ARCHITECTURE AND REUSABILITY**



**Keep components focused and reusable.**



**Suggested component organisation, adapting to the existing folder structure:**



**- `OrderCard`**

**- `OrderBoard`**

**- `OrderColumn`**

**- `OrderForm`**

**- `OrderDetailModal`**

**- `OrderFilters`**

**- `ProjectSelector`**

**- `ProjectForm`**

**- `ProjectCard`**

**- `CrewCard`**

**- `CrewForm`**

**- `CrewWorkloadBar`**

**- `AssignmentRecommendation`**

**- `ActivityFeed`**

**- `ConfirmationDialog`**

**- `EmptyState`**

**- `ToastProvider` or the chosen toast integration**



**Avoid creating components for trivial one-off markup.**



**Avoid enormous page components containing all application logic.**



**Separate:**



**- Data models.**

**- Zustand store.**

**- Persistence.**

**- Validation schemas.**

**- Derived calculations.**

**- Assignment scoring.**

**- Date utilities.**

**- UI components.**

**- Page components.**



**Use a clear folder structure consistent with Phase 1.**



**---**



**# 14. DEPENDENCIES AND TECHNICAL QUALITY**



**The existing project already uses React, TypeScript, Vite, Tailwind CSS v4, React Router, Zustand, Motion, Lucide, Zod, and Vitest.**



**Do not replace the existing stack.**



**You may install additional packages when they materially improve implementation quality.**



**Recommended additions:**



**### Drag and drop**



**- `@dnd-kit/core`**

**- `@dnd-kit/sortable`**

**- `@dnd-kit/utilities`**



**Use these for accessible desktop and touch-friendly order movement.**



**### Notifications**



**- `sonner`**



**Use concise, consistent toast notifications for successful actions, validation feedback where appropriate, and recoverable errors.**



**Do not overuse notifications.**



**### Forms**



**The existing Zod dependency should be used for validation.**



**You may add `react-hook-form` and `@hookform/resolvers` if they genuinely simplify complex form handling and integrate cleanly with the current architecture.**



**Do not add them merely for the sake of using another package.**



**### Dates**



**Use native date handling or a lightweight date utility if necessary.**



**Avoid introducing a large date library for simple comparisons.**



**### Installation rules**



**Before installing anything:**



**1. Inspect `package.json`.**

**2. Check current React and TypeScript compatibility.**

**3. Check whether an equivalent dependency is already installed.**

**4. Install only the required packages.**

**5. Avoid unnecessary upgrades to unrelated dependencies.**

**6. Update the lockfile.**

**7. Run the build and tests after installation.**



**Do not install an entire component library just to implement a few dialogs or buttons.**



**Do not introduce a second animation system. Use the existing Motion dependency.**



**---**



**# 15. DEMO WORKSPACE AND INITIAL DATA**



**The first launch should feel like opening a real club workspace.**



**Provide a realistic demo workspace with fictional data.**



**Workspace:**



**`VIT Tech Collective`**



**Projects:**



**1. Annual Club Fest — TechFest '26.**

**2. Technical Workshop.**

**3. Recruitment Drive.**



**Crew examples:**



**- Meera Rao — Design Lead.**

**- Rahul Sharma — Development.**

**- Ananya Iyer — Marketing.**

**- Arjun Nair — Operations.**

**- Karthik Menon — Logistics.**



**Create realistic orders distributed across the projects.**



**Examples:**



**- Finalise event posters.**

**- Confirm auditorium booking.**

**- Publish registration form.**

**- Prepare workshop slides.**

**- Review sponsorship proposal.**

**- Design social media reel.**

**- Test event registration page.**

**- Coordinate volunteer schedule.**



**Include a sensible distribution across To Do, In Progress, and Served.**



**Include a small number of overdue orders so overdue behaviour can be demonstrated.**



**Avoid absurdly large demo datasets.**



**The demo workspace must be editable.**



**Provide a way to restore the original demo data.**



**Clearly distinguish demo data from user-created information where appropriate.**



**---**



**# 16. RESPONSIVE DESIGN**



**The application must work well on desktop, tablet, and mobile.**



**## Desktop**



**- Preserve the sidebar.**

**- Use the available screen width intelligently.**

**- Display the three-column Kitchen board where space permits.**

**- Keep forms and dialogs appropriately sized.**

**- Avoid oversized empty areas.**



**## Tablet**



**- Adapt the board columns.**

**- Preserve readable card widths.**

**- Allow sensible wrapping.**

**- Keep navigation accessible.**



**## Mobile**



**- Use the existing mobile navigation/drawer.**

**- Avoid horizontal page overflow.**

**- Use a sensible single-column or horizontally navigable board arrangement.**

**- Ensure order actions remain accessible.**

**- Forms should fit the viewport.**

**- Buttons should have comfortable touch targets.**

**- Drag-and-drop must not be the only way to move orders.**

**- Do not let sticky elements cover important content.**



**Test actual narrow viewport dimensions, not just the desktop browser.**



**---**



**# 17. ACCESSIBILITY AND INTERACTION QUALITY**



**Implement:**



**- Semantic buttons and form controls.**

**- Labels associated with inputs.**

**- Visible keyboard focus states.**

**- Keyboard-accessible dialogs.**

**- Escape-to-close behaviour where appropriate.**

**- Accessible drag-and-drop alternatives.**

**- Appropriate ARIA labels where necessary.**

**- Sufficient contrast.**

**- Reduced-motion support.**

**- Clear validation feedback.**

**- Screen-reader-friendly status changes where practical.**



**Do not make a card's entire surface clickable if it contains multiple independent interactive controls without carefully handling event propagation.**



**Avoid nested buttons.**



**---**



**# 18. TESTING REQUIREMENTS**



**Use the existing Vitest setup.**



**Do not rely exclusively on snapshots or tests that only check whether a page renders.**



**Test the actual business logic.**



**## 18.1 Order logic**



**Test:**



**- Creating an order.**

**- Editing an order.**

**- Deleting an order.**

**- Moving between statuses.**

**- Assigning a chef.**

**- Unassigning a chef.**

**- Changing priority.**

**- Updating deadlines.**

**- Ticket number uniqueness.**



**## 18.2 Date logic**



**Test:**



**- Overdue order.**

**- Due today.**

**- Future deadline.**

**- No deadline.**

**- Served order with a past deadline.**



**A Served order must not be considered overdue.**



**Use a consistent date comparison strategy and avoid timezone-related off-by-one errors.**



**## 18.3 Filtering**



**Test:**



**- Search by title.**

**- Search by ticket number.**

**- Search by project.**

**- Search by chef.**

**- Priority filtering.**

**- Status filtering.**

**- Overdue filtering.**

**- Multiple filters applied simultaneously.**

**- Clearing filters.**



**## 18.4 Workload calculations**



**Test:**



**- No assigned orders.**

**- Only To Do orders.**

**- Only In Progress orders.**

**- Served orders excluded from active workload.**

**- Multiple projects.**

**- Unassigned orders.**

**- Member with more than five active orders.**



**## 18.5 Smart assignment**



**Test:**



**- Lowest workload recommendation.**

**- Skill match.**

**- High-priority workload penalty.**

**- Equal scores.**

**- No available crew.**

**- Manual assignment override.**

**- Unassigned option.**



**Ensure deterministic results.**



**## 18.6 Persistence**



**Test:**



**- Saving changes.**

**- Reloading state.**

**- Invalid stored data.**

**- Missing fields.**

**- Migration or version handling.**

**- Resetting demo data.**

**- Referential integrity after deletion.**



**## 18.7 UI tests**



**Test important user flows:**



**- Create an order from the Kitchen page.**

**- Edit an existing order.**

**- Move an order to Served.**

**- Filter the board.**

**- Add a crew member.**

**- Remove a crew member safely.**

**- Create and switch projects.**

**- Confirm persistence after state changes.**



**Retain and update the original Phase 1 tests rather than discarding them.**



**---**



**# 19. ERROR HANDLING AND EMPTY STATES**



**Every major section should have an intentional empty state.**



**Examples:**



**- No projects yet.**

**- No orders in this column.**

**- No crew members yet.**

**- No orders match these filters.**

**- No recent activity.**



**Each empty state should provide an appropriate next action.**



**Handle:**



**- Invalid form input.**

**- Invalid persisted data.**

**- Missing assignee.**

**- Deleted project references.**

**- Missing deadlines.**

**- Unexpected state.**

**- Failed persistence operations where detectable.**



**Do not use fake loading indicators for synchronous LocalStorage operations.**



**Do not show success messages before the operation has actually succeeded.**



**---**



**# 20. PERFORMANCE**



**Keep the application responsive.**



**Requirements:**



**- Avoid unnecessary re-renders.**

**- Use selectors for Zustand where useful.**

**- Avoid expensive calculations inside repeated render paths.**

**- Use memoisation where it materially helps.**

**- Avoid excessive animation.**

**- Avoid installing large libraries unnecessarily.**

**- Keep the landing page's animation performance smooth.**

**- Avoid unnecessary LocalStorage writes.**

**- Do not persist derived statistics.**



**Do not prematurely optimise simple operations.**



**Prioritise readable and maintainable code.**



**---**



**# 21. PROJECT CONTEXT DOCUMENTATION**



**After Phase 2, update `PROJECT\_CONTEXT.md`.**



**This document is the canonical record of the actual project implementation.**



**Document:**



**- Current architecture.**

**- Folder structure.**

**- Dependencies and why they were introduced.**

**- Workspace, project, order, and crew models.**

**- Zustand store structure.**

**- LocalStorage persistence and schema version.**

**- Validation approach.**

**- Order lifecycle.**

**- Project management behaviour.**

**- Crew management behaviour.**

**- Workload calculations.**

**- Smart assignment scoring.**

**- Activity tracking.**

**- Search and filter implementation.**

**- Drag-and-drop implementation.**

**- Scroll restoration implementation.**

**- Landing-page motion improvements.**

**- Accessibility and responsive decisions.**

**- Tests written and their results.**

**- Build result.**

**- Known limitations.**

**- Features intentionally deferred to Phase 3.**



**Do not document planned features as completed features.**



**---**



**# 22. PHASE 2 ACCEPTANCE CRITERIA**



**Phase 2 is complete only when all the following are true.**



**### Core product**



**- \[ ] User can create projects.**

**- \[ ] User can edit projects.**

**- \[ ] User can delete or archive projects safely.**

**- \[ ] User can create orders.**

**- \[ ] User can edit orders.**

**- \[ ] User can delete orders.**

**- \[ ] User can assign and unassign chefs.**

**- \[ ] User can move orders between To Do, In Progress, and Served.**

**- \[ ] Drag-and-drop works on desktop.**

**- \[ ] Touch-friendly movement and alternative status controls work on mobile.**

**- \[ ] Order cards display all required information.**

**- \[ ] Search works.**

**- \[ ] Combined filters work.**

**- \[ ] Sorting works.**

**- \[ ] Overdue orders are highlighted correctly.**

**- \[ ] Crew management works.**

**- \[ ] Crew workload is calculated correctly.**

**- \[ ] Smart assignment provides explainable recommendations.**

**- \[ ] Activity history records actual changes.**

**- \[ ] Dashboard values are derived from real data.**

**- \[ ] Changes persist after refresh.**

**- \[ ] Invalid stored data does not crash the application.**



**### Design and interaction**



**- \[ ] Existing visual identity is preserved.**

**- \[ ] Landing page project tabs use smooth shared-layout animation.**

**- \[ ] Ticket status transitions feel tactile.**

**- \[ ] Kitchen Rush counter and progress bar animate once on entry.**

**- \[ ] Marquee is slower and pauses on hover.**

**- \[ ] Message Decoder preview pills use staggered transitions.**

**- \[ ] Crew preview includes five-segment workload indicators.**

**- \[ ] Scroll-progress rail works.**

**- \[ ] Desktop active-section indicator works.**

**- \[ ] Typography refinements are applied.**

**- \[ ] Kitchen Rush spacing and alignment are improved.**

**- \[ ] All motion respects reduced-motion preferences.**

**- \[ ] Every navigation link and visible control works.**



**### Technical quality**



**- \[ ] TypeScript build passes.**

**- \[ ] All tests pass.**

**- \[ ] No major console errors.**

**- \[ ] No horizontal overflow on mobile.**

**- \[ ] No broken routes.**

**- \[ ] No accidental data loss.**

**- \[ ] No fake dashboard statistics.**

**- \[ ] `PROJECT\_CONTEXT.md` is updated.**

**- \[ ] No unnecessary dependencies.**

**- \[ ] No secrets or API keys are introduced.**



**---**



**# 23. FINAL IMPLEMENTATION REPORT**



**When Phase 2 is finished, provide a clear report containing:**



**1. Features implemented.**

**2. Architecture and store changes.**

**3. Components created or modified.**

**4. Dependencies installed and reasons.**

**5. Persistence and validation details.**

**6. Landing-page improvements.**

**7. Responsive behaviour.**

**8. Tests added and actual test results.**

**9. Actual build result.**

**10. Known bugs or limitations.**

**11. Features intentionally deferred to Phase 3.**

**12. Recommended manual checks.**



**Do not simply say "Phase 2 completed."**



**Report actual results and distinguish between implemented, tested, and unverified functionality.**



**The objective is a reliable, polished, fully usable core product.**



**\*\*ORDER UP should feel like a real kitchen where every order has a place, every chef knows what they're working on, and the entire team can see what still needs to be served.\*\***

