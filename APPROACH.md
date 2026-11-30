# RosterIQ approach note

# Problem interpretation

The assignment is not only a calendar screen. It requires a connected operating model: employees belong to pods, employees and brands connect through process-level allocations, each brand-process has an operating calendar and minimum staffing requirement, and the monthly roster must respond to leave, holidays, comp-offs, availability, and later changes.

I therefore separated the solution into four layers: relational data, a pure scheduling/validation engine, a server-only service layer, and an authenticated operational workspace.

The repository separates `frontend/` components and utilities from `backend/` authentication, database, domain, service, and Server Action modules. `src/app/` remains the thin Next.js route layer so both folders ship as one application and one deployment.

# Key decisions

1. **Process-level allocations.** An allocation links an employee to a brand-process rule and records whether the resource is primary or relief. This supports dedicated employees, shared employees, multiple processes, and minimum staffing greater than one without duplicating employee records.
2. **Employee-day assignments with bundled processes.** A roster entry assigns an employee to one brand for one day. The entry can cover several processes for that brand when the employee has eligible allocations. This represents overlapping process work while preventing cross-brand double booking.
3. **Hard constraints versus preferences.** Approved leave, comp-off, explicit unavailability, process operating days, one brand per day, and minimum staffing are hard rules. Weekly off is a preference because required coverage takes priority. Pending leave does not block until approved.
4. **Deterministic scarcity-first generation.** Tasks with fewer eligible candidates are handled first. Within a task, scarce processes and higher staffing requirements are handled first. Primary status, weekly-off avoidance, workload balance, and stable IDs make the result repeatable and explainable.
5. **Validation is independent of generation.** The validator recalculates eligible coverage from current active allocations and saved entries, so stale process links cannot satisfy staffing requirements. Manual edits cannot bypass the publication safeguard.
6. **Human resolution instead of silent relaxation.** When staffing is insufficient, the system leaves a visible gap and suggests real allocated backups. A person can add relief, correct inputs, change a rule, edit the roster, or keep it in draft.
7. **Persistent, atomic changes.** Leave, availability, weekly-off, rule, allocation, and holiday mutations update their inputs and regenerate the selected month inside one SQLite transaction. A failure rolls back both. Manual overrides survive regeneration and are revalidated; global workforce or rule changes return other published months to draft.
8. **Single-owner registration.** The first account in a fresh database becomes the workspace owner through an atomic count-and-insert operation. Later public registration attempts are rejected, while every dashboard mutation still checks its session independently.
9. **SQLite for the assessment scope.** Built-in `node:sqlite` keeps setup self-contained and demonstrates real constraints, transactions, and persistence without external credentials. A PostgreSQL adapter is the intended production scaling path.

# Sample-data intent

The dataset contains 32 employees, 4 pods, 10 brands, 4 processes, 34 brand-process rules, and 73 allocations. Eight brands have one primary employee and two have three, matching the requested approximate 80/20 split. Several rules require two employees, and many employees cover multiple processes.

The sample deliberately includes an unresolved case. Harbor Goods NDR operates every day and has one primary employee. That employee has approved leave on the 12th and there is no NDR relief allocation. A correct draft must show a blocking `0/1` gap rather than claim complete coverage.

# Automation and human control

The system automates candidate filtering, task ordering, assignment selection, process bundling, workload balancing, coverage calculations, conflict detection, and backup recommendations. People control configuration, leave approval, manual adjustments, conflict resolution, and publication. This keeps repetitive calculation consistent while preserving operational accountability.

# Suggested four-minute demo

1. **0:00–0:30 — Introduction:** Explain the employee → pod → brand → process → allocation model and the goal of a validated monthly roster.
2. **0:30–1:15 — Generate and explore:** Register/sign in, generate the month, show company and pod views, search, and open an employee's brand/process assignments.
3. **1:15–2:15 — Validate:** Open Coverage for the 12th, show Harbor Goods NDR at `0/1`, and connect the gap to approved leave and the missing relief allocation.
4. **2:15–3:15 — Resolve:** Add a relief allocation in Configuration, show the automatic regeneration and resolved coverage, then publish.
5. **3:15–4:00 — Change handling:** Make a manual employee-day edit, show the return to draft and revalidation, then sign out and confirm persistence after signing back in.

# Verification strategy

The pure engine is covered by Node's built-in test runner. Tests assert the dataset guarantees, all calendar modes, process bundling, absence of generated double bookings, input-order invariance, stale-allocation validation, manual-override preservation, the intentional Harbor Goods gap, leave/comp-off/unavailability behavior, pending-leave behavior, minimum staffing, shared-resource conflicts, validator detection, backup filtering, and summary totals. Isolated SQLite tests cover first-account registration, publication blocking and recovery, manual edits, cross-month invalidation, holiday creation/deletion, availability updates, allocation removal, and full rollback when regeneration fails. TypeScript, ESLint, production build, and browser workflow checks complement those automated tests.

# Known boundaries and next improvement

This is a single-organization assessment application with one owner account per database. SQLite is single-node, and there is no immutable audit history or role model. The model does not claim site, qualification, attendance, rest-period, or exact shift-time validation. Seeded exception records apply to the initialization month. Public-holiday creation and deletion are exposed; changing an existing holiday requires deleting and recreating it.

With one more week, the first priority would be immutable change history and optimistic concurrency control, followed by authenticated end-to-end mutation tests. Transactional regeneration, rollback, manual-override preservation, eligibility revalidation, and cross-month invalidation are already implemented. Those additions would make simultaneous editors and post-publication changes easier to evidence. Role-based approvals would follow.
