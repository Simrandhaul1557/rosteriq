import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";

import type { RosterEntry } from "@backend/lib/roster-types.ts";

const temporaryDirectory = mkdtempSync(join(tmpdir(), "rosteriq-test-"));
delete process.env.DATABASE_URL;
process.env.ROSTERIQ_DB_PATH = join(temporaryDirectory, "rosteriq.sqlite");

const {
  closeDatabaseForTests,
  executeSqlScript,
  queryRow,
  validateDatabaseConfiguration,
} = await import("@backend/lib/database.ts");
const {
  deleteSession,
  findSessionUser,
  findUserByEmail,
  insertInitialUser,
  insertSession,
} = await import("@backend/lib/auth-db.ts");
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

async function scalar<T extends Record<string, unknown>>(
  sql: string,
  parameters: (string | number | null)[] = [],
): Promise<T> {
  const result = await queryRow<T>(sql, parameters);
  assert.ok(result);
  return result;
}

async function rosterEntryCount(selectedMonth: string): Promise<number> {
  const result = await scalar<{ count: number | string }>(
    `SELECT COUNT(*) AS count
     FROM roster_entries
     INNER JOIN rosters ON rosters.id = roster_entries.roster_id
     WHERE rosters.month = ?`,
    [selectedMonth],
  );
  return Number(result.count);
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
  closeDatabaseForTests();
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

test("registration is atomically limited to the first workspace account", async () => {
  const firstAccount = {
    id: "owner-account",
    email: "owner@example.com",
    name: "Workspace Owner",
    passwordHash: "test-password-hash",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  assert.equal(await insertInitialUser(firstAccount), true);
  assert.equal(
    await insertInitialUser({
      ...firstAccount,
      id: "second-account",
      email: "second@example.com",
    }),
    false,
  );
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM users",
    )).count),
    1,
  );
  assert.equal((await findUserByEmail(firstAccount.email))?.id, firstAccount.id);
});

test("sessions persist and expired sessions are rejected", async () => {
  const sessionId = "qa-auth-session";
  const now = Date.now();
  await insertSession({
    id: sessionId,
    userId: "owner-account",
    expiresAt: now + 60_000,
    createdAt: new Date(now).toISOString(),
  });

  assert.deepEqual(await findSessionUser(sessionId, now), {
    id: "owner-account",
    name: "Workspace Owner",
    email: "owner@example.com",
  });
  assert.equal(await findSessionUser(sessionId, now + 60_000), undefined);
  await deleteSession(sessionId);
  assert.equal(await findSessionUser(sessionId, now), undefined);
});

test("production requires DATABASE_URL instead of falling back to SQLite", async () => {
  assert.throws(
    () => validateDatabaseConfiguration("production", undefined),
    /DATABASE_URL must be configured/,
  );
});

test("publication blocks the seeded gap and succeeds after a real relief allocation", async () => {
  const initial = await getRosterWorkspaceData(month);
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
  await assert.rejects(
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
  const resolved = await createAllocation({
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

  const published = await publishRosterForMonth(month);
  assert.equal(published.run.status, "published");
  assert.ok(published.run.publishedAt);
  assert.equal((await getRosterRun(month))?.status, "published");
});

test("manual edits return a published roster to draft and survive regeneration once", async () => {
  const published = await getRosterWorkspaceData(month);
  assert.equal(published.run.status, "published");
  const generatedEntry = published.entries.find(
    (entry) => entry.status === "working" && entry.brandId,
  );
  assert.ok(generatedEntry?.brandId);

  const edited = await assignBackup({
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

  const regenerated = await generateRosterForMonth(month);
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
  assert.equal((await publishRosterForMonth(month)).run.status, "published");
});

test("global workforce changes invalidate other published roster months", async () => {
  await getRosterWorkspaceData(adjacentMonth);
  assert.equal((await publishRosterForMonth(adjacentMonth)).run.status, "published");
  assert.equal((await getRosterRun(adjacentMonth))?.status, "published");

  const changed = await updateWeeklyOffAndRegenerate("emp-001", "Sat", month);
  assert.equal(
    changed.data.employees.find((employee) => employee.id === "emp-001")?.weeklyOff,
    "Sat",
  );
  assert.equal(changed.run.status, "draft");
  assert.equal((await getRosterRun(adjacentMonth))?.status, "draft");
  assert.equal((await getRosterRun(adjacentMonth))?.publishedAt, null);

  const ruleChanged = await updateRuleAndRegenerate(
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

test("holiday creation and deletion regenerate operating-calendar requirements", async () => {
  const before = await getRosterWorkspaceData(adjacentMonth);
  const holidayDate = `${adjacentMonth}-05`;
  assert.equal(before.data.holidays.some((holiday) => holiday.date === holidayDate), false);

  const withHoliday = await createHolidayAndRegenerate({
    month: adjacentMonth,
    date: holidayDate,
    name: "Persistence Test Holiday",
  });
  assert.ok(withHoliday.summary.required < before.summary.required);
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM holidays WHERE date = ?",
      [holidayDate],
    )).count),
    1,
  );

  const holiday = withHoliday.data.holidays.find((item) => item.date === holidayDate);
  assert.ok(holiday);
  const withoutHoliday = await deleteHolidayAndRegenerate(holiday.id, adjacentMonth);
  assert.equal(withoutHoliday.summary.required, before.summary.required);
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM holidays WHERE date = ?",
      [holidayDate],
    )).count),
    0,
  );
});

test("availability updates persist and remove incompatible generated assignments", async () => {
  const before = await getRosterWorkspaceData(month);
  const workingEntry = before.entries.find(
    (entry) =>
      entry.status === "working" &&
      entry.source === "generated" &&
      entry.date.startsWith(month),
  );
  assert.ok(workingEntry);
  const date = workingEntry.date.slice(-2);

  const unavailable = await setAvailabilityAndRegenerate({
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
    (await scalar<{ available: number }>(
      "SELECT available FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    )).available,
    0,
  );

  await setAvailabilityAndRegenerate({
    id: "qa-available",
    month,
    employeeId: workingEntry.employeeId,
    date: workingEntry.date,
    available: true,
    reason: "Persistence regression available",
  });
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    )).count),
    1,
  );
  assert.equal(
    (await scalar<{ available: number }>(
      "SELECT available FROM availability WHERE employee_id = ? AND date = ?",
      [workingEntry.employeeId, workingEntry.date],
    )).available,
    1,
  );
});

test("pending leave persists and deleting relief restores the intentional blocking gap", async () => {
  const leaveDate = getMonthDays(month)[2];
  await createLeaveAndRegenerate({
    month,
    employeeId: "emp-003",
    startDate: leaveDate,
    endDate: leaveDate,
    type: "planned_leave",
    status: "pending",
    reason: "Persistence regression pending request",
  });
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM leave_requests
       WHERE employee_id = ? AND start_date = ? AND end_date = ? AND status = 'pending'`,
      ["emp-003", leaveDate, leaveDate],
    )).count),
    1,
  );

  const withoutRelief = await deleteAllocation(reliefAllocationId, month);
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
  await assert.rejects(() => publishRosterForMonth(month), RosterOperationError);
});

test("a failed regeneration rolls back both the input mutation and roster replacement", async () => {
  const before = await getRosterWorkspaceData(month);
  const entryCount = await rosterEntryCount(month);
  const leaveCount = Number(
    (await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM leave_requests",
    )).count,
  );
  const leaveDate = getMonthDays(month)[3];
  await executeSqlScript(`
    CREATE TRIGGER qa_block_roster_insert
    BEFORE INSERT ON roster_entries
    WHEN NEW.roster_id = 'roster-${month}'
    BEGIN
      SELECT RAISE(ABORT, 'QA roster insert failure');
    END;
  `);

  try {
    await assert.rejects(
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
    await executeSqlScript("DROP TRIGGER IF EXISTS qa_block_roster_insert");
  }

  assert.equal(await rosterEntryCount(month), entryCount);
  assert.equal(
    Number((await scalar<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM leave_requests",
    )).count),
    leaveCount,
  );
  assert.equal((await getRosterRun(month))?.generatedAt, before.run.generatedAt);
  assert.ok((await generateRosterForMonth(month)).entries.length > 0);
});
