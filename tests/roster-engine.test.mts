import assert from "node:assert/strict";
import test from "node:test";

import {
  generateRoster,
  getBackupCandidates,
  getEmployeeUnavailability,
  getLeaveDatesForEmployee,
  getRosterSummary,
  isProcessOperating,
  mergeManualOverrides,
  validateRoster,
} from "@backend/lib/roster-engine.ts";
import { getMonthDays } from "@backend/lib/roster-dates.ts";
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
} from "@backend/lib/roster-seed-data.ts";
import type { RosterDataSet } from "@backend/lib/roster-types.ts";

const month = "2026-11";

function seedData(selectedMonth = month): RosterDataSet {
  return {
    pods: seedPods.map((pod) => ({ ...pod })),
    employees: seedEmployees.map((employee) => ({ ...employee })),
    brands: seedBrands.map((brand) => ({ ...brand })),
    processes: seedProcesses.map((process) => ({ ...process })),
    brandProcesses: seedBrandProcesses.map((brandProcess) => ({ ...brandProcess })),
    allocations: seedAllocations.map((allocation) => ({ ...allocation })),
    holidays: seedHolidays(selectedMonth),
    leaves: seedLeaves(selectedMonth),
    availability: seedAvailability(selectedMonth),
  };
}

function minimalData(): RosterDataSet {
  return {
    pods: [{ id: "pod", name: "Pod", leadEmployeeId: null }],
    employees: [
      {
        id: "employee-a",
        name: "Employee A",
        email: "a@example.com",
        role: "Specialist",
        podId: "pod",
        weeklyOff: "Sun",
        preferredShift: "09:00-17:00",
        active: true,
      },
      {
        id: "employee-b",
        name: "Employee B",
        email: "b@example.com",
        role: "Specialist",
        podId: "pod",
        weeklyOff: "Sat",
        preferredShift: "09:00-17:00",
        active: true,
      },
    ],
    brands: [
      { id: "brand-a", name: "Brand A", code: "BA" },
      { id: "brand-b", name: "Brand B", code: "BB" },
    ],
    processes: [{ id: "process", name: "Support", code: "CS" }],
    brandProcesses: [
      {
        id: "bp-a",
        brandId: "brand-a",
        processId: "process",
        calendarRule: "all_days",
        minStaff: 1,
        shift: "09:00-17:00",
      },
      {
        id: "bp-b",
        brandId: "brand-b",
        processId: "process",
        calendarRule: "all_days",
        minStaff: 1,
        shift: "09:00-17:00",
      },
    ],
    allocations: [
      { id: "allocation-a", employeeId: "employee-a", brandProcessId: "bp-a", isPrimary: true, active: true },
      { id: "allocation-b", employeeId: "employee-a", brandProcessId: "bp-b", isPrimary: true, active: true },
      { id: "allocation-relief", employeeId: "employee-b", brandProcessId: "bp-a", isPrimary: false, active: true },
    ],
    holidays: [],
    leaves: [],
    availability: [],
  };
}

test("seed data meets the assessment's workforce and 80/20 staffing guarantees", () => {
  const data = seedData();
  assert.equal(data.employees.length, 32);
  assert.equal(data.brands.length, 10);
  assert.equal(data.pods.length, 4);
  assert.equal(data.processes.length, 4);
  assert.equal(data.brandProcesses.length, 34);
  assert.equal(data.allocations.length, 73);
  assert.ok(data.brandProcesses.some((item) => item.minStaff === 2));
  assert.deepEqual(
    new Set(data.brandProcesses.map((item) => item.calendarRule)),
    new Set(["all_days", "except_holidays", "off_sundays_holidays"]),
  );

  const primaryCounts = data.brands.map((brand) => {
    const primaryIds = new Set(
      data.allocations
        .filter((allocation) => {
          const brandProcess = data.brandProcesses.find((item) => item.id === allocation.brandProcessId);
          return allocation.active && allocation.isPrimary && brandProcess?.brandId === brand.id;
        })
        .map((allocation) => allocation.employeeId),
    );
    return primaryIds.size;
  });

  assert.equal(primaryCounts.filter((count) => count === 1).length, 8);
  assert.equal(primaryCounts.filter((count) => count === 3).length, 2);
  assert.ok(
    data.employees.every((employee) =>
      data.allocations.some((allocation) => allocation.active && allocation.employeeId === employee.id),
    ),
  );
});

test("all three operating calendars handle Sundays and holidays correctly", () => {
  const allDays = { ...seedBrandProcesses[0], calendarRule: "all_days" as const };
  const exceptHolidays = { ...seedBrandProcesses[0], calendarRule: "except_holidays" as const };
  const offSundays = { ...seedBrandProcesses[0], calendarRule: "off_sundays_holidays" as const };
  const holidays = new Set([`${month}-10`]);

  assert.equal(isProcessOperating(allDays, `${month}-10`, holidays), true);
  assert.equal(isProcessOperating(allDays, `${month}-08`, holidays), true);
  assert.equal(isProcessOperating(exceptHolidays, `${month}-10`, holidays), false);
  assert.equal(isProcessOperating(exceptHolidays, `${month}-08`, holidays), true);
  assert.equal(isProcessOperating(offSundays, `${month}-08`, holidays), false);
  assert.equal(isProcessOperating(offSundays, `${month}-10`, holidays), false);
  assert.equal(isProcessOperating(offSundays, `${month}-09`, holidays), true);
});

test("real seed roster bundles same-brand processes without cross-brand double booking", () => {
  const data = seedData();
  const generated = generateRoster(data, month);
  const entries = generated.entries;

  assert.ok(entries.length > 0);
  assert.ok(entries.some((entry) => entry.processIds.length > 1));
  assert.ok(
    entries.every(
      (entry) =>
        entry.processIds.length === 0 ||
        data.brandProcesses
          .filter((brandProcess) => brandProcess.brandId === entry.brandId)
          .some((brandProcess) => brandProcess.id === entry.processIds[0]),
    ),
  );
  assert.equal(
    new Set(entries.map((entry) => `${entry.date}:${entry.employeeId}`)).size,
    entries.length,
  );
  assert.equal(
    generated.conflicts.filter((conflict) => conflict.type === "double_booking").length,
    0,
  );
  assert.equal(
    generated.conflicts.filter((conflict) => conflict.type === "leave_conflict").length,
    0,
  );
  assert.equal(
    generated.conflicts.filter((conflict) => conflict.type === "unavailable_conflict").length,
    0,
  );
});

test("generation is invariant to input record ordering", () => {
  const original = seedData();
  const reordered: RosterDataSet = {
    pods: [...original.pods].reverse(),
    employees: [...original.employees].reverse(),
    brands: [...original.brands].reverse(),
    processes: [...original.processes].reverse(),
    brandProcesses: [...original.brandProcesses].reverse(),
    allocations: [...original.allocations].reverse(),
    holidays: [...original.holidays].reverse(),
    leaves: [...original.leaves].reverse(),
    availability: [...original.availability].reverse(),
  };

  assert.deepEqual(generateRoster(reordered, month), generateRoster(original, month));
});

test("stale saved process links cannot satisfy coverage or publication checks", () => {
  const data = minimalData();
  data.allocations = data.allocations.filter((allocation) => allocation.employeeId === "employee-a");
  const generated = generateRoster(data, month);
  const staleEntry = generated.entries.find((entry) => entry.brandId === "brand-a");
  assert.ok(staleEntry);

  data.allocations = data.allocations.filter((allocation) => allocation.brandProcessId !== "bp-a");
  const conflicts = validateRoster(data, month, [staleEntry]);
  const summary = getRosterSummary(data, month, [staleEntry]);

  assert.ok(conflicts.some((conflict) => conflict.type === "allocation_mismatch" && conflict.severity === "error"));
  assert.equal(summary.assigned, 0);
  assert.ok(summary.errors > 0);
});

test("regeneration preserves manual overrides and removes their generated duplicates", () => {
  const data = minimalData();
  const generated = generateRoster(data, month);
  const generatedEntry = generated.entries.find(
    (entry) => entry.date === `${month}-11` && entry.employeeId === "employee-a",
  );
  assert.ok(generatedEntry);

  const manualEntry = {
    ...generatedEntry,
    id: "manual-entry",
    brandId: "brand-b",
    processIds: ["bp-b"],
    source: "manual" as const,
    note: "Approved override",
  };
  const merged = mergeManualOverrides(data, month, generated.entries, [manualEntry]);
  const employeeDay = merged.filter(
    (entry) => entry.date === `${month}-11` && entry.employeeId === "employee-a",
  );

  assert.equal(employeeDay.length, 1);
  assert.equal(employeeDay[0].source, "manual");
  assert.equal(employeeDay[0].brandId, "brand-b");
  assert.deepEqual(employeeDay[0].processIds, ["bp-b"]);
});

test("Harbor Goods leave creates a genuine unresolved NDR gap on the 12th", () => {
  const data = seedData();
  const generated = generateRoster(data, month);
  const gap = generated.conflicts.find(
    (conflict) =>
      conflict.type === "coverage_gap" &&
      conflict.date === `${month}-12` &&
      conflict.brandProcessId === "bp-harbor-ndr",
  );

  assert.ok(gap);
  assert.equal(gap.required, 1);
  assert.equal(gap.actual, 0);
  assert.ok(gap.suggestions.some((suggestion) => suggestion.includes("No allocated backup")));
  assert.equal(
    data.allocations.filter(
      (allocation) =>
        allocation.brandProcessId === "bp-harbor-ndr" && allocation.employeeId !== "emp-017",
    ).length,
    0,
  );
});

test("approved leave, comp-off, and explicit unavailability block assignment", () => {
  const data = minimalData();
  data.leaves = [
    {
      id: "leave",
      employeeId: "employee-b",
      startDate: `${month}-11`,
      endDate: `${month}-11`,
      type: "planned_leave",
      status: "approved",
      reason: "Approved leave",
    },
  ];
  data.availability = [
    {
      id: "availability",
      employeeId: "employee-b",
      date: `${month}-12`,
      available: false,
      reason: "Training",
    },
  ];

  assert.equal(getEmployeeUnavailability(data, "employee-b", `${month}-11`)?.type, "leave_conflict");
  assert.equal(getEmployeeUnavailability(data, "employee-b", `${month}-12`)?.type, "unavailable_conflict");
  assert.equal(getEmployeeUnavailability(data, "employee-b", `${month}-13`), null);
  assert.deepEqual(getLeaveDatesForEmployee(data, "employee-b"), new Set([`${month}-11`]));

  data.leaves[0].type = "comp_off";
  assert.match(getEmployeeUnavailability(data, "employee-b", `${month}-11`)?.reason ?? "", /comp-off/i);
});

test("pending leave does not block generation", () => {
  const data = minimalData();
  data.allocations = data.allocations.filter((allocation) => allocation.employeeId === "employee-a");
  data.leaves = [
    {
      id: "pending",
      employeeId: "employee-a",
      startDate: `${month}-11`,
      endDate: `${month}-11`,
      type: "planned_leave",
      status: "pending",
      reason: "Pending request",
    },
  ];

  const generated = generateRoster(data, month);
  assert.ok(generated.entries.some((entry) => entry.employeeId === "employee-a" && entry.date === `${month}-11`));
});

test("minimum staffing of two selects two distinct employees", () => {
  const data = minimalData();
  data.brandProcesses = data.brandProcesses.filter((item) => item.id === "bp-a");
  data.brands = data.brands.filter((item) => item.id === "brand-a");
  data.brandProcesses[0].minStaff = 2;
  data.allocations = [
    { id: "a", employeeId: "employee-a", brandProcessId: "bp-a", isPrimary: true, active: true },
    { id: "b", employeeId: "employee-b", brandProcessId: "bp-a", isPrimary: false, active: true },
  ];

  const generated = generateRoster(data, month);
  const firstDay = generated.entries.filter((entry) => entry.date === `${month}-01`);
  assert.equal(firstDay.length, 2);
  assert.equal(new Set(firstDay.map((entry) => entry.employeeId)).size, 2);
  assert.equal(
    generated.conflicts.filter((conflict) => conflict.type === "coverage_gap" && conflict.date === `${month}-01`).length,
    0,
  );
});

test("one shared resource cannot cover two brands on the same day", () => {
  const data = minimalData();
  data.allocations = data.allocations.filter((allocation) => allocation.employeeId === "employee-a");
  const generated = generateRoster(data, month);
  const firstDay = generated.entries.filter((entry) => entry.date === `${month}-01`);

  assert.equal(firstDay.length, 1);
  assert.equal(generated.conflicts.filter((conflict) => conflict.type === "double_booking").length, 0);
  assert.ok(generated.conflicts.some((conflict) => conflict.type === "coverage_gap" && conflict.date === `${month}-01`));
});

test("validator detects manually introduced double booking and leave conflicts", () => {
  const data = minimalData();
  data.leaves = [
    {
      id: "leave",
      employeeId: "employee-a",
      startDate: `${month}-11`,
      endDate: `${month}-11`,
      type: "planned_leave",
      status: "approved",
      reason: "Approved leave",
    },
  ];
  const entries = [
    {
      id: "entry-a",
      rosterId: `roster-${month}`,
      date: `${month}-11`,
      employeeId: "employee-a",
      brandId: "brand-a",
      processIds: ["bp-a"],
      status: "working" as const,
      source: "manual" as const,
      note: null,
    },
    {
      id: "entry-b",
      rosterId: `roster-${month}`,
      date: `${month}-11`,
      employeeId: "employee-a",
      brandId: "brand-b",
      processIds: ["bp-b"],
      status: "working" as const,
      source: "manual" as const,
      note: null,
    },
  ];

  const conflicts = validateRoster(data, month, entries);
  assert.ok(conflicts.some((conflict) => conflict.type === "double_booking"));
  assert.ok(conflicts.some((conflict) => conflict.type === "leave_conflict"));
});

test("backup recommendations exclude unavailable and already-working employees", () => {
  const data = minimalData();
  const entries = [
    {
      id: "working",
      rosterId: `roster-${month}`,
      date: `${month}-11`,
      employeeId: "employee-b",
      brandId: "brand-b",
      processIds: ["bp-b"],
      status: "working" as const,
      source: "generated" as const,
      note: null,
    },
  ];

  assert.deepEqual(
    getBackupCandidates(data, entries, `${month}-11`, "brand-a").map((employee) => employee.id),
    ["employee-a"],
  );
  data.allocations = data.allocations.filter((allocation) => allocation.employeeId === "employee-b");
  data.availability = [
    {
      id: "availability",
      employeeId: "employee-b",
      date: `${month}-11`,
      available: false,
      reason: "Training",
    },
  ];
  assert.deepEqual(getBackupCandidates(data, [], `${month}-11`, "brand-a"), []);
});

test("summary reports exact required, assigned, missing, and working values", () => {
  const data = seedData();
  const generated = generateRoster(data, month);
  const summary = getRosterSummary(data, month, generated.entries);

  assert.equal(summary.required, summary.assigned + summary.missing);
  assert.equal(summary.workingDays, generated.entries.length);
  assert.equal(summary.errors, generated.conflicts.filter((conflict) => conflict.severity === "error").length);
  assert.equal(summary.warnings, generated.conflicts.filter((conflict) => conflict.severity === "warning").length);
  assert.equal(getMonthDays(month).length, 30);
  assert.equal(summary.coveragePercent, Math.round((summary.assigned / summary.required) * 100));
});
