export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export type Weekday = (typeof WEEKDAYS)[number];
export type CalendarRule = "all_days" | "except_holidays" | "off_sundays_holidays";
export type LeaveType = "planned_leave" | "comp_off";
export type LeaveStatus = "approved" | "pending";
export type RosterStatus = "draft" | "published";
export type RosterEntryStatus = "working" | "off";
export type RosterEntrySource = "generated" | "manual";

export type Pod = {
  id: string;
  name: string;
  leadEmployeeId: string | null;
};

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  podId: string;
  weeklyOff: Weekday;
  preferredShift: string;
  active: boolean;
};

export type Brand = {
  id: string;
  name: string;
  code: string;
};

export type Process = {
  id: string;
  name: string;
  code: string;
};

export type BrandProcess = {
  id: string;
  brandId: string;
  processId: string;
  calendarRule: CalendarRule;
  minStaff: number;
  shift: string;
};

export type Allocation = {
  id: string;
  employeeId: string;
  brandProcessId: string;
  isPrimary: boolean;
  active: boolean;
};

export type Holiday = {
  id: string;
  date: string;
  name: string;
};

export type LeaveRecord = {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  type: LeaveType;
  status: LeaveStatus;
  reason: string;
};

export type Availability = {
  id: string;
  employeeId: string;
  date: string;
  available: boolean;
  reason: string;
};

export type RosterRun = {
  id: string;
  month: string;
  status: RosterStatus;
  generatedAt: string;
  publishedAt: string | null;
};

export type RosterEntry = {
  id: string;
  rosterId: string;
  date: string;
  employeeId: string;
  brandId: string | null;
  processIds: string[];
  status: RosterEntryStatus;
  source: RosterEntrySource;
  note: string | null;
};

export type RosterDataSet = {
  pods: Pod[];
  employees: Employee[];
  brands: Brand[];
  processes: Process[];
  brandProcesses: BrandProcess[];
  allocations: Allocation[];
  holidays: Holiday[];
  leaves: LeaveRecord[];
  availability: Availability[];
};

export type ConflictType =
  | "coverage_gap"
  | "double_booking"
  | "preference_violation"
  | "leave_conflict"
  | "unavailable_conflict"
  | "allocation_mismatch"
  | "primary_unavailable";

export type RosterConflict = {
  id: string;
  type: ConflictType;
  severity: "error" | "warning";
  date: string;
  employeeId: string | null;
  brandId: string | null;
  brandProcessId: string | null;
  message: string;
  required: number | null;
  actual: number | null;
  suggestions: string[];
};

export type GeneratedRoster = {
  entries: RosterEntry[];
  conflicts: RosterConflict[];
};

export type CoverageSummary = {
  required: number;
  assigned: number;
  gaps: number;
  coveragePercent: number;
};
