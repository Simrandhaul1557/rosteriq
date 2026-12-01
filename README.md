# RosterIQ

RosterIQ is a full-stack workforce roster assessment built with Next.js, TypeScript, and Neon Postgres in production, with SQLite for local development and tests. It models employees, pods, brands, processes, primary/relief allocations, operating calendars, minimum staffing, leave, comp-offs, holidays, and date-specific availability. The application generates a deterministic monthly roster, validates it, supports manual changes, and blocks publication while blocking conflicts remain.

The public site is separate from the authenticated operational workspace. The workspace uses persistent data rather than mocked API responses.

# Requirements

- Node.js 26 or newer for local SQLite development and tests.
- npm 10 or newer.
- A Neon Postgres database for Vercel deployments.

# Local setup

```bash
npm ci
cp .env.example .env.local
npm run dev
```

On Windows Command Prompt, use `copy .env.example .env.local` instead of `cp`.

Open [http://localhost:3000](http://localhost:3000), create the owner account at `/register`, and continue to `/dashboard`. Registration accepts only the first account in a fresh database; later visitors must sign in with that account. There is no default account or shared demo password.

Without `DATABASE_URL`, local development uses `.data/rosteriq.sqlite`; the schema and sample organization are created automatically. Delete that file while the development server is stopped to reset all accounts, sessions, workforce data, and rosters.

On Vercel, the app uses Neon Postgres. Add the Neon **pooled** connection string as `DATABASE_URL` in the Vercel project environment (Production and any Preview environments that need the database), then redeploy. The app creates its tables and sample organization on first use. Production intentionally fails with a configuration error rather than falling back to Vercel's temporary filesystem.

The Neon database starts with no owner account: create one at `/register` after deployment. Existing records in a prior SQLite file are not automatically copied; import them before switching if that file contains data you need to retain.

# Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Public origin used by metadata and sitemap generation. Set to the deployed HTTPS URL in production. |
| `DATABASE_URL` | Required on Vercel | Neon **pooled** PostgreSQL connection string used by production and Preview deployments. Keep it secret; do not commit it. |
| `ROSTERIQ_DB_PATH` | No | Local SQLite file location when `DATABASE_URL` is unset. Defaults to `.data/rosteriq.sqlite`. |

No external API keys are needed. Do not commit `.env.local`, database connection strings, or the `.data` directory.

# Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Create the production build. |
| `npm run start` | Run the production build. |
| `npm run typecheck` | Run strict TypeScript checking. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run the scheduler, dataset, authentication, and isolated SQLite persistence tests with Node's built-in test runner. |

# What is implemented

- Account registration, login, logout, and expiring database-backed sessions.
- A shared organization with 32 employees, 4 pods, 10 brands, 4 processes, 34 brand-process rules, and 73 allocations.
- Eight brands with one primary employee and two brands with three primary employees.
- Separate-process allocations, employees allocated to multiple processes, and same-brand process bundling.
- Three process calendar modes: all days, except public holidays, and off Sundays/public holidays.
- Per-process minimum staffing, including rules that require two employees.
- Weekly-off preferences, public holidays, approved planned leave, approved comp-off, pending leave, and explicit unavailability.
- Deterministic monthly generation with scarcity-first selection, primary-resource preference, weekly-off avoidance, and workload balancing.
- One brand per employee per day, with all eligible processes for that brand bundled into the employee-day assignment.
- Company and pod-filtered roster views, employee search, brand-process coverage, employee detail, and configuration views.
- Coverage gaps, cross-brand double bookings, stale-allocation mismatches, approved-leave conflicts, explicit-unavailability conflicts, primary-resource warnings, and weekly-off warnings.
- Manual employee-day assignment, manual day off, and backup suggestions based on real allocations and availability.
- Atomic input mutation plus roster regeneration for leave, availability, weekly-off, rule, allocation, and public-holiday changes.
- Manual overrides retained during regeneration and revalidated against current eligibility and availability.
- Allocation and employee management, plus public-holiday creation/deletion with automatic regeneration.
- Draft/published state, publication safeguards, automatic return to draft after later edits, and invalidation of other published months after global workforce or rule changes.
- A responsive public landing page and an authenticated Xira-style dashboard shell.

# Demo workflow

Use the current calendar month when assessing a fresh installation so the seeded exceptions are visible. For the checked-in November 2026 sample:

1. Register the owner account and sign in.
2. Select the month and generate the roster if it has not already been generated.
3. Open **Roster**. Show the company view, filter by pod, and search for an employee.
4. Open **Coverage** and select 12 November. Harbor Goods NDR requires one employee but has zero because its only primary, `emp-017`, has approved leave and no relief allocation.
5. Open **People**, select that employee or another record, and show weekly off, availability, leave, allocations, and upcoming assignments.
6. Open **Configuration** and add a relief allocation for Harbor Goods NDR to a suitable active employee. Saving automatically regenerates the roster.
7. Return to **Coverage** and show that the gap is resolved. Publish the roster.
8. Make a manual roster edit and show that the roster returns to draft and is validated again.
9. Add and remove a public holiday in **Configuration** to show calendar-driven regeneration, then make a global rule or allocation change and show that another published month returns to draft.

The intentional gap is useful for demonstrating both conflict detection and recovery. Publication is not allowed while error-severity conflicts remain; warnings require human review but do not block publication.

# Architecture

The repository keeps one deployable Next.js application with separate frontend and backend source folders:

- `frontend/` contains React components, interface primitives, and frontend utilities.
- `backend/` contains authentication, database access, domain logic, roster services, and Server Actions.
- `src/app/` remains the thin Next.js App Router route and metadata layer. Next.js requires routes in `app/` or `src/app/`; moving that directory to `frontend/app/` would stop route discovery.

The aliases `@frontend/*` and `@backend/*` make the boundary explicit. This is a source-code separation within one repository and one deployment, not two independently deployed services.

# Request and data flow

```text
Browser
  -> Next.js App Router page / Client Component
  -> authenticated Server Action
  -> Zod input validation
  -> roster service layer
  -> one PostgreSQL transaction (input change + generation + save)
  -> revalidate /dashboard
  -> refreshed Server Component data
```

The scheduling engine is pure and deterministic. It does not access the database, cookies, random values, or the current clock, which makes its behavior testable and repeatable for the same inputs.

# Main files

| Path | Responsibility |
| --- | --- |
| `src/app/page.tsx` | Public landing page and structured data. |
| `src/app/dashboard/page.tsx` | Authenticated workspace data loading. |
| `backend/actions/auth.ts` | Registration, login, and logout Server Actions. |
| `backend/actions/dashboard.ts` | Authenticated, validated roster Server Action entry points. |
| `backend/lib/auth.ts` | Password verification, session cookies, and current-user lookup. |
| `backend/lib/database.ts` | Neon connection pool, PostgreSQL transactions, and local SQLite fallback. |
| `backend/lib/auth-db.ts` | User/session schema and async persistence. |
| `backend/lib/roster-db.ts` | Roster schema, seed initialization, and async repositories. |
| `backend/lib/roster-service.ts` | Server-only orchestration and mutation rules. |
| `backend/lib/roster-engine.ts` | Roster generation, validation, backup candidates, and summaries. |
| `backend/lib/roster-seed-data.ts` | Realistic deterministic assessment dataset. |
| `backend/lib/roster-dates.ts` | UTC-based date and month utilities. |
| `backend/lib/roster-types.ts` | Shared roster domain types. |
| `frontend/components/dashboard/` | Operational roster workspace and editing UI. |
| `frontend/components/marketing/` | Public marketing sections and navigation. |
| `frontend/components/product/` | Reusable dashboard product preview. |
| `frontend/components/ui/` | Shared interface primitives. |
| `frontend/lib/utils.ts` | Frontend class-name utility. |
| `tests/roster-engine.test.mts` | Scheduler and dataset regression tests. |
| `tests/roster-persistence.test.mts` | Isolated SQLite mutation, rollback, publication, and persistence tests. |

# Database model

- **Employees** belong to a pod and carry a role, weekly-off preference, preferred shift, and active flag.
- **Pods** group employees and reference a pod lead.
- **Brands** represent client operations and have a stable code.
- **Processes** represent work categories such as CS, ACC, NDR, and RET.
- **Brand processes** join brands to processes and store the operating calendar, minimum staff, and shift label.
- **Allocations** join employees to brand-process rules and mark each allocation as primary or relief.
- **Holidays, leave requests, and availability** supply date-specific operating and employee constraints.
- **Rosters** represent one generated month and its draft/published state.
- **Roster entries** store one employee-day assignment, its brand, working/off status, source, and note.
- **Roster entry processes** store the processes covered by an employee-day, enabling one employee to cover multiple eligible processes for the same brand.
- **Users and sessions** use the same database but are separate from workforce records.

Foreign keys, uniqueness constraints, and indexes protect key relationships. In particular, an employee can have only one roster entry per day and one allocation per employee/brand-process pair.

# Authentication and authorization

Passwords are hashed with `crypto.scrypt`. Session tokens are random, stored as SHA-256 hashes, and sent in an HTTP-only, SameSite=Lax cookie that is Secure in production. Every roster mutation checks the current session independently and validates its inputs with Zod.

This assessment is a single shared organization. Registration is atomically limited to the first account in a fresh database, and that owner session can administer the workforce. Tenant isolation and role-based permissions are not implemented.

# Mutation consistency

Each leave, availability, weekly-off, rule, allocation, and holiday mutation runs with its roster regeneration inside one database transaction. If generation or persistence fails, both the input change and roster replacement roll back. Manual employee-day overrides survive regeneration, but their covered processes are recomputed from current active allocations and the operating calendar. Validation and coverage views use that same eligibility calculation, so stale saved process links cannot satisfy staffing requirements.

Global workforce or rule changes also return other published roster months to draft because their generated assignments may no longer match current configuration. Manual edits and holiday changes return the affected month to draft without regenerating unrelated months.

# Assessment questions

# 1. How did you model employees, brands, processes, pods, and their relationships?

Employees belong to pods. Pods optionally reference a lead employee. Brands and processes have a many-to-many relationship through `brand_processes`; each relationship has its own calendar, minimum staffing, and shift label. Employees connect to those brand-process rules through `allocations`, which distinguish primary from relief resources. Monthly assignments are employee-day roster entries linked to one brand and a set of covered processes. Holidays, leave, and availability are separate date-driven records so they can be changed without rewriting the roster model.

# 2. How does your system generate a roster and determine whether it satisfies the required constraints?

For every date in the selected month, the engine builds tasks for each brand with at least one operating process. It removes inactive or unavailable employees from the candidate pool, then orders tasks and processes by candidate scarcity and staffing demand. Within a task it selects distinct employees until each process minimum is met, preferring primary resources, avoiding weekly-off days where possible, then balancing workload and using stable IDs as the final tie-breaker.

Selecting an employee reserves that employee-day for one brand and credits every operating process they are eligible to cover for that brand. After generation, the validator independently recalculates eligible process coverage from current active allocations and saved entries, then checks double booking, approved leave, explicit unavailability, stale-allocation mismatches, weekly-off preferences, and primary-resource warnings. Publication is blocked if any error-severity conflict remains.

# 3. How did you handle the difference between single-resource brands and brands with multiple employees?

The sample has exactly eight single-primary brands and two brands with three primaries, matching the approximate 80/20 split. A primary allocation increases selection priority for its process. A single-primary brand therefore normally stays with its dedicated employee, while a multi-primary brand draws from its eligible primary pool and balances workload. Relief resources remain available when a primary is unavailable or already assigned elsewhere. Primary status is a preference, not permission to violate availability or double-book someone.

# 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

The employee is excluded from generation for that date. Eligible relief employees can cover the relevant processes. If no eligible relief exists, the engine leaves explicit coverage gaps rather than inventing capacity. It also emits a primary-unavailable warning for a single-primary brand. The included Harbor Goods example demonstrates this: its sole NDR primary is on approved leave on 12 November, NDR operates that day, and the draft has a blocking `0/1` gap. A scheduler can add a relief allocation, adjust availability/leave, change the rule, or keep the roster in draft. Allocation and availability changes automatically regenerate the affected month.

# 5. How does your system handle conflicting requirements or insufficient staffing?

Hard availability, one-brand-per-employee-day, and minimum staffing are enforced during generation and checked again during validation. Insufficient staffing produces coverage-gap errors with required/actual counts and real backup suggestions when available. Double bookings and assignments during approved leave or explicit unavailability are errors. Weekly-off deviations and a missing single-primary resource are warnings because coverage takes priority. The system never silently lowers a minimum or marks an unassigned requirement as covered. Humans resolve blockers through allocations, input corrections, rule changes, manual edits, or by retaining the roster as a draft.

# 6. Which parts of the process did you automate, and which did you leave under human control? Why?

Generation, candidate filtering, scarcity ordering, primary preference, workload balancing, same-brand process bundling, coverage counting, conflict detection, backup suggestions, and summary calculations are automated. Humans control workforce setup, allocation ownership, calendar and minimum-staffing rules, leave approval, availability corrections, manual overrides, conflict resolution, and publication. Automation handles repeatable calculation; people retain operational judgment and accountability for exceptions and the final roster.

# 7. If the company doubled its team and brand count, what would you change about your solution?

I would add tenant/organization scoping, paginated employee and allocation queries, materialized or indexed coverage aggregates, and more candidate indexes. The pure engine can remain, but task construction and candidate lookup should be split by date/brand so work can be parallelized without changing deterministic tie-breaking. I would also add audit events, role-based access, concurrency control for simultaneous editors, and load tests using a generated dataset at twice the current size.

# 8. If you had one additional week to work on this, what would you improve first?

I would first add immutable audit history with before/after values, optimistic concurrency detection, and authenticated end-to-end tests for every mutation. Transactional mutation/regeneration, manual-override preservation, eligibility revalidation, and rollback are already implemented and covered by isolated SQLite tests. The next improvements would make simultaneous editors and post-publication changes easier to evidence without weakening the current consistency safeguards. Role-based approvals would follow.

# Assessment coverage

| Requirement | Where it is handled |
| --- | --- |
| Central employee/brand/process/pod/allocation database | `roster-db.ts`, `roster-seed-data.ts` |
| Configurable operating calendars and minimum staffing | Configuration view, `updateRuleAndRegenerate` |
| Weekly offs, holidays, planned leave, comp-offs, availability | People and Configuration views, date utilities, engine |
| Monthly roster generation | Roster toolbar, `generateRosterForMonth`, pure engine |
| Company, pod, brand, process, and employee views | Roster, Coverage, People, and Configuration views |
| Conflict detection and manual editing | Validation engine, conflict center, employee-day dialog |
| Changes after generation | Atomic regenerating mutations, preserved manual overrides, draft/published transitions, cross-month invalidation |
| At least 30 employees | 32 seeded employees |
| Approximate 80/20 primary-resource split | 8 single-primary brands, 2 three-primary brands |
| Separate and overlapping processes | Process-level allocations and same-brand bundling |
| Public URL, repository, README, video, approach, LinkedIn | Submission links above; complete before submission |

# Verification

The project includes automated checks for dataset guarantees, calendar behavior, same-brand bundling, double-booking prevention, input-order invariance, stale-allocation validation, manual-override preservation, the intentional Harbor Goods gap, approved leave/comp-off/unavailability, pending leave, minimum staffing, shared-resource conflicts, validator behavior, backup recommendations, and summary totals. Isolated SQLite tests additionally cover first-account registration, publication blocking and recovery, persistent manual edits, cross-month invalidation, holiday creation/deletion, availability updates, allocation removal, and full rollback when regeneration fails.

Before submission, run:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Then exercise first-account registration, rejection of a second registration, login, generation, pod filtering, search, leave/availability/rule/allocation/holiday changes, manual edits, gap resolution, publishing, cross-month invalidation, sign-out, and the mobile layout against a clean QA database.

# Deployment

For Vercel, add the Neon pooled connection string as `DATABASE_URL` under **Project Settings → Environment Variables** for each deployment environment, then redeploy.

| Field | Value |
| --- | --- |
| Framework | Next.js |
| Install command | `npm ci` |
| Build command | `npm run build` |
| `NEXT_PUBLIC_SITE_URL` | Your public HTTPS origin |
| `DATABASE_URL` | Neon pooled PostgreSQL connection string; keep it secret |

After deployment, verify the public page and authentication flow rather than relying only on a successful build:

```bash
curl -I https://YOUR_PUBLIC_URL/login
curl -I https://YOUR_PUBLIC_URL/register
```

Then register through the deployed UI and confirm that generated roster changes persist after a refresh. The first request initializes the schema and sample organization in Neon; the first owner must register against that database.

# Assumptions and limitations

- The assessment models staffing requirements at the brand-process-day level. It does not model sites, qualifications, contracts, attendance, rest periods, or time-overlap constraints.
- `preferredShift` and the brand-process shift label are descriptive; the engine does not schedule exact start/end times or calculate rest between shifts.
- A weekly off is a soft preference. Coverage takes priority, and deviations are warnings.
- Only approved leave and approved comp-off block assignment. Pending leave remains visible but does not block generation.
- The seeded holidays, leave, and availability examples are inserted for the calendar month in which the roster database is first initialized. Other months can be generated but do not automatically receive copies of those exceptions.
- Public holidays are stored and enforced. Configuration supports creating and deleting holidays with automatic regeneration; changing an existing holiday requires deleting and recreating it.
- The scheduler is a deterministic heuristic, not a global optimization or constraint solver. It may leave gaps or preference warnings when staffing is insufficient.
- Registration is limited to one owner account per database. Accounts share one organization; there is no tenant isolation, administrative role model, approval workflow, or immutable audit log.
- Local SQLite is intended for development and tests. Vercel production requires `DATABASE_URL` and uses Neon Postgres.
