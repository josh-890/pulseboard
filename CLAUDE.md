# Pulseboard - Project Guidelines

## Project Overview

Pulseboard is a personal information management tool for tracking people in art/creative production — their profiles, work history, inter-personal connections, and the organizations/sets they're associated with. Data is stored in PostgreSQL and accessed via Prisma ORM.

## Tech Stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS + shadcn/ui
- **Database:** PostgreSQL via Prisma ORM
- **Linting:** ESLint + Prettier (strict)
- **Data:** Async service layer backed by Prisma queries

## Project Structure

```
prisma/
├── schema.prisma           # Database schema (source of truth for models)
└── seed.ts                 # Seed script with initial data
src/
├── app/                    # Next.js App Router pages
│   ├── layout.tsx          # Root layout (sidebar, theme provider)
│   ├── page.tsx            # / — Overview Dashboard
│   ├── people/
│   │   ├── page.tsx        # /people — People browser
│   │   └── [id]/
│   │       └── page.tsx    # /people/[id] — Person detail
│   ├── sets/
│   │   ├── page.tsx        # /sets — Sets gallery
│   │   └── [id]/
│   │       └── page.tsx    # /sets/[id] — Set detail
│   ├── projects/
│   │   ├── page.tsx        # /projects — Project list
│   │   └── [id]/
│   │       └── page.tsx    # /projects/[id] — Project detail
│   ├── labels/
│   │   ├── page.tsx        # /labels — Label browser
│   │   └── [id]/
│   │       └── page.tsx    # /labels/[id] — Label detail
│   ├── networks/
│   │   ├── page.tsx        # /networks — Network browser
│   │   └── [id]/
│   │       └── page.tsx    # /networks/[id] — Network detail
│   └── settings/
│       └── page.tsx        # /settings — Settings
├── components/
│   ├── ui/                 # shadcn/ui primitives (auto-generated)
│   ├── layout/             # Sidebar, Drawer, Shell
│   ├── dashboard/          # KPI cards, Activity feed, Quick actions
│   ├── people/             # Person browser + detail components
│   ├── sets/               # Sets gallery + detail components
│   ├── projects/           # Project list + detail components
│   ├── labels/             # Label browser + detail components
│   ├── networks/           # Network browser + detail components
│   ├── photos/             # Photo upload, gallery, lightbox (reused)
│   └── shared/             # TagInput, DeleteButton, etc.
├── generated/
│   └── prisma/             # Prisma-generated client (gitignored)
├── lib/
│   ├── db.ts               # Prisma client singleton
│   ├── services/           # Async data accessor functions (Prisma queries)
│   ├── types/              # Re-exports from Prisma + computed types
│   └── utils.ts            # Utility helpers (cn, formatRelativeTime)
└── styles/
    └── globals.css         # Tailwind directives + custom CSS
```

## Coding Standards

### TypeScript
- Strict mode enabled — no exceptions
- **No `any` types allowed** — use proper types, `unknown`, or generics
- Use `type` over `interface` unless extending is needed
- Export types from `lib/types/`
- Prisma-generated types are the source of truth for DB models — re-export from `lib/types/`

### Components
- Use function declarations for components: `export function ComponentName()`
- One component per file
- File names: `kebab-case.tsx` (e.g., `kpi-card.tsx`)
- Component names: `PascalCase` (e.g., `KpiCard`)
- Props type named `{ComponentName}Props`
- Colocate component-specific types with the component

### Styling
- Tailwind utility classes only — no inline styles, no CSS modules
- Use the `cn()` utility for conditional classes
- Follow the glassmorphism design system in `docs/style-guide.md`
- All components must be responsive (mobile-first)

### File Conventions
- File names: `kebab-case` for all files
- Directory names: `kebab-case`
- Named exports only — no default exports (except pages/layouts as required by Next.js)
- Barrel exports (`index.ts`) for component directories

### Data Layer
- PostgreSQL database accessed via Prisma ORM
- **Two databases:** `.env` → `pulseboard_dev` (default), `.env.production` → `pulseboard` (prod)
- All Prisma CLI commands use `.env` (dev) by default — safe for experimentation
- Use `scripts/deploy-migrations.sh` to apply migrations to production (prompts for confirmation)
- All service functions in `lib/services/` are **async** (return Promises)
- Access data through service functions — never import Prisma client directly in components
- Date fields (`updatedAt`, `time`) are `Date` objects — use `formatRelativeTime()` for display

### State Management
- URL searchParams for search/filter state on `/projects` and `/people`
- React `useState` for local component state (search input debounce)
- React Context for theme (dark/light mode)
- No external state libraries

## Key Architecture Docs
- `docs/architecture.md` — **Architecture reference** — complete system map (routes, services, actions, API routes, component hierarchy, data flows, invariants). **Read this first** when starting a new task. **Keep this document up to date** when adding/removing pages, services, actions, API routes, components, or changing data flows.
- `docs/style-guide.md` — Design tokens, color palette, glassmorphism system
- `docs/components.md` — Full component inventory with props
- `docs/data-model.md` — Database schema and relationships
- `docs/ux-ui-skill.md` — **UX/UI design skill** — apply to all UI work (layout, interactions, image handling, accessibility)
- `docs/agents.md` — **Agent runbook** — the seven programs that run outside the app (archive scan, cover, HD re-bake, archive upload, catalogue avatar, catalogue inventory, catalogue load — by hand and as a 15-minute scheduled pass with covers on request; catalogue join retired — the app matches): which switches matter, in what order to run them, and the traps. **Keep it current** when an agent gains a switch or a step.
- `docs/intensity-scale-calibration.md` — **Intensity scale calibration** (ADR-0045) — derivation, scientific comparison, consequence attributes, profiles, procedure, status and fit results of placing the boundaries by perceived load. **Keep it current** with every calibration decision, data change and fit.
- `docs/user-guide.md` — **User documentation** — comprehensive feature guide with workflows. **Keep this document up to date** when adding or changing features.

## Browser Verification (Playwright MCP)

After making UI changes, verify effects in the browser using Playwright MCP tools:

1. Ensure dev server is running (`npm run dev` on port 3000)
2. Navigate to affected route: `browser_navigate` → `http://localhost:3000/<route>`
3. Take an accessibility snapshot: `browser_snapshot` — verify content, structure, counts
4. Take a screenshot if visual verification is needed: `browser_screenshot`
5. Test interactions (search, filters): `browser_click`, `browser_fill`

### Routes to verify
| Route | What to check |
|---|---|
| `/` | KPI counts match DB, activity feed shows recent items |
| `/people` | Person cards render, search and filters work |
| `/people/[id]` | All sections visible, photos render |
| `/sets` | Set cards render, type filter works |
| `/sets/[id]` | Gallery renders, cast section shows persons |
| `/projects` | Project cards render, search and status filter work |
| `/labels/[id]` | Channels shown, linked projects visible |

## UX/UI Design Standards
- **Always follow `docs/ux-ui-skill.md`** when creating or modifying any UI component
- Every element must have all interaction states (hover, active, focus, disabled, loading, empty, error)
- Images: carousel with thumbnails, favorite selection, lightbox — see skill doc section 8
- Accessibility: WCAG AA contrast, keyboard navigation, semantic HTML, aria-labels
- Motion: purposeful transitions (150-250ms), respect prefers-reduced-motion

## Acceptance Criteria
- Zero TypeScript errors
- Responsive layout (mobile + desktop)
- Search and filters work on /people and /sets
- No `any` types anywhere in the codebase
- UI follows UX/UI skill guidelines (`docs/ux-ui-skill.md`)

## Test Data Cleanup
- After running Playwright tests, seeding data, or creating test records in the dev database, **always ask the user** whether to clean up the generated test data before ending the task
- Never leave test/seed artifacts in the database without confirming

## Context searches
- Always use Context7 MCP when I need library/API documentation, code generation, setup or configuration steps without me having to explicitly ask.