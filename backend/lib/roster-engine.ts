import { datesBetween, getMonthDays, getWeekday } from "@backend/lib/roster-dates";
import type {
  BrandProcess,
  Employee,
  GeneratedRoster,
  RosterConflict,
  RosterDataSet,
  RosterEntry,
} from "@backend/lib/roster-types";

type Unavailability = {
  type: "leave_conflict" | "unavailable_conflict";
  reason: string;
};

type BrandDayTask = {
  date: string;
  brandId: string;
  required: BrandProcess[];
  candidateIds: string[];
};

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function isProcessOperating(
  brandProcess: BrandProcess,
  date: string,
  holidayDates: Set<string>,
): boolean {
  if (brandProcess.calendarRule === "all_days") {
    return true;
  }

  if (holidayDates.has(date)) {
    return false;
  }

  if (brandProcess.calendarRule === "off_sundays_holidays") {
    return getWeekday(date) !== "Sun";
  }

  return true;
}

export function getOperatingBrandProcesses(
  data: RosterDataSet,
  brandId: string,
  date: string,
): BrandProcess[] {
  const holidayDates = new Set(data.holidays.map((holiday) => holiday.date));
  return data.brandProcesses.filter(
    (brandProcess) =>
      brandProcess.brandId === brandId &&
      isProcessOperating(brandProcess, date, holidayDates),
  );
}

export function getEmployeeUnavailability(
  data: RosterDataSet,
  employeeId: string,
  date: string,
): Unavailability | null {
  const employee = data.employees.find((item) => item.id === employeeId);
  if (!employee?.active) {
    return { type: "unavailable_conflict", reason: "Employee is inactive." };
  }

  const approvedLeave = data.leaves.find(
    (leave) =>
      leave.employeeId === employeeId &&
      leave.status === "approved" &&
      leave.startDate <= date &&
      leave.endDate >= date,
  );

  if (approvedLeave) {
    return {
      type: "leave_conflict",
      reason:
        approvedLeave.type === "comp_off"
          ? `Approved comp-off: ${approvedLeave.reason}`
          : `Approved leave: ${approvedLeave.reason}`,
    };
  }

  const availability = data.availability.find(
    (item) => item.employeeId === employeeId && item.date === date,
  );
  if (availability && !availability.available) {
    return { type: "unavailable_conflict", reason: availability.reason };
  }

  return null;
}

export function getEmployeeBrandProcessIds(
  data: RosterDataSet,
  employeeId: string,
  brandId: string,
  date?: string,
): string[] {
  const brandProcessIds = new Set(
    data.brandProcesses
      .filter((brandProcess) => brandProcess.brandId === brandId)
      .map((brandProcess) => brandProcess.id),
  );
  const operatingIds = date
    ? new Set(getOperatingBrandProcesses(data, brandId, date).map((item) => item.id))
    : null;

  return unique(
    data.allocations
      .filter(
        (allocation) =>
          allocation.active &&
          allocation.employeeId === employeeId &&
          brandProcessIds.has(allocation.brandProcessId) &&
          (!operatingIds || operatingIds.has(allocation.brandProcessId)),
      )
      .map((allocation) => allocation.brandProcessId),
  ).sort((left, right) => left.localeCompare(right));
}

export function getEntryCoveredProcessIds(
  data: RosterDataSet,
  entry: RosterEntry,
): string[] {
  if (entry.status !== "working" || !entry.brandId) {
    return [];
  }

  const eligibleIds = new Set(
    getEmployeeBrandProcessIds(data, entry.employeeId, entry.brandId, entry.date),
  );
  return unique(entry.processIds.filter((brandProcessId) => eligibleIds.has(brandProcessId)));
}

function candidateIdsForBrandDay(
  data: RosterDataSet,
  brandId: string,
  date: string,
  required: BrandProcess[],
): string[] {
  const requiredIds = new Set(required.map((item) => item.id));
  return unique(
    data.allocations
      .filter(
        (allocation) =>
          allocation.active &&
          requiredIds.has(allocation.brandProcessId) &&
          !getEmployeeUnavailability(data, allocation.employeeId, date),
      )
      .map((allocation) => allocation.employeeId),
  ).filter((employeeId) => {
    const brandProcessIds = getEmployeeBrandProcessIds(data, employeeId, brandId, date);
    return brandProcessIds.some((id) => requiredIds.has(id));
  });
}

function buildBrandDayTasks(data: RosterDataSet, month: string): BrandDayTask[] {
  const tasks: BrandDayTask[] = [];
  for (const date of getMonthDays(month)) {
    for (const brand of data.brands) {
      const required = getOperatingBrandProcesses(data, brand.id, date);
      if (required.length === 0) {
        continue;
      }
      tasks.push({
        date,
        brandId: brand.id,
        required,
        candidateIds: candidateIdsForBrandDay(data, brand.id, date, required),
      });
    }
  }

  const processCandidateCount = (task: BrandDayTask, brandProcessId: string) =>
    task.candidateIds.filter((employeeId) =>
      getEmployeeBrandProcessIds(data, employeeId, task.brandId, task.date).includes(
        brandProcessId,
      ),
    ).length;

  return tasks.sort((left, right) => {
    const leftScarcity = Math.min(
      ...left.required.map((item) => processCandidateCount(left, item.id)),
    );
    const rightScarcity = Math.min(
      ...right.required.map((item) => processCandidateCount(right, item.id)),
    );
    return (
      leftScarcity - rightScarcity ||
      right.required.reduce((total, item) => total + item.minStaff, 0) -
        left.required.reduce((total, item) => total + item.minStaff, 0) ||
      left.date.localeCompare(right.date) ||
      left.brandId.localeCompare(right.brandId)
    );
  });
}

export function generateRoster(data: RosterDataSet, month: string): GeneratedRoster {
  const tasks = buildBrandDayTasks(data, month);
  const employeeMap = new Map(data.employees.map((employee) => [employee.id, employee]));
  const workload = new Map<string, number>();
  const assignedBrandByEmployeeDate = new Map<string, string>();
  const entries: RosterEntry[] = [];

  for (const task of tasks) {
    const selected = new Set<string>();
    const coverageCounts = new Map<string, number>();
    const requiredByScarcity = [...task.required].sort((left, right) => {
      const leftCandidates = task.candidateIds.filter((employeeId) =>
        getEmployeeBrandProcessIds(data, employeeId, task.brandId, task.date).includes(
          left.id,
        ),
      ).length;
      const rightCandidates = task.candidateIds.filter((employeeId) =>
        getEmployeeBrandProcessIds(data, employeeId, task.brandId, task.date).includes(
          right.id,
        ),
      ).length;
      return (
        leftCandidates - rightCandidates ||
        right.minStaff - left.minStaff ||
        left.id.localeCompare(right.id)
      );
    });

    for (const brandProcess of requiredByScarcity) {
      while ((coverageCounts.get(brandProcess.id) ?? 0) < brandProcess.minStaff) {
        const candidates = task.candidateIds.filter((employeeId) => {
          if (selected.has(employeeId)) {
            return false;
          }
          if (assignedBrandByEmployeeDate.get(`${task.date}:${employeeId}`)) {
            return false;
          }
          return getEmployeeBrandProcessIds(
            data,
            employeeId,
            task.brandId,
            task.date,
          ).includes(brandProcess.id);
        });

        candidates.sort((leftId, rightId) => {
          const left = employeeMap.get(leftId);
          const right = employeeMap.get(rightId);
          if (!left || !right) {
            return leftId.localeCompare(rightId);
          }
          const leftPrimary = data.allocations.some(
            (allocation) =>
              allocation.active &&
              allocation.isPrimary &&
              allocation.employeeId === leftId &&
              allocation.brandProcessId === brandProcess.id,
          );
          const rightPrimary = data.allocations.some(
            (allocation) =>
              allocation.active &&
              allocation.isPrimary &&
              allocation.employeeId === rightId &&
              allocation.brandProcessId === brandProcess.id,
          );
          const weekday = getWeekday(task.date);
          return (
            Number(rightPrimary) - Number(leftPrimary) ||
            Number(left.weeklyOff === weekday) - Number(right.weeklyOff === weekday) ||
            (workload.get(leftId) ?? 0) - (workload.get(rightId) ?? 0) ||
            leftId.localeCompare(rightId)
          );
        });

        const employeeId = candidates[0];
        if (!employeeId) {
          break;
        }

        selected.add(employeeId);
        assignedBrandByEmployeeDate.set(`${task.date}:${employeeId}`, task.brandId);
        workload.set(employeeId, (workload.get(employeeId) ?? 0) + 1);
        const capableProcessIds = getEmployeeBrandProcessIds(
          data,
          employeeId,
          task.brandId,
          task.date,
        );
        for (const processId of capableProcessIds) {
          coverageCounts.set(processId, (coverageCounts.get(processId) ?? 0) + 1);
        }
      }
    }

    for (const employeeId of selected) {
      entries.push({
        id: `generated-${task.date}-${employeeId}`,
        rosterId: `roster-${month}`,
        date: task.date,
        employeeId,
        brandId: task.brandId,
        processIds: getEmployeeBrandProcessIds(data, employeeId, task.brandId, task.date),
        status: "working",
        source: "generated",
        note: null,
      });
    }
  }

  entries.sort(
    (left, right) =>
      left.date.localeCompare(right.date) || left.employeeId.localeCompare(right.employeeId),
  );

  return { entries, conflicts: validateRoster(data, month, entries) };
}

export function mergeManualOverrides(
  data: RosterDataSet,
  month: string,
  generatedEntries: RosterEntry[],
  currentEntries: RosterEntry[],
): RosterEntry[] {
  const manualEntries = currentEntries.filter(
    (entry) => entry.source === "manual" && entry.date.startsWith(`${month}-`),
  );
  const manualKeys = new Set(
    manualEntries.map((entry) => `${entry.date}:${entry.employeeId}`),
  );
  const merged = generatedEntries.filter(
    (entry) => !manualKeys.has(`${entry.date}:${entry.employeeId}`),
  );

  for (const entry of manualEntries) {
    if (entry.status === "off") {
      merged.push({ ...entry, brandId: null, processIds: [] });
      continue;
    }

    merged.push({
      ...entry,
      processIds: entry.brandId
        ? getEmployeeBrandProcessIds(data, entry.employeeId, entry.brandId, entry.date)
        : [],
    });
  }

  return merged.sort(
    (left, right) =>
      left.date.localeCompare(right.date) || left.employeeId.localeCompare(right.employeeId),
  );
}

function workingEntriesForBrandDate(
  entries: RosterEntry[],
  brandId: string,
  date: string,
): RosterEntry[] {
  return entries.filter(
    (entry) =>
      entry.status === "working" && entry.brandId === brandId && entry.date === date,
  );
}

export function getBackupCandidates(
  data: RosterDataSet,
  entries: RosterEntry[],
  date: string,
  brandId: string,
  brandProcessId?: string,
): Employee[] {
  const allocatedEmployeeIds = new Set(
    data.allocations
      .filter(
        (allocation) =>
          allocation.active &&
          (!brandProcessId || allocation.brandProcessId === brandProcessId) &&
          data.brandProcesses.some(
            (brandProcess) =>
              brandProcess.id === allocation.brandProcessId &&
              brandProcess.brandId === brandId,
          ),
      )
      .map((allocation) => allocation.employeeId),
  );
  const workingEmployeeIds = new Set(
    entries
      .filter((entry) => entry.date === date && entry.status === "working")
      .map((entry) => entry.employeeId),
  );
  const weekday = getWeekday(date);

  return data.employees
    .filter(
      (employee) =>
        allocatedEmployeeIds.has(employee.id) &&
        !workingEmployeeIds.has(employee.id) &&
        !getEmployeeUnavailability(data, employee.id, date),
    )
    .sort(
      (left, right) =>
        Number(left.weeklyOff === weekday) - Number(right.weeklyOff === weekday) ||
        left.name.localeCompare(right.name) ||
        left.id.localeCompare(right.id),
    );
}

export function validateRoster(
  data: RosterDataSet,
  month: string,
  entries: RosterEntry[],
): RosterConflict[] {
  const conflicts: RosterConflict[] = [];
  const employeeMap = new Map(data.employees.map((employee) => [employee.id, employee]));
  const processMap = new Map(data.processes.map((process) => [process.id, process]));
  const holidayDates = new Set(data.holidays.map((holiday) => holiday.date));
  const addConflict = (conflict: RosterConflict) => conflicts.push(conflict);

  for (const date of getMonthDays(month)) {
    const dayEntries = entries.filter((entry) => entry.date === date);
    const byEmployee = new Map<string, RosterEntry[]>();
    for (const entry of dayEntries.filter((item) => item.status === "working")) {
      byEmployee.set(entry.employeeId, [...(byEmployee.get(entry.employeeId) ?? []), entry]);
    }

    for (const [employeeId, employeeEntries] of byEmployee) {
      if (employeeEntries.length > 1) {
        addConflict({
          id: `double-${date}-${employeeId}`,
          type: "double_booking",
          severity: "error",
          date,
          employeeId,
          brandId: null,
          brandProcessId: null,
          message: `${employeeMap.get(employeeId)?.name ?? employeeId} is assigned to multiple brands on the same day.`,
          required: 1,
          actual: employeeEntries.length,
          suggestions: ["Keep one brand assignment and move the other responsibility to an available employee."],
        });
      }
    }

    for (const entry of dayEntries.filter((item) => item.status === "working")) {
      const employee = employeeMap.get(entry.employeeId);
      const coveredProcessIds = getEntryCoveredProcessIds(data, entry);
      const eligibleProcessIds = entry.brandId
        ? getEmployeeBrandProcessIds(data, entry.employeeId, entry.brandId, date)
        : [];
      const savedProcessesMatch =
        entry.brandId !== null &&
        entry.processIds.length === eligibleProcessIds.length &&
        entry.processIds.every((brandProcessId) => eligibleProcessIds.includes(brandProcessId));

      if (!savedProcessesMatch || coveredProcessIds.length === 0) {
        addConflict({
          id: `allocation-${date}-${entry.employeeId}`,
          type: "allocation_mismatch",
          severity: "error",
          date,
          employeeId: entry.employeeId,
          brandId: entry.brandId,
          brandProcessId: entry.processIds[0] ?? eligibleProcessIds[0] ?? null,
          message: `${employee?.name ?? entry.employeeId}'s saved processes no longer match their active allocations for ${entry.brandId ? data.brands.find((brand) => brand.id === entry.brandId)?.name ?? "this brand" : "the selected brand"}. Regenerate or edit the assignment.`,
          required: null,
          actual: coveredProcessIds.length,
          suggestions: ["Review the employee's active brand-process allocations and regenerate the roster."],
        });
      }

      const unavailable = getEmployeeUnavailability(data, entry.employeeId, date);
      if (unavailable) {
        addConflict({
          id: `${unavailable.type}-${date}-${entry.employeeId}`,
          type: unavailable.type,
          severity: "error",
          date,
          employeeId: entry.employeeId,
          brandId: entry.brandId,
          brandProcessId: entry.processIds[0] ?? null,
          message: `${employee?.name ?? entry.employeeId} is scheduled while unavailable. ${unavailable.reason}`,
          required: null,
          actual: null,
          suggestions: getBackupCandidates(data, entries, date, entry.brandId ?? "").map(
            (candidate) => candidate.name,
          ),
        });
      }

      if (employee && employee.weeklyOff === getWeekday(date)) {
        addConflict({
          id: `preference-${date}-${entry.employeeId}`,
          type: "preference_violation",
          severity: "warning",
          date,
          employeeId: entry.employeeId,
          brandId: entry.brandId,
          brandProcessId: entry.processIds[0] ?? null,
          message: `${employee.name} is working on the preferred weekly off (${employee.weeklyOff}). Required coverage takes priority.`,
          required: null,
          actual: null,
          suggestions: ["Review workload fairness before publishing."],
        });
      }
    }

    for (const brand of data.brands) {
      const required = data.brandProcesses.filter(
        (brandProcess) =>
          brandProcess.brandId === brand.id &&
          isProcessOperating(brandProcess, date, holidayDates),
      );
      if (required.length === 0) {
        continue;
      }

      const brandEntries = workingEntriesForBrandDate(entries, brand.id, date);
      const coveredByEntry = new Map(
        brandEntries.map((entry) => [entry.id, getEntryCoveredProcessIds(data, entry)]),
      );
      const primaryEmployeeIds = unique(
        data.allocations
          .filter(
            (allocation) =>
              allocation.active &&
              allocation.isPrimary &&
              data.brandProcesses.some(
                (brandProcess) =>
                  brandProcess.id === allocation.brandProcessId &&
                  brandProcess.brandId === brand.id,
              ),
          )
          .map((allocation) => allocation.employeeId),
      );
      if (
        primaryEmployeeIds.length === 1 &&
        !brandEntries.some((entry) => entry.employeeId === primaryEmployeeIds[0])
      ) {
        const primary = employeeMap.get(primaryEmployeeIds[0]);
        addConflict({
          id: `primary-${date}-${brand.id}`,
          type: "primary_unavailable",
          severity: "warning",
          date,
          employeeId: primaryEmployeeIds[0],
          brandId: brand.id,
          brandProcessId: null,
          message: `${brand.name}'s dedicated primary ${primary?.name ?? primaryEmployeeIds[0]} is not working today.`,
          required: null,
          actual: null,
          suggestions: getBackupCandidates(data, entries, date, brand.id).map(
            (candidate) => candidate.name,
          ),
        });
      }

      for (const brandProcess of required) {
        const actual = brandEntries.filter((entry) =>
          coveredByEntry.get(entry.id)?.includes(brandProcess.id),
        ).length;
        if (actual >= brandProcess.minStaff) {
          continue;
        }
        const suggestions = getBackupCandidates(
          data,
          entries,
          date,
          brand.id,
          brandProcess.id,
        ).map((candidate) => candidate.name);
        addConflict({
          id: `gap-${date}-${brandProcess.id}`,
          type: "coverage_gap",
          severity: "error",
          date,
          employeeId: null,
          brandId: brand.id,
          brandProcessId: brandProcess.id,
          message: `${brand.name} · ${processMap.get(brandProcess.processId)?.name ?? brandProcess.processId} needs ${brandProcess.minStaff} staff but has ${actual}.`,
          required: brandProcess.minStaff,
          actual,
          suggestions:
            suggestions.length > 0
              ? suggestions
              : ["No allocated backup is available. Adjust leave, add an allocation, or approve a coverage exception."],
        });
      }
    }
  }

  return conflicts.sort(
    (left, right) =>
      Number(right.severity === "error") - Number(left.severity === "error") ||
      left.date.localeCompare(right.date) ||
      (left.brandId ?? "").localeCompare(right.brandId ?? "") ||
      left.type.localeCompare(right.type),
  );
}

export function getRosterSummary(data: RosterDataSet, month: string, entries: RosterEntry[]) {
  const conflicts = validateRoster(data, month, entries);
  const holidayDates = new Set(data.holidays.map((holiday) => holiday.date));
  const coveredByEntry = new Map(
    entries.map((entry) => [entry.id, getEntryCoveredProcessIds(data, entry)]),
  );
  let required = 0;
  let assigned = 0;

  for (const date of getMonthDays(month)) {
    for (const brandProcess of data.brandProcesses) {
      if (!isProcessOperating(brandProcess, date, holidayDates)) {
        continue;
      }
      required += brandProcess.minStaff;
      const actual = entries.filter(
        (entry) =>
          entry.date === date &&
          entry.status === "working" &&
          coveredByEntry.get(entry.id)?.includes(brandProcess.id),
      ).length;
      assigned += Math.min(actual, brandProcess.minStaff);
    }
  }

  const missing = Math.max(0, required - assigned);
  return {
    required,
    assigned,
    missing,
    coveragePercent: required === 0 ? 100 : Math.round((assigned / required) * 100),
    workingDays: entries.filter((entry) => entry.status === "working").length,
    errors: conflicts.filter((conflict) => conflict.severity === "error").length,
    warnings: conflicts.filter((conflict) => conflict.severity === "warning").length,
  };
}

export function getLeaveDatesForEmployee(
  data: RosterDataSet,
  employeeId: string,
): Set<string> {
  const dates = new Set<string>();
  for (const leave of data.leaves) {
    if (leave.employeeId !== employeeId || leave.status !== "approved") {
      continue;
    }
    for (const date of datesBetween(leave.startDate, leave.endDate)) {
      dates.add(date);
    }
  }
  return dates;
}
