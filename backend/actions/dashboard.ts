"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@backend/lib/auth";
import { getMonthDays, isValidDate, isValidMonth } from "@backend/lib/roster-dates";
import {
  assignBackup,
  createAllocation,
  createEmployee,
  createHolidayAndRegenerate,
  createLeaveAndRegenerate,
  deleteAllocation,
  deleteHolidayAndRegenerate,
  generateRosterForMonth,
  markEmployeeOff,
  publishRosterForMonth,
  RosterOperationError,
  setAvailabilityAndRegenerate,
  updateRuleAndRegenerate,
  updateWeeklyOffAndRegenerate,
} from "@backend/lib/roster-service";
import { WEEKDAYS } from "@backend/lib/roster-types";

export type RosterActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

type RosterMutation = () => unknown;

const idSchema = z
  .string()
  .trim()
  .min(1, "Choose a valid record.")
  .max(100, "The selected record is invalid.")
  .regex(/^[a-z0-9-]+$/, "The selected record is invalid.");

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a valid month.")
  .refine(isValidMonth, "Choose a valid month.");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine(isValidDate, "Choose a valid date.");

const weekdaySchema = z.enum(WEEKDAYS);
const calendarRuleSchema = z.enum([
  "all_days",
  "except_holidays",
  "off_sundays_holidays",
]);
const leaveTypeSchema = z.enum(["planned_leave", "comp_off"]);
const leaveStatusSchema = z.enum(["approved", "pending"]);

const monthActionSchema = z.object({ month: monthSchema });

const leaveSchema = z
  .object({
    month: monthSchema,
    employeeId: idSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    type: leaveTypeSchema,
    status: leaveStatusSchema,
    reason: z.string().trim().min(2, "Add a short reason.").max(240),
  })
  .superRefine((input, context) => {
    if (input.startDate > input.endDate) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after the start date.",
      });
    }
    const validDates = new Set(getMonthDays(input.month));
    if (!validDates.has(input.startDate) || !validDates.has(input.endDate)) {
      context.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "Leave dates must stay inside the selected month.",
      });
    }
  });

const weeklyOffSchema = z.object({
  month: monthSchema,
  employeeId: idSchema,
  weeklyOff: weekdaySchema,
});

const ruleSchema = z.object({
  month: monthSchema,
  brandProcessId: idSchema,
  calendarRule: calendarRuleSchema,
  minStaff: z.coerce.number().int().min(1).max(10),
});

const allocationSchema = z.object({
  month: monthSchema,
  employeeId: idSchema,
  brandProcessId: idSchema,
  isPrimary: z.preprocess(
    (value) => value === "on" || value === "true" || value === true,
    z.boolean(),
  ),
});

const employeeSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(254),
  role: z.string().trim().min(2, "Enter a role.").max(100),
  podId: idSchema,
  weeklyOff: weekdaySchema,
  preferredShift: z
    .string()
    .regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/, "Use HH:MM-HH:MM format.")
    .refine((value) => {
      const [start, end] = value.split("-").map((time) => time.split(":").map(Number));
      const [startHour, startMinute] = start;
      const [endHour, endMinute] = end;
      const startMinutes = startHour * 60 + startMinute;
      const endMinutes = endHour * 60 + endMinute;
      return (
        startHour >= 0 && startHour <= 23 &&
        startMinute >= 0 && startMinute <= 59 &&
        endHour >= 0 && endHour <= 23 &&
        endMinute >= 0 && endMinute <= 59 &&
        endMinutes > startMinutes
      );
    }, "Use a valid same-day time range in HH:MM-HH:MM format."),
});

const holidaySchema = z.object({
  month: monthSchema,
  date: dateSchema,
  name: z.string().trim().min(2, "Add a short holiday name.").max(100),
}).refine((input) => input.date.startsWith(input.month), {
  path: ["date"],
  message: "The holiday must be inside the selected month.",
});

const availabilitySchema = z
  .object({
    month: monthSchema,
    employeeId: idSchema,
    date: dateSchema,
    available: z.preprocess(
      (value) => value === "available" || value === "true" || value === true,
      z.boolean(),
    ),
    reason: z.string().trim().min(2, "Add a short reason.").max(240),
  })
  .refine((input) => input.date.startsWith(input.month), {
    path: ["date"],
    message: "The date must be inside the selected month.",
  });

const markOffSchema = z.object({
  month: monthSchema,
  employeeId: idSchema,
  date: dateSchema.refine((date) => date.length === 10),
  note: z.string().trim().max(240).optional().default(""),
});

const backupSchema = z.object({
  month: monthSchema,
  date: dateSchema,
  brandId: idSchema,
  employeeId: idSchema,
  brandProcessId: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    idSchema.optional(),
  ),
  note: z.string().trim().max(240).optional().default(""),
});

function errorState(error: unknown): RosterActionState {
  if (error instanceof RosterOperationError) {
    return { status: "error", message: error.message };
  }

  console.error("Roster mutation failed.", error);
  return {
    status: "error",
    message: "The roster could not be updated. Please try again.",
  };
}

async function mutate(
  successMessage: string,
  operation: RosterMutation,
): Promise<RosterActionState> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  try {
    await operation();
    revalidatePath("/dashboard");
    return { status: "success", message: successMessage };
  } catch (error) {
    return errorState(error);
  }
}

export async function selectMonthAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const result = monthActionSchema.safeParse({ month: formData.get("month") });
  if (!result.success) {
    redirect("/dashboard");
  }

  redirect(`/dashboard?month=${result.data.month}`);
}

export async function generateRosterAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = monthActionSchema.safeParse({ month: formData.get("month") });
  if (!result.success) {
    return { status: "error", message: "Choose a valid roster month." };
  }

  return mutate("Roster regenerated using the current rules and availability.", () =>
    generateRosterForMonth(result.data.month),
  );
}

export async function publishRosterAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = monthActionSchema.safeParse({ month: formData.get("month") });
  if (!result.success) {
    return { status: "error", message: "Choose a valid roster month." };
  }

  return mutate("Roster published. Any later edit will return it to draft.", () =>
    publishRosterForMonth(result.data.month),
  );
}

export async function createLeaveAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = leaveSchema.safeParse({
    month: formData.get("month"),
    employeeId: formData.get("employeeId"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    type: formData.get("type"),
    status: formData.get("status"),
    reason: formData.get("reason"),
  });
  if (!result.success) {
    return { status: "error", message: result.error.issues[0]?.message ?? "Check the leave details." };
  }

  return mutate(
    result.data.status === "approved"
      ? "Approved leave saved and the roster regenerated."
      : "Pending leave saved. It does not block assignment until approved.",
    () => createLeaveAndRegenerate(result.data),
  );
}

export async function updateWeeklyOffAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = weeklyOffSchema.safeParse({
    month: formData.get("month"),
    employeeId: formData.get("employeeId"),
    weeklyOff: formData.get("weeklyOff"),
  });
  if (!result.success) {
    return { status: "error", message: "Choose a valid employee and weekly off." };
  }

  return mutate("Weekly-off preference updated and the roster regenerated.", () =>
    updateWeeklyOffAndRegenerate(
      result.data.employeeId,
      result.data.weeklyOff,
      result.data.month,
    ),
  );
}

export async function updateRuleAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = ruleSchema.safeParse({
    month: formData.get("month"),
    brandProcessId: formData.get("brandProcessId"),
    calendarRule: formData.get("calendarRule"),
    minStaff: formData.get("minStaff"),
  });
  if (!result.success) {
    return { status: "error", message: "Check the operating calendar and staffing level." };
  }

  return mutate("Brand-process rule updated and the roster regenerated.", () =>
    updateRuleAndRegenerate(
      result.data.brandProcessId,
      result.data.calendarRule,
      result.data.minStaff,
      result.data.month,
    ),
  );
}

export async function createAllocationAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = allocationSchema.safeParse({
    month: formData.get("month"),
    employeeId: formData.get("employeeId"),
    brandProcessId: formData.get("brandProcessId"),
    isPrimary: formData.get("isPrimary"),
  });
  if (!result.success) {
    return { status: "error", message: "Choose a valid employee and brand process." };
  }

  return mutate("Allocation added and the roster regenerated.", () =>
    createAllocation({ ...result.data, id: randomUUID(), active: true }),
  );
}

export async function deleteAllocationAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = z
    .object({ month: monthSchema, allocationId: idSchema })
    .safeParse({ month: formData.get("month"), allocationId: formData.get("allocationId") });
  if (!result.success) {
    return { status: "error", message: "Choose a valid allocation." };
  }

  return mutate("Allocation removed and the roster regenerated.", () =>
    deleteAllocation(result.data.allocationId, result.data.month),
  );
}

export async function createEmployeeAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = employeeSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    podId: formData.get("podId"),
    weeklyOff: formData.get("weeklyOff"),
    preferredShift: formData.get("preferredShift"),
  });
  if (!result.success) {
    return { status: "error", message: result.error.issues[0]?.message ?? "Check the employee details." };
  }

  return mutate("Employee added. Allocate a brand process before generating coverage.", () =>
    createEmployee({ ...result.data, id: randomUUID(), active: true }),
  );
}

export async function setAvailabilityAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = availabilitySchema.safeParse({
    month: formData.get("month"),
    employeeId: formData.get("employeeId"),
    date: formData.get("date"),
    available: formData.get("available"),
    reason: formData.get("reason"),
  });
  if (!result.success) {
    return { status: "error", message: result.error.issues[0]?.message ?? "Check the availability details." };
  }

  return mutate("Availability updated and the roster regenerated.", () =>
    setAvailabilityAndRegenerate({ ...result.data, id: randomUUID() }),
  );
}

export async function markEmployeeOffAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = markOffSchema.safeParse({
    month: formData.get("month"),
    employeeId: formData.get("employeeId"),
    date: formData.get("date"),
    note: formData.get("note"),
  });
  if (!result.success) {
    return { status: "error", message: "Choose a valid employee and date." };
  }

  return mutate("Manual day off saved. Coverage conflicts were recalculated.", () =>
    markEmployeeOff(
      result.data.month,
      result.data.employeeId,
      result.data.date,
      result.data.note,
    ),
  );
}

export async function assignBackupAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = backupSchema.safeParse({
    month: formData.get("month"),
    date: formData.get("date"),
    brandId: formData.get("brandId"),
    employeeId: formData.get("employeeId"),
    brandProcessId: formData.get("brandProcessId"),
    note: formData.get("note"),
  });
  if (!result.success) {
    return { status: "error", message: "Choose a valid backup assignment." };
  }

  return mutate("Backup assignment saved and conflicts recalculated.", () =>
    assignBackup(result.data),
  );
}

export async function createHolidayAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = holidaySchema.safeParse({
    month: formData.get("month"),
    date: formData.get("date"),
    name: formData.get("name"),
  });
  if (!result.success) {
    return { status: "error", message: result.error.issues[0]?.message ?? "Check the holiday details." };
  }

  return mutate("Public holiday added and the roster regenerated.", () =>
    createHolidayAndRegenerate(result.data),
  );
}

export async function deleteHolidayAction(
  _previousState: RosterActionState,
  formData: FormData,
): Promise<RosterActionState> {
  const result = z
    .object({ month: monthSchema, holidayId: idSchema })
    .safeParse({ month: formData.get("month"), holidayId: formData.get("holidayId") });
  if (!result.success) {
    return { status: "error", message: "Choose a valid public holiday." };
  }

  return mutate("Public holiday removed and the roster regenerated.", () =>
    deleteHolidayAndRegenerate(result.data.holidayId, result.data.month),
  );
}
