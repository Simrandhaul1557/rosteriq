import "server-only";

import { randomUUID } from "node:crypto";

import {
  executeSql,
  isPostgresConfigured,
  lockTransaction,
  queryRow,
  queryRows,
  withTransaction,
  type DatabaseRow,
} from "@backend/lib/database";
import { currentMonth } from "@backend/lib/roster-dates";
import {
  seedAllocations,
  seedAvailability,
  seedBrandProcesses,
  seedBrands,
  seedEmployees,
  seedHolidays,
  seedLeaves,
  seedPods,
  seedProcesses,
} from "@backend/lib/roster-seed-data";
import type {
  Allocation,
  Availability,
  BrandProcess,
  Employee,
  Holiday,
  LeaveRecord,
  RosterDataSet,
  RosterEntry,
  RosterRun,
  Weekday,
} from "@backend/lib/roster-types";

let schemaPromise: Promise<void> | undefined;
let seedPromise: Promise<void> | undefined;

function ensureRosterSchema(): Promise<void> {
  if (schemaPromise) {
    return schemaPromise;
  }

  schemaPromise = withTransaction(async () => {
    await lockTransaction(674823);
    const podsSchema = isPostgresConfigured()
      ? `CREATE TABLE IF NOT EXISTS pods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        lead_employee_id TEXT
      )`
      : `CREATE TABLE IF NOT EXISTS pods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        lead_employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL
      )`;
    await executeSql(podsSchema);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS employees (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        pod_id TEXT NOT NULL REFERENCES pods(id),
        weekly_off TEXT NOT NULL CHECK (weekly_off IN ('Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
        preferred_shift TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
      )
    `);
    if (isPostgresConfigured()) {
      await executeSql(`
        DO $$
        BEGIN
          ALTER TABLE pods
            ADD CONSTRAINT pods_lead_employee_fk
            FOREIGN KEY (lead_employee_id) REFERENCES employees(id) ON DELETE SET NULL;
        EXCEPTION WHEN duplicate_object THEN
          NULL;
        END;
        $$
      `);
    }
    await executeSql(`
      CREATE TABLE IF NOT EXISTS brands (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        code TEXT NOT NULL UNIQUE
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS processes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        code TEXT NOT NULL UNIQUE
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS brand_processes (
        id TEXT PRIMARY KEY,
        brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
        process_id TEXT NOT NULL REFERENCES processes(id),
        calendar_rule TEXT NOT NULL CHECK (calendar_rule IN ('all_days', 'except_holidays', 'off_sundays_holidays')),
        min_staff INTEGER NOT NULL CHECK (min_staff >= 1),
        shift TEXT NOT NULL,
        UNIQUE (brand_id, process_id)
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS allocations (
        id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        brand_process_id TEXT NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
        is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        UNIQUE (employee_id, brand_process_id)
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS holidays (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS leave_requests (
        id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('planned_leave', 'comp_off')),
        status TEXT NOT NULL CHECK (status IN ('approved', 'pending')),
        reason TEXT NOT NULL,
        CHECK (start_date <= end_date)
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS availability (
        id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        available INTEGER NOT NULL CHECK (available IN (0, 1)),
        reason TEXT NOT NULL,
        UNIQUE (employee_id, date)
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS rosters (
        id TEXT PRIMARY KEY,
        month TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
        generated_at TEXT NOT NULL,
        published_at TEXT
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS roster_entries (
        id TEXT PRIMARY KEY,
        roster_id TEXT NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        brand_id TEXT REFERENCES brands(id),
        status TEXT NOT NULL CHECK (status IN ('working', 'off')),
        source TEXT NOT NULL CHECK (source IN ('generated', 'manual')),
        note TEXT,
        UNIQUE (roster_id, date, employee_id)
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS roster_entry_processes (
        entry_id TEXT NOT NULL REFERENCES roster_entries(id) ON DELETE CASCADE,
        brand_process_id TEXT NOT NULL REFERENCES brand_processes(id),
        PRIMARY KEY (entry_id, brand_process_id)
      )
    `);
    await executeSql("CREATE INDEX IF NOT EXISTS allocations_employee_idx ON allocations(employee_id)");
    await executeSql("CREATE INDEX IF NOT EXISTS allocations_brand_process_idx ON allocations(brand_process_id)");
    await executeSql("CREATE INDEX IF NOT EXISTS leave_employee_date_idx ON leave_requests(employee_id, start_date, end_date)");
    await executeSql("CREATE INDEX IF NOT EXISTS availability_employee_date_idx ON availability(employee_id, date)");
    await executeSql("CREATE INDEX IF NOT EXISTS roster_entries_roster_date_idx ON roster_entries(roster_id, date)");
  }).catch((error: unknown) => {
    schemaPromise = undefined;
    throw error;
  });

  return schemaPromise;
}

async function rows<T extends DatabaseRow>(
  sql: string,
  parameters: (string | number | null)[] = [],
): Promise<T[]> {
  return queryRows<T>(sql, parameters);
}

async function row<T extends DatabaseRow>(
  sql: string,
  parameters: (string | number | null)[] = [],
): Promise<T | undefined> {
  return queryRow<T>(sql, parameters);
}

export async function withRosterTransaction<T>(
  operation: () => Promise<T>,
): Promise<T> {
  await ensureRosterSeed();
  return withTransaction(operation);
}

export async function ensureRosterSeed(): Promise<void> {
  await ensureRosterSchema();
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = withTransaction(async () => {
    await lockTransaction(674822);
    const existing = await row<{ count: number | string }>(
      "SELECT COUNT(*) AS count FROM employees",
    );
    if (Number(existing?.count ?? 0) > 0) {
      return;
    }

    const month = currentMonth();
    for (const pod of seedPods) {
      await executeSql("INSERT INTO pods (id, name) VALUES (?, ?)", [pod.id, pod.name]);
    }
    for (const employee of seedEmployees) {
      await executeSql(
        `INSERT INTO employees (id, name, email, role, pod_id, weekly_off, preferred_shift, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          employee.id,
          employee.name,
          employee.email,
          employee.role,
          employee.podId,
          employee.weeklyOff,
          employee.preferredShift,
          employee.active ? 1 : 0,
        ],
      );
    }
    for (const pod of seedPods) {
      if (pod.leadEmployeeId) {
        await executeSql("UPDATE pods SET lead_employee_id = ? WHERE id = ?", [
          pod.leadEmployeeId,
          pod.id,
        ]);
      }
    }
    for (const brand of seedBrands) {
      await executeSql("INSERT INTO brands (id, name, code) VALUES (?, ?, ?)", [
        brand.id,
        brand.name,
        brand.code,
      ]);
    }
    for (const process of seedProcesses) {
      await executeSql("INSERT INTO processes (id, name, code) VALUES (?, ?, ?)", [
        process.id,
        process.name,
        process.code,
      ]);
    }
    for (const brandProcess of seedBrandProcesses) {
      await executeSql(
        `INSERT INTO brand_processes (id, brand_id, process_id, calendar_rule, min_staff, shift)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          brandProcess.id,
          brandProcess.brandId,
          brandProcess.processId,
          brandProcess.calendarRule,
          brandProcess.minStaff,
          brandProcess.shift,
        ],
      );
    }
    for (const allocation of seedAllocations) {
      await executeSql(
        `INSERT INTO allocations (id, employee_id, brand_process_id, is_primary, active)
         VALUES (?, ?, ?, ?, ?)`,
        [
          allocation.id,
          allocation.employeeId,
          allocation.brandProcessId,
          allocation.isPrimary ? 1 : 0,
          allocation.active ? 1 : 0,
        ],
      );
    }
    for (const holiday of seedHolidays(month)) {
      await executeSql("INSERT INTO holidays (id, date, name) VALUES (?, ?, ?)", [
        holiday.id,
        holiday.date,
        holiday.name,
      ]);
    }
    for (const leave of seedLeaves(month)) {
      await executeSql(
        `INSERT INTO leave_requests (id, employee_id, start_date, end_date, type, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          leave.id,
          leave.employeeId,
          leave.startDate,
          leave.endDate,
          leave.type,
          leave.status,
          leave.reason,
        ],
      );
    }
    for (const availability of seedAvailability(month)) {
      await executeSql(
        `INSERT INTO availability (id, employee_id, date, available, reason)
         VALUES (?, ?, ?, ?, ?)`,
        [
          availability.id,
          availability.employeeId,
          availability.date,
          availability.available ? 1 : 0,
          availability.reason,
        ],
      );
    }
  }).catch((error: unknown) => {
    seedPromise = undefined;
    throw error;
  });

  return seedPromise;
}

export async function loadRosterData(): Promise<RosterDataSet> {
  await ensureRosterSeed();
  const [pods, employeesRaw, brands, processes, brandProcesses, allocationsRaw, holidays, leaves, availabilityRaw] =
    await Promise.all([
      rows<{ id: string; name: string; leadEmployeeId: string | null }>(
        `SELECT id, name, lead_employee_id AS "leadEmployeeId" FROM pods ORDER BY name`,
      ),
      rows<{
        id: string;
        name: string;
        email: string;
        role: string;
        podId: string;
        weeklyOff: Weekday;
        preferredShift: string;
        active: number;
      }>(`
        SELECT id, name, email, role, pod_id AS "podId", weekly_off AS "weeklyOff",
               preferred_shift AS "preferredShift", active
        FROM employees ORDER BY name
      `),
      rows<{ id: string; name: string; code: string }>(
        "SELECT id, name, code FROM brands ORDER BY name",
      ),
      rows<{ id: string; name: string; code: string }>(
        "SELECT id, name, code FROM processes ORDER BY code",
      ),
      rows<{
        id: string;
        brandId: string;
        processId: string;
        calendarRule: BrandProcess["calendarRule"];
        minStaff: number;
        shift: string;
      }>(`
        SELECT id, brand_id AS "brandId", process_id AS "processId",
               calendar_rule AS "calendarRule", min_staff AS "minStaff", shift
        FROM brand_processes ORDER BY brand_id, process_id
      `),
      rows<{
        id: string;
        employeeId: string;
        brandProcessId: string;
        isPrimary: number;
        active: number;
      }>(`
        SELECT id, employee_id AS "employeeId", brand_process_id AS "brandProcessId",
               is_primary AS "isPrimary", active
        FROM allocations ORDER BY employee_id, brand_process_id
      `),
      rows<{ id: string; date: string; name: string }>(
        "SELECT id, date, name FROM holidays ORDER BY date",
      ),
      rows<{
        id: string;
        employeeId: string;
        startDate: string;
        endDate: string;
        type: LeaveRecord["type"];
        status: LeaveRecord["status"];
        reason: string;
      }>(`
        SELECT id, employee_id AS "employeeId", start_date AS "startDate",
               end_date AS "endDate", type, status, reason
        FROM leave_requests ORDER BY start_date, employee_id
      `),
      rows<{
        id: string;
        employeeId: string;
        date: string;
        available: number;
        reason: string;
      }>(`
        SELECT id, employee_id AS "employeeId", date, available, reason
        FROM availability ORDER BY date, employee_id
      `),
    ]);

  const employees = employeesRaw.map((employee) => ({
    ...employee,
    active: Boolean(employee.active),
  }));
  const allocations = allocationsRaw.map((allocation) => ({
    ...allocation,
    isPrimary: Boolean(allocation.isPrimary),
    active: Boolean(allocation.active),
  }));
  const availability = availabilityRaw.map((item) => ({
    ...item,
    available: Boolean(item.available),
  }));

  return { pods, employees, brands, processes, brandProcesses, allocations, holidays, leaves, availability };
}

export async function getRosterRun(month: string): Promise<RosterRun | undefined> {
  await ensureRosterSeed();
  return row<{
    id: string;
    month: string;
    status: RosterRun["status"];
    generatedAt: string;
    publishedAt: string | null;
  }>(`
    SELECT id, month, status, generated_at AS "generatedAt", published_at AS "publishedAt"
    FROM rosters WHERE month = ?
  `, [month]);
}

export async function saveGeneratedRoster(
  month: string,
  entries: RosterEntry[],
): Promise<RosterRun> {
  return withRosterTransaction(async () => {
    const rosterId = `roster-${month}`;
    const generatedAt = new Date().toISOString();

    await executeSql(`
      INSERT INTO rosters (id, month, status, generated_at, published_at)
      VALUES (?, ?, 'draft', ?, NULL)
      ON CONFLICT(month) DO UPDATE SET
        generated_at = excluded.generated_at,
        status = 'draft',
        published_at = NULL
    `, [rosterId, month, generatedAt]);
    await executeSql("DELETE FROM roster_entries WHERE roster_id = ?", [rosterId]);

    for (const entry of entries) {
      const entryId = randomUUID();
      await executeSql(
        `INSERT INTO roster_entries
          (id, roster_id, date, employee_id, brand_id, status, source, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entryId,
          rosterId,
          entry.date,
          entry.employeeId,
          entry.brandId,
          entry.status,
          entry.source,
          entry.note,
        ],
      );
      for (const brandProcessId of entry.processIds) {
        await executeSql(
          "INSERT INTO roster_entry_processes (entry_id, brand_process_id) VALUES (?, ?)",
          [entryId, brandProcessId],
        );
      }
    }

    return { id: rosterId, month, status: "draft", generatedAt, publishedAt: null };
  });
}

export async function loadRosterEntries(rosterId: string): Promise<RosterEntry[]> {
  const [entries, links] = await Promise.all([
    rows<{
      id: string;
      rosterId: string;
      date: string;
      employeeId: string;
      brandId: string | null;
      status: RosterEntry["status"];
      source: RosterEntry["source"];
      note: string | null;
    }>(`
      SELECT id, roster_id AS "rosterId", date, employee_id AS "employeeId",
             brand_id AS "brandId", status, source, note
      FROM roster_entries WHERE roster_id = ?
      ORDER BY date, employee_id
    `, [rosterId]),
    rows<{ entryId: string; brandProcessId: string }>(`
      SELECT entry_id AS "entryId", brand_process_id AS "brandProcessId"
      FROM roster_entry_processes
      WHERE entry_id IN (SELECT id FROM roster_entries WHERE roster_id = ?)
      ORDER BY brand_process_id
    `, [rosterId]),
  ]);
  const processMap = new Map<string, string[]>();
  for (const link of links) {
    processMap.set(link.entryId, [...(processMap.get(link.entryId) ?? []), link.brandProcessId]);
  }

  return entries.map((entry) => ({
    ...entry,
    processIds: processMap.get(entry.id) ?? [],
  }));
}

export async function publishRoster(month: string): Promise<RosterRun | undefined> {
  await ensureRosterSeed();
  const publishedAt = new Date().toISOString();
  await executeSql(
    "UPDATE rosters SET status = 'published', published_at = ? WHERE month = ?",
    [publishedAt, month],
  );
  return getRosterRun(month);
}

export async function setRosterEntryOff(
  month: string,
  employeeId: string,
  date: string,
  note: string,
): Promise<void> {
  await withRosterTransaction(async () => {
    const rosterId = `roster-${month}`;
    await executeSql(
      "DELETE FROM roster_entries WHERE roster_id = ? AND date = ? AND employee_id = ?",
      [rosterId, date, employeeId],
    );
    await executeSql(
      `INSERT INTO roster_entries
        (id, roster_id, date, employee_id, brand_id, status, source, note)
       VALUES (?, ?, ?, ?, NULL, 'off', 'manual', ?)`,
      [randomUUID(), rosterId, date, employeeId, note],
    );
    await executeSql(
      "UPDATE rosters SET status = 'draft', published_at = NULL WHERE id = ?",
      [rosterId],
    );
  });
}

export async function assignEmployeeToBrand(
  month: string,
  employeeId: string,
  date: string,
  brandId: string,
  brandProcessIds: string[],
  note: string,
): Promise<void> {
  await withRosterTransaction(async () => {
    const rosterId = `roster-${month}`;
    await executeSql(
      "DELETE FROM roster_entries WHERE roster_id = ? AND date = ? AND employee_id = ?",
      [rosterId, date, employeeId],
    );
    const entryId = randomUUID();
    await executeSql(
      `INSERT INTO roster_entries
        (id, roster_id, date, employee_id, brand_id, status, source, note)
       VALUES (?, ?, ?, ?, ?, 'working', 'manual', ?)`,
      [entryId, rosterId, date, employeeId, brandId, note],
    );
    for (const brandProcessId of brandProcessIds) {
      await executeSql(
        "INSERT INTO roster_entry_processes (entry_id, brand_process_id) VALUES (?, ?)",
        [entryId, brandProcessId],
      );
    }
    await executeSql(
      "UPDATE rosters SET status = 'draft', published_at = NULL WHERE id = ?",
      [rosterId],
    );
  });
}

export async function invalidatePublishedRostersExcept(month: string): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    `UPDATE rosters SET status = 'draft', published_at = NULL
     WHERE month <> ? AND status = 'published'`,
    [month],
  );
}

export async function insertHoliday(holiday: Holiday): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    "INSERT INTO holidays (id, date, name) VALUES (?, ?, ?)",
    [holiday.id, holiday.date, holiday.name],
  );
}

export async function deleteHoliday(holidayId: string): Promise<void> {
  await ensureRosterSeed();
  await executeSql("DELETE FROM holidays WHERE id = ?", [holidayId]);
}

export async function addAllocation(allocation: Allocation): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    `INSERT INTO allocations (id, employee_id, brand_process_id, is_primary, active)
     VALUES (?, ?, ?, ?, ?)`,
    [
      allocation.id,
      allocation.employeeId,
      allocation.brandProcessId,
      allocation.isPrimary ? 1 : 0,
      allocation.active ? 1 : 0,
    ],
  );
}

export async function removeAllocation(allocationId: string): Promise<void> {
  await ensureRosterSeed();
  await executeSql("DELETE FROM allocations WHERE id = ?", [allocationId]);
}

export async function updateEmployeeWeeklyOff(
  employeeId: string,
  weeklyOff: Weekday,
): Promise<void> {
  await ensureRosterSeed();
  await executeSql("UPDATE employees SET weekly_off = ? WHERE id = ?", [
    weeklyOff,
    employeeId,
  ]);
}

export async function addLeave(leave: LeaveRecord): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    `INSERT INTO leave_requests
      (id, employee_id, start_date, end_date, type, status, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      leave.id,
      leave.employeeId,
      leave.startDate,
      leave.endDate,
      leave.type,
      leave.status,
      leave.reason,
    ],
  );
}

export async function addAvailability(availability: Availability): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    `INSERT INTO availability (id, employee_id, date, available, reason)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(employee_id, date) DO UPDATE SET
       available = excluded.available,
       reason = excluded.reason`,
    [
      availability.id,
      availability.employeeId,
      availability.date,
      availability.available ? 1 : 0,
      availability.reason,
    ],
  );
}

export async function insertEmployee(employee: Employee): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    `INSERT INTO employees
      (id, name, email, role, pod_id, weekly_off, preferred_shift, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      employee.id,
      employee.name,
      employee.email,
      employee.role,
      employee.podId,
      employee.weeklyOff,
      employee.preferredShift,
      employee.active ? 1 : 0,
    ],
  );
}

export async function updateBrandProcessRule(
  brandProcessId: string,
  calendarRule: BrandProcess["calendarRule"],
  minStaff: number,
): Promise<void> {
  await ensureRosterSeed();
  await executeSql(
    "UPDATE brand_processes SET calendar_rule = ?, min_staff = ? WHERE id = ?",
    [calendarRule, minStaff, brandProcessId],
  );
}
