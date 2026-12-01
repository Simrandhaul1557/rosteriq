import "server-only";

import { randomUUID } from "node:crypto";

import {
  addAllocation,
  addAvailability,
  addLeave,
  assignEmployeeToBrand,
  deleteHoliday,
  getRosterRun,
  insertEmployee,
  insertHoliday,
  invalidatePublishedRostersExcept,
  loadRosterData,
  loadRosterEntries,
  publishRoster,
  removeAllocation,
  saveGeneratedRoster,
  setRosterEntryOff,
  updateBrandProcessRule,
  updateEmployeeWeeklyOff,
  withRosterTransaction,
} from "@backend/lib/roster-db";
import { isValidDate, isValidMonth } from "@backend/lib/roster-dates";
import {
  generateRoster,
  getBackupCandidates,
  getEmployeeBrandProcessIds,
  getEmployeeUnavailability,
  getRosterSummary,
  mergeManualOverrides,
  validateRoster,
} from "@backend/lib/roster-engine";
import type {
  Allocation,
  Availability,
  BrandProcess,
  Employee,
  LeaveRecord,
  RosterDataSet,
  RosterEntry,
  RosterRun,
  Weekday,
} from "@backend/lib/roster-types";

export type RosterWorkspaceData = {
  month: string;
  data: RosterDataSet;
  run: RosterRun;
  entries: RosterEntry[];
  conflicts: ReturnType<typeof validateRoster>;
  summary: ReturnType<typeof getRosterSummary>;
};

export class RosterOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RosterOperationError";
  }
}

function fail(message: string): never {
  throw new RosterOperationError(message);
}

function isUniqueViolation(error: unknown, table: string, column: string): boolean {
  const databaseError = error as {
    code?: unknown;
    constraint?: unknown;
    errcode?: unknown;
    message?: unknown;
  } | null;
  return (
    (databaseError?.errcode === 2067 &&
      typeof databaseError.message === "string" &&
      databaseError.message.includes(`${table}.${column}`)) ||
    (databaseError?.code === "23505" &&
      typeof databaseError.constraint === "string" &&
      databaseError.constraint.includes(`${table}_${column}`))
  );
}

function assertMonth(month: string): void {
  if (!isValidMonth(month)) {
    fail("Choose a valid month in YYYY-MM format.");
  }
}

async function buildWorkspace(
  month: string,
  data: RosterDataSet,
  run: RosterRun,
  entries?: RosterEntry[],
): Promise<RosterWorkspaceData> {
  const rosterEntries = entries ?? (await loadRosterEntries(run.id));
  return {
    month,
    data,
    run,
    entries: rosterEntries,
    conflicts: validateRoster(data, month, rosterEntries),
    summary: getRosterSummary(data, month, rosterEntries),
  };
}

async function loadWorkspace(month: string): Promise<RosterWorkspaceData> {
  assertMonth(month);
  const data = await loadRosterData();
  const existing = await getRosterRun(month);

  if (existing) {
    return buildWorkspace(month, data, existing);
  }

  return withRosterTransaction(async () => {
    const transactionData = await loadRosterData();
    let run = await getRosterRun(month);
    if (!run) {
      const generated = generateRoster(transactionData, month);
      run = await saveGeneratedRoster(month, generated.entries);
    }
    return buildWorkspace(month, transactionData, run);
  });
}

async function regenerateWithinTransaction(
  month: string,
  invalidateOtherPublishedRosters = false,
): Promise<RosterWorkspaceData> {
  const data = await loadRosterData();
  const existing = await getRosterRun(month);
  const currentEntries = existing ? await loadRosterEntries(existing.id) : [];
  const generated = generateRoster(data, month);
  const entries = mergeManualOverrides(data, month, generated.entries, currentEntries);

  if (invalidateOtherPublishedRosters) {
    await invalidatePublishedRostersExcept(month);
  }

  const run = await saveGeneratedRoster(month, entries);
  return buildWorkspace(month, data, run, entries);
}

export async function getRosterWorkspaceData(month: string): Promise<RosterWorkspaceData> {
  return loadWorkspace(month);
}

export async function generateRosterForMonth(month: string): Promise<RosterWorkspaceData> {
  assertMonth(month);
  return withRosterTransaction(() => regenerateWithinTransaction(month));
}

export async function publishRosterForMonth(month: string): Promise<RosterWorkspaceData> {
  assertMonth(month);
  return withRosterTransaction(async () => {
    const existing = await getRosterRun(month);
    if (!existing) {
      fail("Generate the roster before publishing it.");
    }

    const data = await loadRosterData();
    const entries = await loadRosterEntries(existing.id);
    const errors = validateRoster(data, month, entries).filter(
      (conflict) => conflict.severity === "error",
    );
    if (errors.length > 0) {
      fail("Resolve all blocking coverage conflicts before publishing.");
    }

    const run = await publishRoster(month);
    if (!run) {
      fail("Generate the roster before publishing it.");
    }
    return buildWorkspace(month, data, run, entries);
  });
}

export function createLeaveAndRegenerate(input: {
  employeeId: string;
  startDate: string;
  endDate: string;
  type: LeaveRecord["type"];
  status: LeaveRecord["status"];
  reason: string;
  month: string;
}): Promise<RosterWorkspaceData> {
  const { month, ...leaveInput } = input;
  assertMonth(month);
  if (!isValidDate(leaveInput.startDate) || !isValidDate(leaveInput.endDate)) {
    fail("Choose valid leave dates.");
  }
  if (leaveInput.startDate > leaveInput.endDate) {
    fail("Leave end date must be on or after the start date.");
  }
  if (!leaveInput.startDate.startsWith(month) || !leaveInput.endDate.startsWith(month)) {
    fail("Leave dates must stay within the selected roster month.");
  }

  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.employees.some((employee) => employee.id === leaveInput.employeeId)) {
      fail("Employee not found.");
    }

    await addLeave({ id: randomUUID(), ...leaveInput });
    return regenerateWithinTransaction(month);
  });
}

export function updateWeeklyOffAndRegenerate(
  employeeId: string,
  weeklyOff: Weekday,
  month: string,
): Promise<RosterWorkspaceData> {
  assertMonth(month);
  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.employees.some((employee) => employee.id === employeeId)) {
      fail("Employee not found.");
    }

    await updateEmployeeWeeklyOff(employeeId, weeklyOff);
    return regenerateWithinTransaction(month, true);
  });
}

export function updateRuleAndRegenerate(
  brandProcessId: string,
  calendarRule: BrandProcess["calendarRule"],
  minStaff: number,
  month: string,
): Promise<RosterWorkspaceData> {
  assertMonth(month);
  if (!Number.isInteger(minStaff) || minStaff < 1 || minStaff > 10) {
    fail("Minimum staffing must be between 1 and 10.");
  }

  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.brandProcesses.some((brandProcess) => brandProcess.id === brandProcessId)) {
      fail("Brand process not found.");
    }

    await updateBrandProcessRule(brandProcessId, calendarRule, minStaff);
    return regenerateWithinTransaction(month, true);
  });
}

export async function createAllocation(
  input: Allocation & { month: string },
): Promise<RosterWorkspaceData> {
  const { month, ...allocation } = input;
  assertMonth(month);

  try {
    return await withRosterTransaction(async () => {
      const data = await loadRosterData();
      const employee = data.employees.find((item) => item.id === input.employeeId);
      const brandProcess = data.brandProcesses.find((item) => item.id === input.brandProcessId);
      if (!employee || !brandProcess) {
        fail("Choose a valid employee and brand process.");
      }
      if (
        data.allocations.some(
          (existing) =>
            existing.employeeId === allocation.employeeId &&
            existing.brandProcessId === allocation.brandProcessId,
        )
      ) {
        fail("That employee is already assigned to this brand process.");
      }

      await addAllocation(allocation);
      return regenerateWithinTransaction(month, true);
    });
  } catch (error) {
    if (isUniqueViolation(error, "allocations", "employee_id")) {
      fail("That employee is already assigned to this brand process.");
    }
    throw error;
  }
}

export async function deleteAllocation(
  allocationId: string,
  month: string,
): Promise<RosterWorkspaceData> {
  assertMonth(month);
  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.allocations.some((allocation) => allocation.id === allocationId)) {
      fail("Allocation not found.");
    }

    await removeAllocation(allocationId);
    return regenerateWithinTransaction(month, true);
  });
}

export async function createEmployee(input: Employee): Promise<void> {
  try {
    await withRosterTransaction(async () => {
      const data = await loadRosterData();
      if (!data.pods.some((pod) => pod.id === input.podId)) {
        fail("Choose a valid pod.");
      }
      if (data.employees.some((employee) => employee.email === input.email)) {
        fail("An employee with this email already exists.");
      }
      await insertEmployee(input);
    });
  } catch (error) {
    if (isUniqueViolation(error, "employees", "email")) {
      fail("An employee with this email already exists.");
    }
    throw error;
  }
}

export async function setAvailabilityAndRegenerate(
  input: Availability & { month: string },
): Promise<RosterWorkspaceData> {
  const { month, ...availability } = input;
  assertMonth(month);
  if (!isValidDate(availability.date) || !availability.date.startsWith(month)) {
    fail("Choose a valid availability date inside the roster month.");
  }

  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.employees.some((employee) => employee.id === availability.employeeId)) {
      fail("Employee not found.");
    }
    await addAvailability(availability);
    return regenerateWithinTransaction(month);
  });
}

export async function createHolidayAndRegenerate(input: {
  month: string;
  date: string;
  name: string;
}): Promise<RosterWorkspaceData> {
  const { month, date, name } = input;
  assertMonth(month);
  if (!isValidDate(date) || !date.startsWith(month)) {
    fail("Choose a valid holiday date inside the roster month.");
  }
  const holidayName = name.trim();
  if (holidayName.length < 2 || holidayName.length > 100) {
    fail("Holiday name must be between 2 and 100 characters.");
  }

  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (data.holidays.some((holiday) => holiday.date === date)) {
      fail("A holiday is already configured for that date.");
    }
    await insertHoliday({ id: randomUUID(), date, name: holidayName });
    return regenerateWithinTransaction(month);
  });
}

export async function deleteHolidayAndRegenerate(
  holidayId: string,
  month: string,
): Promise<RosterWorkspaceData> {
  assertMonth(month);
  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    const holiday = data.holidays.find((item) => item.id === holidayId);
    if (!holiday || !holiday.date.startsWith(month)) {
      fail("Holiday not found in the selected month.");
    }
    await deleteHoliday(holidayId);
    return regenerateWithinTransaction(month);
  });
}

export async function markEmployeeOff(
  month: string,
  employeeId: string,
  date: string,
  note: string,
): Promise<RosterWorkspaceData> {
  assertMonth(month);
  if (!isValidDate(date) || !date.startsWith(month)) {
    fail("The selected date must be inside the roster month.");
  }

  return withRosterTransaction(async () => {
    const data = await loadRosterData();
    if (!data.employees.some((employee) => employee.id === employeeId)) {
      fail("Employee not found.");
    }
    if (!await getRosterRun(month)) {
      fail("Generate the roster before editing it.");
    }

    await setRosterEntryOff(month, employeeId, date, note || "Manual day off");
    const run = await getRosterRun(month);
    if (!run) {
      fail("Generate the roster before editing it.");
    }
    return buildWorkspace(month, data, run);
  });
}

export async function assignBackup(input: {
  month: string;
  date: string;
  brandId: string;
  employeeId: string;
  brandProcessId?: string;
  note?: string;
}): Promise<RosterWorkspaceData> {
  const { month, date, brandId, employeeId, brandProcessId, note } = input;
  assertMonth(month);
  if (!isValidDate(date) || !date.startsWith(month)) {
    fail("The selected date must be inside the roster month.");
  }

  return withRosterTransaction(async () => {
    const run = await getRosterRun(month);
    if (!run) {
      fail("Generate the roster before editing it.");
    }

    const data = await loadRosterData();
    if (!data.brands.some((brand) => brand.id === brandId)) {
      fail("Brand not found.");
    }
    if (!data.employees.some((employee) => employee.id === employeeId)) {
      fail("Employee not found.");
    }
    const unavailable = getEmployeeUnavailability(data, employeeId, date);
    if (unavailable) {
      fail(unavailable.reason);
    }
    const processIds = getEmployeeBrandProcessIds(data, employeeId, brandId, date);
    if (processIds.length === 0) {
      fail("This employee has no active assignment to the selected brand.");
    }
    if (brandProcessId && !processIds.includes(brandProcessId)) {
      fail("This employee is not assigned to the selected process.");
    }

    const entries = await loadRosterEntries(run.id);
    const existing = entries.find(
      (entry) => entry.date === date && entry.employeeId === employeeId && entry.status === "working",
    );
    if (existing && existing.brandId !== brandId) {
      fail("This employee is already working for another brand that day.");
    }

    await assignEmployeeToBrand(
      month,
      employeeId,
      date,
      brandId,
      processIds,
      note || "Manual backup assignment",
    );
    const updatedRun = await getRosterRun(month);
    if (!updatedRun) {
      fail("Generate the roster before editing it.");
    }
    return buildWorkspace(month, data, updatedRun);
  });
}

export async function getBackupOptions(input: {
  month: string;
  date: string;
  brandId: string;
  brandProcessId?: string;
}): Promise<ReturnType<typeof getBackupCandidates>> {
  const { month, date, brandId, brandProcessId } = input;
  assertMonth(month);
  if (!isValidDate(date) || !date.startsWith(month)) {
    fail("Choose a valid date inside the roster month.");
  }
  const run = await getRosterRun(month);
  if (!run) {
    return [];
  }
  return getBackupCandidates(
    await loadRosterData(),
    await loadRosterEntries(run.id),
    date,
    brandId,
    brandProcessId,
  );
}
