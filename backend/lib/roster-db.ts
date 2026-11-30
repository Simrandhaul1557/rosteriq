import "server-only";

import { randomUUID } from "node:crypto";

import { getDatabase, type SqlValue } from "@backend/lib/auth-db";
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

let schemaReady = false;
let seedChecked = false;
let transactionDepth = 0;

export function ensureRosterSchema(): void {
  if (schemaReady) {
    return;
  }

  getDatabase().exec(`
    CREATE TABLE IF NOT EXISTS pods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      lead_employee_id TEXT REFERENCES employees(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL,
      pod_id TEXT NOT NULL REFERENCES pods(id),
      weekly_off TEXT NOT NULL CHECK (weekly_off IN ('Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
      preferred_shift TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS processes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS brand_processes (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      process_id TEXT NOT NULL REFERENCES processes(id),
      calendar_rule TEXT NOT NULL CHECK (calendar_rule IN ('all_days', 'except_holidays', 'off_sundays_holidays')),
      min_staff INTEGER NOT NULL CHECK (min_staff >= 1),
      shift TEXT NOT NULL,
      UNIQUE (brand_id, process_id)
    );

    CREATE TABLE IF NOT EXISTS allocations (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      brand_process_id TEXT NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
      is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      UNIQUE (employee_id, brand_process_id)
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('planned_leave', 'comp_off')),
      status TEXT NOT NULL CHECK (status IN ('approved', 'pending')),
      reason TEXT NOT NULL,
      CHECK (start_date <= end_date)
    );

    CREATE TABLE IF NOT EXISTS availability (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      available INTEGER NOT NULL CHECK (available IN (0, 1)),
      reason TEXT NOT NULL,
      UNIQUE (employee_id, date)
    );

    CREATE TABLE IF NOT EXISTS rosters (
      id TEXT PRIMARY KEY,
      month TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
      generated_at TEXT NOT NULL,
      published_at TEXT
    );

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
    );

    CREATE TABLE IF NOT EXISTS roster_entry_processes (
      entry_id TEXT NOT NULL REFERENCES roster_entries(id) ON DELETE CASCADE,
      brand_process_id TEXT NOT NULL REFERENCES brand_processes(id),
      PRIMARY KEY (entry_id, brand_process_id)
    );

    CREATE INDEX IF NOT EXISTS allocations_employee_idx ON allocations(employee_id);
    CREATE INDEX IF NOT EXISTS allocations_brand_process_idx ON allocations(brand_process_id);
    CREATE INDEX IF NOT EXISTS leave_employee_date_idx ON leave_requests(employee_id, start_date, end_date);
    CREATE INDEX IF NOT EXISTS availability_employee_date_idx ON availability(employee_id, date);
    CREATE INDEX IF NOT EXISTS roster_entries_roster_date_idx ON roster_entries(roster_id, date);
  `);

  schemaReady = true;
}

function rows<T>(sql: string, parameters: SqlValue[] = []): T[] {
  return getDatabase()
    .prepare(sql)
    .all(...parameters)
    .map((item) => ({ ...(item as object) }) as T);
}

function row<T>(sql: string, parameters: SqlValue[] = []): T | undefined {
  const result = getDatabase().prepare(sql).get(...parameters);
  return result ? ({ ...(result as object) } as T) : undefined;
}

export function withRosterTransaction<T>(operation: () => T): T {
  ensureRosterSeed();

  if (transactionDepth > 0) {
    return operation();
  }

  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  transactionDepth = 1;

  try {
    const result = operation();
    database.exec("COMMIT");
    transactionDepth = 0;
    return result;
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } finally {
      transactionDepth = 0;
    }
    throw error;
  }
}

export function ensureRosterSeed(): void {
  ensureRosterSchema();

  if (seedChecked) {
    return;
  }

  const month = currentMonth();
  const database = getDatabase();
  const insertPod = database.prepare("INSERT INTO pods (id, name) VALUES (?, ?)");
  const insertEmployee = database.prepare(`
    INSERT INTO employees (id, name, email, role, pod_id, weekly_off, preferred_shift, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updatePodLead = database.prepare("UPDATE pods SET lead_employee_id = ? WHERE id = ?");
  const insertBrand = database.prepare("INSERT INTO brands (id, name, code) VALUES (?, ?, ?)");
  const insertProcess = database.prepare("INSERT INTO processes (id, name, code) VALUES (?, ?, ?)");
  const insertBrandProcess = database.prepare(`
    INSERT INTO brand_processes (id, brand_id, process_id, calendar_rule, min_staff, shift)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertAllocation = database.prepare(`
    INSERT INTO allocations (id, employee_id, brand_process_id, is_primary, active)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertHoliday = database.prepare("INSERT INTO holidays (id, date, name) VALUES (?, ?, ?)");
  const insertLeave = database.prepare(`
    INSERT INTO leave_requests (id, employee_id, start_date, end_date, type, status, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAvailability = database.prepare(`
    INSERT INTO availability (id, employee_id, date, available, reason)
    VALUES (?, ?, ?, ?, ?)
  `);

  database.exec("BEGIN IMMEDIATE");
  try {
    const existing = row<{ count: number }>("SELECT COUNT(*) AS count FROM employees");
    if ((existing?.count ?? 0) > 0) {
      database.exec("COMMIT");
      seedChecked = true;
      return;
    }

    for (const pod of seedPods) {
      insertPod.run(pod.id, pod.name);
    }
    for (const employee of seedEmployees) {
      insertEmployee.run(
        employee.id,
        employee.name,
        employee.email,
        employee.role,
        employee.podId,
        employee.weeklyOff,
        employee.preferredShift,
        employee.active ? 1 : 0,
      );
    }
    for (const pod of seedPods) {
      if (pod.leadEmployeeId) {
        updatePodLead.run(pod.leadEmployeeId, pod.id);
      }
    }
    for (const brand of seedBrands) {
      insertBrand.run(brand.id, brand.name, brand.code);
    }
    for (const process of seedProcesses) {
      insertProcess.run(process.id, process.name, process.code);
    }
    for (const brandProcess of seedBrandProcesses) {
      insertBrandProcess.run(
        brandProcess.id,
        brandProcess.brandId,
        brandProcess.processId,
        brandProcess.calendarRule,
        brandProcess.minStaff,
        brandProcess.shift,
      );
    }
    for (const allocation of seedAllocations) {
      insertAllocation.run(
        allocation.id,
        allocation.employeeId,
        allocation.brandProcessId,
        allocation.isPrimary ? 1 : 0,
        allocation.active ? 1 : 0,
      );
    }
    for (const holiday of seedHolidays(month)) {
      insertHoliday.run(holiday.id, holiday.date, holiday.name);
    }
    for (const leave of seedLeaves(month)) {
      insertLeave.run(
        leave.id,
        leave.employeeId,
        leave.startDate,
        leave.endDate,
        leave.type,
        leave.status,
        leave.reason,
      );
    }
    for (const availability of seedAvailability(month)) {
      insertAvailability.run(
        availability.id,
        availability.employeeId,
        availability.date,
        availability.available ? 1 : 0,
        availability.reason,
      );
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }

  seedChecked = true;
}

export function loadRosterData(): RosterDataSet {
  ensureRosterSeed();

  const pods = rows<{ id: string; name: string; leadEmployeeId: string | null }>(`
    SELECT id, name, lead_employee_id AS leadEmployeeId FROM pods ORDER BY name
  `);
  const employees = rows<{
    id: string;
    name: string;
    email: string;
    role: string;
    podId: string;
    weeklyOff: Weekday;
    preferredShift: string;
    active: number;
  }>(`
    SELECT id, name, email, role, pod_id AS podId, weekly_off AS weeklyOff,
           preferred_shift AS preferredShift, active
    FROM employees ORDER BY name
  `).map((employee) => ({ ...employee, active: Boolean(employee.active) }));
  const brands = rows<{ id: string; name: string; code: string }>(
    "SELECT id, name, code FROM brands ORDER BY name",
  );
  const processes = rows<{ id: string; name: string; code: string }>(
    "SELECT id, name, code FROM processes ORDER BY code",
  );
  const brandProcesses = rows<{
    id: string;
    brandId: string;
    processId: string;
    calendarRule: BrandProcess["calendarRule"];
    minStaff: number;
    shift: string;
  }>(`
    SELECT id, brand_id AS brandId, process_id AS processId,
           calendar_rule AS calendarRule, min_staff AS minStaff, shift
    FROM brand_processes ORDER BY brand_id, process_id
  `);
  const allocations = rows<{
    id: string;
    employeeId: string;
    brandProcessId: string;
    isPrimary: number;
    active: number;
  }>(`
    SELECT id, employee_id AS employeeId, brand_process_id AS brandProcessId,
           is_primary AS isPrimary, active
    FROM allocations ORDER BY employee_id, brand_process_id
  `).map((allocation) => ({
    ...allocation,
    isPrimary: Boolean(allocation.isPrimary),
    active: Boolean(allocation.active),
  }));
  const holidays = rows<{ id: string; date: string; name: string }>(
    "SELECT id, date, name FROM holidays ORDER BY date",
  );
  const leaves = rows<{
    id: string;
    employeeId: string;
    startDate: string;
    endDate: string;
    type: LeaveRecord["type"];
    status: LeaveRecord["status"];
    reason: string;
  }>(`
    SELECT id, employee_id AS employeeId, start_date AS startDate, end_date AS endDate,
           type, status, reason
    FROM leave_requests ORDER BY start_date, employee_id
  `);
  const availability = rows<{
    id: string;
    employeeId: string;
    date: string;
    available: number;
    reason: string;
  }>(`
    SELECT id, employee_id AS employeeId, date, available, reason
    FROM availability ORDER BY date, employee_id
  `).map((item) => ({ ...item, available: Boolean(item.available) }));

  return { pods, employees, brands, processes, brandProcesses, allocations, holidays, leaves, availability };
}

export function getRosterRun(month: string): RosterRun | undefined {
  ensureRosterSeed();
  return row<{
    id: string;
    month: string;
    status: RosterRun["status"];
    generatedAt: string;
    publishedAt: string | null;
  }>(`
    SELECT id, month, status, generated_at AS generatedAt, published_at AS publishedAt
    FROM rosters WHERE month = ?
  `, [month]);
}

export function saveGeneratedRoster(month: string, entries: RosterEntry[]): RosterRun {
  return withRosterTransaction(() => {
    const database = getDatabase();
    const rosterId = `roster-${month}`;
    const generatedAt = new Date().toISOString();

    database.prepare(`
      INSERT INTO rosters (id, month, status, generated_at, published_at)
      VALUES (?, ?, 'draft', ?, NULL)
      ON CONFLICT(month) DO UPDATE SET
        generated_at = excluded.generated_at,
        status = 'draft',
        published_at = NULL
    `).run(rosterId, month, generatedAt);
    database.prepare("DELETE FROM roster_entries WHERE roster_id = ?").run(rosterId);

    const insertEntry = database.prepare(`
      INSERT INTO roster_entries
        (id, roster_id, date, employee_id, brand_id, status, source, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertProcess = database.prepare(`
      INSERT INTO roster_entry_processes (entry_id, brand_process_id) VALUES (?, ?)
    `);

    for (const entry of entries) {
      const entryId = randomUUID();
      insertEntry.run(
        entryId,
        rosterId,
        entry.date,
        entry.employeeId,
        entry.brandId,
        entry.status,
        entry.source,
        entry.note,
      );
      for (const brandProcessId of entry.processIds) {
        insertProcess.run(entryId, brandProcessId);
      }
    }

    return {
      id: rosterId,
      month,
      status: "draft",
      generatedAt,
      publishedAt: null,
    };
  });
}

export function loadRosterEntries(rosterId: string): RosterEntry[] {
  const entries = rows<{
    id: string;
    rosterId: string;
    date: string;
    employeeId: string;
    brandId: string | null;
    status: RosterEntry["status"];
    source: RosterEntry["source"];
    note: string | null;
  }>(`
    SELECT id, roster_id AS rosterId, date, employee_id AS employeeId,
           brand_id AS brandId, status, source, note
    FROM roster_entries WHERE roster_id = ?
    ORDER BY date, employee_id
  `, [rosterId]);
  const links = rows<{ entryId: string; brandProcessId: string }>(`
    SELECT entry_id AS entryId, brand_process_id AS brandProcessId
    FROM roster_entry_processes
    WHERE entry_id IN (SELECT id FROM roster_entries WHERE roster_id = ?)
    ORDER BY brand_process_id
  `, [rosterId]);
  const processMap = new Map<string, string[]>();
  for (const link of links) {
    processMap.set(link.entryId, [...(processMap.get(link.entryId) ?? []), link.brandProcessId]);
  }

  return entries.map((entry) => ({ ...entry, processIds: processMap.get(entry.id) ?? [] }));
}

export function publishRoster(month: string): RosterRun | undefined {
  ensureRosterSeed();
  const publishedAt = new Date().toISOString();
  getDatabase().prepare(`
    UPDATE rosters SET status = 'published', published_at = ? WHERE month = ?
  `).run(publishedAt, month);
  return getRosterRun(month);
}

export function setRosterEntryOff(
  month: string,
  employeeId: string,
  date: string,
  note: string,
): void {
  withRosterTransaction(() => {
    const rosterId = `roster-${month}`;
    const database = getDatabase();
    database.prepare(`
      DELETE FROM roster_entries WHERE roster_id = ? AND date = ? AND employee_id = ?
    `).run(rosterId, date, employeeId);
    database.prepare(`
      INSERT INTO roster_entries
        (id, roster_id, date, employee_id, brand_id, status, source, note)
      VALUES (?, ?, ?, ?, NULL, 'off', 'manual', ?)
    `).run(randomUUID(), rosterId, date, employeeId, note);
    database.prepare(`
      UPDATE rosters SET status = 'draft', published_at = NULL WHERE id = ?
    `).run(rosterId);
  });
}

export function assignEmployeeToBrand(
  month: string,
  employeeId: string,
  date: string,
  brandId: string,
  brandProcessIds: string[],
  note: string,
): void {
  withRosterTransaction(() => {
    const rosterId = `roster-${month}`;
    const database = getDatabase();
    database.prepare(`
      DELETE FROM roster_entries WHERE roster_id = ? AND date = ? AND employee_id = ?
    `).run(rosterId, date, employeeId);
    const entryId = randomUUID();
    database.prepare(`
      INSERT INTO roster_entries
        (id, roster_id, date, employee_id, brand_id, status, source, note)
      VALUES (?, ?, ?, ?, ?, 'working', 'manual', ?)
    `).run(entryId, rosterId, date, employeeId, brandId, note);
    const insertProcess = database.prepare(`
      INSERT INTO roster_entry_processes (entry_id, brand_process_id) VALUES (?, ?)
    `);
    for (const brandProcessId of brandProcessIds) {
      insertProcess.run(entryId, brandProcessId);
    }
    database.prepare(`
      UPDATE rosters SET status = 'draft', published_at = NULL WHERE id = ?
    `).run(rosterId);
  });
}

export function invalidatePublishedRostersExcept(month: string): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    UPDATE rosters SET status = 'draft', published_at = NULL
    WHERE month <> ? AND status = 'published'
  `).run(month);
}

export function insertHoliday(holiday: Holiday): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    INSERT INTO holidays (id, date, name) VALUES (?, ?, ?)
  `).run(holiday.id, holiday.date, holiday.name);
}

export function deleteHoliday(holidayId: string): void {
  ensureRosterSeed();
  getDatabase().prepare("DELETE FROM holidays WHERE id = ?").run(holidayId);
}

export function addAllocation(allocation: Allocation): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    INSERT INTO allocations (id, employee_id, brand_process_id, is_primary, active)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    allocation.id,
    allocation.employeeId,
    allocation.brandProcessId,
    allocation.isPrimary ? 1 : 0,
    allocation.active ? 1 : 0,
  );
}

export function removeAllocation(allocationId: string): void {
  ensureRosterSeed();
  getDatabase().prepare("DELETE FROM allocations WHERE id = ?").run(allocationId);
}

export function updateEmployeeWeeklyOff(employeeId: string, weeklyOff: Weekday): void {
  ensureRosterSeed();
  getDatabase().prepare("UPDATE employees SET weekly_off = ? WHERE id = ?").run(weeklyOff, employeeId);
}

export function addLeave(leave: LeaveRecord): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    INSERT INTO leave_requests (id, employee_id, start_date, end_date, type, status, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    leave.id,
    leave.employeeId,
    leave.startDate,
    leave.endDate,
    leave.type,
    leave.status,
    leave.reason,
  );
}

export function addAvailability(availability: Availability): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    INSERT INTO availability (id, employee_id, date, available, reason)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, date) DO UPDATE SET
      available = excluded.available,
      reason = excluded.reason
  `).run(
    availability.id,
    availability.employeeId,
    availability.date,
    availability.available ? 1 : 0,
    availability.reason,
  );
}

export function insertEmployee(employee: Employee): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    INSERT INTO employees (id, name, email, role, pod_id, weekly_off, preferred_shift, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    employee.id,
    employee.name,
    employee.email,
    employee.role,
    employee.podId,
    employee.weeklyOff,
    employee.preferredShift,
    employee.active ? 1 : 0,
  );
}

export function updateBrandProcessRule(
  brandProcessId: string,
  calendarRule: BrandProcess["calendarRule"],
  minStaff: number,
): void {
  ensureRosterSeed();
  getDatabase().prepare(`
    UPDATE brand_processes SET calendar_rule = ?, min_staff = ? WHERE id = ?
  `).run(calendarRule, minStaff, brandProcessId);
}
