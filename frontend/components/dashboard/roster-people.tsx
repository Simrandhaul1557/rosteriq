"use client";

import { useState } from "react";
import { CalendarOff, Mail, Trash2 } from "lucide-react";

import {
  createLeaveAction,
  deleteAllocationAction,
  setAvailabilityAction,
  updateWeeklyOffAction,
} from "@backend/actions/dashboard";
import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import { getMonthDays } from "@backend/lib/roster-dates";
import { WEEKDAYS } from "@backend/lib/roster-types";
import { cn } from "@frontend/lib/utils";

import {
  ActionForm,
  Card,
  EmptyState,
  Field,
  SectionHeading,
  StatusPill,
  SubmitButton,
  controlClassName,
} from "./roster-ui";

export function PeopleView({
  workspace,
  selectedDate,
  query,
}: {
  workspace: RosterWorkspaceData;
  selectedDate: string;
  query: string;
}) {
  const { data, entries, month } = workspace;
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(data.employees[0]?.id ?? "");
  const normalizedQuery = query.trim().toLowerCase();
  const days = getMonthDays(month);
  const podById = new Map(data.pods.map((pod) => [pod.id, pod]));
  const brandById = new Map(data.brands.map((brand) => [brand.id, brand]));
  const processById = new Map(data.processes.map((process) => [process.id, process]));
  const brandProcessById = new Map(data.brandProcesses.map((item) => [item.id, item]));

  const employees = data.employees.filter((employee) =>
    [employee.name, employee.email, employee.role, podById.get(employee.podId)?.name ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery),
  );

  const employee = data.employees.find((item) => item.id === selectedEmployeeId) ?? employees[0];
  const allocations = employee
    ? data.allocations.filter((allocation) => allocation.active && allocation.employeeId === employee.id)
    : [];
  const leaves = employee
    ? data.leaves.filter((leave) => leave.employeeId === employee.id && leave.startDate.startsWith(month))
    : [];
  const employeeEntries = employee
    ? entries.filter((entry) => entry.employeeId === employee.id && entry.status === "working")
    : [];
  const employeeConflicts = employee
    ? workspace.conflicts.filter((conflict) => conflict.employeeId === employee.id)
    : [];

  return (
    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
      <Card className="overflow-hidden">
        <SectionHeading title="Employees" description={`${data.employees.length} people across ${data.pods.length} pods`} />
        <div className="mt-4 max-h-[720px] space-y-1 overflow-y-auto pr-1">
          {employees.map((item) => {
            const pod = podById.get(item.podId);
            const workingDays = entries.filter((entry) => entry.employeeId === item.id && entry.status === "working").length;
            const hasLeave = data.leaves.some((leave) => leave.employeeId === item.id && leave.status === "approved" && leave.startDate.startsWith(month));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedEmployeeId(item.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                  employee?.id === item.id
                    ? "border-[#8fbf3e]/20 bg-[#8fbf3e]/[0.065]"
                    : "border-transparent hover:bg-white/[0.025]",
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#28321f] text-[9px] font-semibold text-[#c5e59a]">
                  {item.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[10px] font-medium text-[#dbe2d1]">{item.name}</span>
                  <span className="mt-0.5 block truncate text-[8px] text-[#69735d]">{pod?.name} · {workingDays} working days</span>
                </span>
                {hasLeave ? <CalendarOff className="size-3.5 text-[#d6a54b]" aria-label="Has approved leave" /> : null}
              </button>
            );
          })}
          {employees.length === 0 ? <EmptyState title="No employees found" description="Try another name, role, email, or pod." /> : null}
        </div>
      </Card>

      {employee ? (
        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-[#9ac545]/20 bg-gradient-to-br from-[#344523] to-[#1c2516] text-[12px] font-semibold text-[#d9ff8a]">
                  {employee.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}
                </span>
                <div>
                  <h2 className="text-[17px] font-medium tracking-[-0.035em] text-[#eef2e8]">{employee.name}</h2>
                  <p className="mt-1 text-[10px] text-[#7d8770]">{employee.role} · {podById.get(employee.podId)?.name}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-[9px] text-[#626d56]"><Mail className="size-3" />{employee.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone="green">{employeeEntries.length} working days</StatusPill>
                <StatusPill tone={employeeConflicts.some((conflict) => conflict.severity === "error") ? "red" : employeeConflicts.length ? "amber" : "muted"}>
                  {employeeConflicts.length} conflicts
                </StatusPill>
              </div>
            </div>

            <div className="mt-5 grid gap-4 border-t border-white/[0.055] pt-4 lg:grid-cols-2">
              <ActionForm action={updateWeeklyOffAction} className="rounded-xl border border-white/[0.055] bg-white/[0.015] p-3">
                <input type="hidden" name="month" value={month} />
                <input type="hidden" name="employeeId" value={employee.id} />
                <SectionHeading title="Weekly-off preference" description="Coverage takes priority when no alternative is available." />
                <div className="mt-3 flex items-end gap-2">
                  <Field label="Preferred day off" className="flex-1">
                    <select key={employee.weeklyOff} name="weeklyOff" defaultValue={employee.weeklyOff} className={controlClassName}>
                      {WEEKDAYS.map((weekday) => <option key={weekday} value={weekday}>{weekday}</option>)}
                    </select>
                  </Field>
                  <SubmitButton>Update</SubmitButton>
                </div>
              </ActionForm>

              <AvailabilityEditor
                key={`${employee.id}:${selectedDate}`}
                month={month}
                employeeId={employee.id}
                selectedDate={selectedDate}
                days={days}
                availability={data.availability}
              />
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <SectionHeading title="Brand allocations" description="Primary and relief capabilities used by the scheduler." />
              <div className="mt-4 space-y-2">
                {allocations.map((allocation) => {
                  const brandProcess = brandProcessById.get(allocation.brandProcessId);
                  const brand = brandById.get(brandProcess?.brandId ?? "");
                  const process = processById.get(brandProcess?.processId ?? "");
                  return (
                    <div key={allocation.id} className="flex items-center gap-3 rounded-lg border border-white/[0.05] bg-white/[0.015] px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-medium text-[#d4dccb]">{brand?.name} · {process?.code}</p>
                        <p className="mt-0.5 text-[8px] text-[#68725c]">{process?.name}</p>
                      </div>
                      <StatusPill tone={allocation.isPrimary ? "green" : "muted"}>{allocation.isPrimary ? "Primary" : "Relief"}</StatusPill>
                      <ActionForm action={deleteAllocationAction}>
                        <input type="hidden" name="month" value={month} />
                        <input type="hidden" name="allocationId" value={allocation.id} />
                        <button type="submit" aria-label={`Remove ${employee.name} from ${brand?.name} ${process?.code}`} className="grid size-7 place-items-center rounded-md text-[#727d65] transition-colors hover:bg-[#ff8175]/[0.06] hover:text-[#e7a29b]">
                          <Trash2 className="size-3.5" />
                        </button>
                      </ActionForm>
                    </div>
                  );
                })}
                {allocations.length === 0 ? <EmptyState title="No active allocations" description="Add a brand-process allocation in Configuration before generating coverage." /> : null}
              </div>
            </Card>

            <Card>
              <SectionHeading title="Leave records" description="Approved leave and comp-off block assignment; pending leave does not." />
              <div className="mt-4 space-y-2">
                {leaves.map((leave) => (
                  <div key={leave.id} className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium text-[#d4dccb]">{leave.startDate === leave.endDate ? leave.startDate : `${leave.startDate} → ${leave.endDate}`}</p>
                      <StatusPill tone={leave.status === "approved" ? "amber" : "muted"}>{leave.status}</StatusPill>
                    </div>
                    <p className="mt-1 text-[9px] text-[#7a856d]">{leave.type.replace("_", " ")} · {leave.reason}</p>
                  </div>
                ))}
                {leaves.length === 0 ? <p className="rounded-lg border border-dashed border-white/[0.07] p-5 text-center text-[10px] text-[#6d775f]">No leave records this month.</p> : null}
              </div>

              <ActionForm action={createLeaveAction} className="mt-4 border-t border-white/[0.055] pt-4">
                <input type="hidden" name="month" value={month} />
                <input type="hidden" name="employeeId" value={employee.id} />
                <SectionHeading title="Record leave" description="Saving immediately regenerates the roster." />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <Field label="Start date"><input name="startDate" type="date" min={days[0]} max={days.at(-1)} defaultValue={selectedDate} required className={controlClassName} /></Field>
                  <Field label="End date"><input name="endDate" type="date" min={days[0]} max={days.at(-1)} defaultValue={selectedDate} required className={controlClassName} /></Field>
                  <Field label="Type"><select name="type" defaultValue="planned_leave" className={controlClassName}><option value="planned_leave">Planned leave</option><option value="comp_off">Comp-off</option></select></Field>
                  <Field label="Status"><select name="status" defaultValue="approved" className={controlClassName}><option value="approved">Approved</option><option value="pending">Pending</option></select></Field>
                  <Field label="Reason" className="sm:col-span-2"><input name="reason" required maxLength={240} placeholder="Reason for leave" className={controlClassName} /></Field>
                </div>
                <div className="mt-3"><SubmitButton>Save leave & regenerate</SubmitButton></div>
              </ActionForm>
            </Card>
          </div>

          <Card>
            <SectionHeading title="Upcoming assignments" description={`${employeeEntries.length} working days in ${month}. Select a roster cell to make a manual change.`} />
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {employeeEntries.slice(0, 12).map((entry) => {
                const brand = brandById.get(entry.brandId ?? "");
                const codes = entry.processIds.map((id) => processById.get(brandProcessById.get(id)?.processId ?? "")?.code).filter(Boolean).join("·");
                return (
                  <div key={entry.id} className="min-w-[118px] rounded-xl border border-white/[0.055] bg-white/[0.015] p-3">
                    <p className="text-[9px] text-[#77816b]">{entry.date.slice(-2)} · {brand?.code}</p>
                    <p className="mt-1 text-[10px] font-medium text-[#c7d2bb]">{codes}</p>
                    <p className="mt-1 text-[8px] text-[#606a55]">{entry.source === "manual" ? "Manual" : "Generated"}</p>
                  </div>
                );
              })}
              {employeeEntries.length === 0 ? <EmptyState title="No working assignments" description="This employee is not scheduled in the current roster." /> : null}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function AvailabilityEditor({
  month,
  employeeId,
  selectedDate,
  days,
  availability,
}: {
  month: string;
  employeeId: string;
  selectedDate: string;
  days: string[];
  availability: RosterWorkspaceData["data"]["availability"];
}) {
  const [date, setDate] = useState(selectedDate);
  const saved = availability.find(
    (item) => item.employeeId === employeeId && item.date === date,
  );

  return (
    <ActionForm action={setAvailabilityAction} className="rounded-xl border border-white/[0.055] bg-white/[0.015] p-3">
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <SectionHeading title="Date availability" description="An unavailable employee is removed during regeneration." />
      <div className="mt-3 grid gap-2 sm:grid-cols-[130px_1fr_auto]">
        <Field label="Date">
          <input
            name="date"
            type="date"
            min={days[0]}
            max={days.at(-1)}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
            className={controlClassName}
          />
        </Field>
        <Field label="Reason" key={`${date}:reason:${saved?.reason ?? ""}`}>
          <input name="reason" defaultValue={saved?.reason ?? "Approved training"} maxLength={240} required className={controlClassName} />
        </Field>
        <label key={`${date}:available:${saved?.available ?? false}`} className="flex h-9 items-center gap-2 text-[9px] text-[#8d9780]">
          <input type="checkbox" name="available" value="available" defaultChecked={saved?.available ?? false} className="size-3.5 accent-[#a7e942]" />
          Available
        </label>
      </div>
      <p className="mt-2 text-[8px] text-[#68725c]">
        {saved ? `Saved: ${saved.available ? "available" : "unavailable"} · ${saved.reason}` : "No saved override for this date."}
      </p>
      <div className="mt-3"><SubmitButton>Save availability</SubmitButton></div>
    </ActionForm>
  );
}
