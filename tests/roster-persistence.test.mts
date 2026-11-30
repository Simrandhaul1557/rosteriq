import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";

import type { SqlValue } from "@backend/lib/auth-db.ts";
import type { RosterEntry } from "@backend/lib/roster-types.ts";

const temporaryDirectory = mkdtempSync(join(tmpdir(), "rosteriq-test-"));
process.env.ROSTERIQ_DB_PATH = join(temporaryDirectory, "rosteriq.sqlite");

const { findUserByEmail, getDatabase, insertInitialUser } = await import(
  "@backend/lib/auth-db.ts"
);
const { getRosterRun } = await import("@backend/lib/roster-db.ts");
const { currentMonth, getMonthDays } = await import("@backend/lib/roster-dates.ts");
const { getEmployeeUnavailability } = await import("@backend/lib/roster-engine.ts");
const {
  RosterOperationError,
  assignBackup,
  createAllocation,
  createHolidayAndRegenerate,
  createLeaveAndRegenerate,
  deleteAllocation,
  deleteHolidayAndRegenerate,
  generateRosterForMonth,
  getRosterWorkspaceData,
  publishRosterForMonth,
  setAvailabilityAndRegenerate,
  updateRuleAndRegenerate,
  updateWeeklyOffAndRegenerate,
} = await import("@backend/lib/roster-service.ts");

const month = currentMonth();
const [year, monthNumber] = month.split("-").map(Number);
const adjacentMonthDate = new Date(Date.UTC(year, monthNumber, 1));
const adjacentMonth = adjacentMonthDate.toISOString().slice(0, 7);
let reliefAllocationId = "";

function scalar<T>(sql: string, parameters: SqlValue[] = []): T {
  return getDatabase().prepare(sql).get(...parameters) as T;
}

function rosterEntryCount(selectedMonth: string): number {
  return scalar<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM roster_entries
     INNER JOIN rosters ON rosters.id = roster_entries.roster_id
     WHERE rosters.month = ?`,
    [selectedMonth],
  ).count;
}

function employeeDay(
  entries: RosterEntry[],
  selectedMonth: string,
  date: string,
  employeeId: string,
): RosterEntry[] {
  return entries.filter(
    (entry) =>
      entry.date === `${selectedMonth}-${date}` && entry.employeeId === employeeId,
  );
}

after(() => {
  getDatabase().close();
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

test("registration is atomically limited to the first workspace account", () => {
  const firstAccount = {
    id: "owner-account",
    email: "owner@example.com",
    name: "Workspace Owner",
    passwordHash: "test-password-hash",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  assert.equal(insertInitialUser(firstAccount), true);
  assert.equal(
    insertInitialUser({
      ...firstAccount,
      id: "second-account",
      email: "second@example.com",
    }),
    false,
  );
  assert.equal(scalar<{ count: number }>("SELECT COUNT(*) AS count FROM users").count, 1);
  assert.equal(findUserByEmail(firstAccount.email)?.id, firstAccount.id);
});

test("publication blocks the seeded gap and succeeds after a real relief allocation", () => {
  const initial = getRosterWorkspaceData(month);
  const gapDate = `${month}-12`;
  const gap = initial.conflicts.find(
    (conflict) =>
      conflict.type === "coverage_gap" &&
      conflict.date === gapDate &&
      conflict.brandProcessId === "bp-harbor-ndr",
  );
  assert.ok(gap);
  assert.equal(gap.required, 1);
  assert.equal(gap.actual, 0);
  assert.throws(
    () => publishRosterForMonth(month),
    (error) =>
      error instanceof RosterOperationError &&
      /Resolve all blocking coverage conflicts/.test(error.message),
  );

  const candidate = initial.data.employees.find(
    (employee) =>
      employee.active &&
      employee.id !== "emp-017" &&
      !getEmployeeUnavailability(initial.data, employee.id, gapDate) &&
      !initial.entries.some(
        (entry) =>
          entry.date === gapDate &&
          entry.employeeId === employee.id &&
          entry.status === "working",
      ),
  );
  assert.ok(candidate);

  reliefAllocationId = "qa-harbor-relief";
  const resolved = createAllocation({
    id: reliefAllocationId,
    employeeId: candidate.id,
    brandProcessId: "bp-harbor-ndr",
    isPrimary: false,
    active: true,
    month,
  });
  assert.equal(
    resolved.conflicts.some(
      (conflict) =>
        conflict.type === "coverage_gap" &&
        conflict.date === gapDate &&
        conflict.brandProcessId === "bp-harbor-ndr",
    ),
    false,
  );

  const published = publishRosterForMonth(month);
  assert.equal(published.run.status, "published");
  assert.ok(published.run.publishedAt);
  assert.equal(getRosterRun(month)?.status, "published");
});

test("manual edits return a published roster to draft and survive regeneration once", () => {
  const published = getRosterWorkspaceData(month);
  assert.equal(published.run.status, "published");
  const generatedEntry = published.entries.find(
    (entry) => entry.status === "working" && entry.brandId,
  );
  assert.ok(generatedEntry?.brandId);

  const edited = assignBackup({
    month,
    date: generatedEntry.date,
    brandId: generatedEntry.brandId,
    employeeId: generatedEntry.employeeId,
    note: "Persistence regression manual override",
  });
  assert.equal(edited.run.status, "draft");
  assert.equal(edited.run.publishedAt, null);
  assert.equal(edited.run.generatedAt, published.run.generatedAt);

  const editedDay = employeeDay(
    edited.entries,
    month,
    generatedEntry.date.slice(-2),
    generatedEntry.employeeId,
  );
  assert.equal(editedDay.length, 1);
  assert.equal(editedDay[0].source, "manual");
  assert.equal(editedDay[0].note, "Persistence regression manual override");

  const regenerated = generateRosterForMonth(month);
  const regeneratedDay = employeeDay(
    regenerated.entries,
    month,
    generatedEntry.date.slice(-2),
    generatedEntry.employeeId,
  );
  assert.equal(regeneratedDay.length, 1);
  assert.equal(regeneratedDay[0].source, "manual");
  assert.equal(regeneratedDay[0].brandId, generatedEntry.brandId);
  assert.equal(regeneratedDay[0].note, "Persistence regression manual override");
  assert.equal(publishRosterForMonth(month).run.status, "published");
});

test("global workforce changes invalidate other published roster months", () => {
  getRosterWorkspaceData(adjacentMonth);
  assert.equal(publishRosterForMonth(adjacentMonth).run.status, "published");
  assert.equal(getRosterRun(adjacentMonth)?.status, "published");

  const changed = updateWeeklyOffAndRegenerate("emp-001", "Sat", month);
  assert.equal(
    changed.data.employees.find((employee) => employee.id === "emp-001")?.weeklyOff,
    "Sat",
  );
  assert.equal(changed.run.status, "draft");
  assert.equal(getRosterRun(adjacentMonth)?.status, "draft");
  assert.equal(getRosterRun(adjacentMonth)?.publishedAt, null);

  const ruleChanged = updateRuleAndRegenerate(
    "bp-harbor-ndr",
    "all_days",
    1,
    month,
  );
  assert.equal(
    ruleChanged.data.brandProcesses.find((item) => item.id === "bp-harbor-ndr")?.minStaff,
    1,
  );
});

test("holiday creation and deletion regenerate operating-calendar requirements", () => {
  const before = getRosterWorkspaceData(adjacentMonth);
  const holidayDate = `${adjacentMonth}-05`;
  assert.equal(before.data.holidays.some((holiday) => holiday.date === holidayDate), false);

  const withHoliday = createHolidayAndRegenerate({
    month: adjacentMonth,
    date: holidayDate,
    name: "Persistence Test Holiday",
  });
  assert.ok(withHoliday.summary.required < before.summary.required);
  assert.equal(
    scalar<{ count: number }>(
      "SELECT COUNT(*) AS count FROM holidays WHERE date = ?",
      [holidayDate],
    ).count,
    1,
  );

  const holiday = withHoliday.data.holidays.find((item) => item.date === holidayDate);
  assert.ok(holiday);
  const withoutHoliday = deleteHolidayAndRegenerate(holiday.id, adjacentMonth);
  assert.equal(withoutHoliday.summary.required, before.summary.required);
  assert.equal(
    scalar<{ count: number }>(
      "SELECT COUNT(*) AS count FROM holidays WHERE date = ?",
      [holidayDate],
    ).count,
    0,
  );
});

test("availability updates persist and remove incompatible generated assignments", () => {
  const before = getRosterWorkspaceData(month);
  const workingEntry = before.entries.find(
    (entry) =>
      entry.status === "working" &&
      entry.source === "generated" &&
      entry.date.startsWith(month),
  );
  assert.ok(workingEntry);
  const date = workingEntry.date.slice(-2);

  const unavailable = setAvailabilityAndRegenerate({
    id: "qa-unavailable",
    month,
    employeeId: workingEntry.employeeId,
    date: workingEntry.date,
    available: false,
    reason: "Persistence regression training",
  });
  assert.equal(
    employeeDay(unavailable.entries, month, date, workingEntry.employeeId).some(
      (entry) => entry.status === "working",
    ),
    false,
  );
  assert.equal(
    scalar<{ available: number }>(
      "SELECT available FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    ).available,
    0,
  );

  setAvailabilityAndRegenerate({
    id: "qa-available",
    month,
    employeeId: workingEntry.employeeId,
    date: workingEntry.date,
    available: true,
    reason: "Persistence regression available",
  });
  assert.equal(
    scalar<{ count: number }>(
      "SELECT COUNT(*) AS count FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    ).count,
    1,
  );
  assert.equal(
    scalar<{ available: number }>(
      "SELECT available FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    ).available,
    1,
  );
});

test("pending leave persists and deleting relief restores the intentional blocking gap", () => {
  const leaveDate = getMonthDays(month)[2];
  createLeaveAndRegenerate({
    month,
    employeeId: "emp-003",
    startDate: leaveDate,
    endDate: leaveDate,
    type: "planned_leave",
    status: "pending",
    reason: "Persistence regression pending request",
  });
  assert.equal(
    scalar<{ count: number }>(
      `SELECT COUNT(*) AS count FROM leave_requests
       WHERE employee_id = ? AND start_date = ? AND end_date = ? AND status = 'pending'`,
      ["emp-003", leaveDate, leaveDate],
    ).count,
    1,
  );

  const withoutRelief = deleteAllocation(reliefAllocationId, month);
  assert.equal(
    withoutRelief.data.allocations.some(
      (allocation) => allocation.id === reliefAllocationId,
    ),
    false,
  );
  assert.ok(
    withoutRelief.conflicts.some(
      (conflict) =>
        conflict.type === "coverage_gap" &&
        conflict.date === `${month}-12` &&
        conflict.brandProcessId === "bp-harbor-ndr",
    ),
  );
  assert.throws(() => publishRosterForMonth(month), RosterOperationError);
});

test("a failed regeneration rolls back both the input mutation and roster replacement", () => {
  const before = getRosterWorkspaceData(month);
  const entryCount = rosterEntryCount(month);
  const leaveCount = scalar<{ count: number }>(
    "SELECT COUNT(*) AS count FROM leave_requests",
  ).count;
  const leaveDate = getMonthDays(month)[3];
  const database = getDatabase();
  database.exec(`
    CREATE TRIGGER qa_block_roster_insert
    BEFORE INSERT ON roster_entries
    WHEN NEW.roster_id = 'roster-${month}'
    BEGIN
      SELECT RAISE(ABORT, 'QA roster insert failure');
    END;
  `);

  try {
    assert.throws(
      () =>
        createLeaveAndRegenerate({
          month,
          employeeId: "emp-004",
          startDate: leaveDate,
          endDate: leaveDate,
          type: "planned_leave",
          status: "approved",
          reason: "Rollback regression leave",
        }),
      /QA roster insert failure/,
    );
  } finally {
    database.exec("DROP TRIGGER IF EXISTS qa_block_roster_insert");
  }

  assert.equal(rosterEntryCount(month), entryCount);
  assert.equal(
    scalar<{ count: number }>("SELECT COUNT(*) AS count FROM leave_requests").count,
    leaveCount,
  );
  assert.equal(getRosterRun(month)?.generatedAt, before.run.generatedAt);
  assert.ok(generateRosterForMonth(month).entries.length > 0);
});
