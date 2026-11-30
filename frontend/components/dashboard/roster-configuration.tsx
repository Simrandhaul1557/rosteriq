"use client";

import { CalendarDays, Plus, Trash2, UserPlus } from "lucide-react";

import {
  createAllocationAction,
  createEmployeeAction,
  createHolidayAction,
  deleteAllocationAction,
  deleteHolidayAction,
  updateRuleAction,
} from "@backend/actions/dashboard";
import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import { getMonthDays } from "@backend/lib/roster-dates";
import { WEEKDAYS } from "@backend/lib/roster-types";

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

export function ConfigurationView({
  workspace,
  query,
}: {
  workspace: RosterWorkspaceData;
  query: string;
}) {
  const { data, month } = workspace;
  const normalizedQuery = query.trim().toLowerCase();
  const brandById = new Map(data.brands.map((brand) => [brand.id, brand]));
  const processById = new Map(data.processes.map((process) => [process.id, process]));
  const employeeById = new Map(data.employees.map((employee) => [employee.id, employee]));
  const brandProcessById = new Map(data.brandProcesses.map((item) => [item.id, item]));
  const days = getMonthDays(month);
  const holidays = data.holidays.filter((holiday) => holiday.date.startsWith(month));

  const rules = data.brandProcesses.filter((brandProcess) => {
    const brand = brandById.get(brandProcess.brandId);
    const process = processById.get(brandProcess.processId);
    return `${brand?.name} ${brand?.code} ${process?.name} ${process?.code}`.toLowerCase().includes(normalizedQuery);
  });
  const allocations = data.allocations.filter((allocation) => {
    const employee = employeeById.get(allocation.employeeId);
    const brandProcess = brandProcessById.get(allocation.brandProcessId);
    const brand = brandById.get(brandProcess?.brandId ?? "");
    const process = processById.get(brandProcess?.processId ?? "");
    return `${employee?.name} ${brand?.name} ${process?.code}`.toLowerCase().includes(normalizedQuery);
  });

  return (
    <div className="space-y-4">
      <Card>
        <SectionHeading
          title="Brand-process rules"
          description="Change an operating calendar or minimum staffing level. Saving regenerates the selected roster and invalidates other published months."
          action={<StatusPill tone="green">{data.brandProcesses.length} configured rules</StatusPill>}
        />
        <div className="mt-4 max-h-[520px] overflow-auto rounded-xl border border-white/[0.055]">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-[#171b16]">
              <tr className="border-b border-white/[0.06] text-[8px] uppercase tracking-[0.12em] text-[#66705a]">
                <th className="px-3 py-3 font-medium">Brand / process</th>
                <th className="px-3 py-3 font-medium">Operating calendar</th>
                <th className="px-3 py-3 font-medium">Minimum staff</th>
                <th className="px-3 py-3 text-right font-medium">Update</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((brandProcess) => {
                const brand = brandById.get(brandProcess.brandId);
                const process = processById.get(brandProcess.processId);
                return (
                  <tr key={brandProcess.id} className="border-b border-white/[0.045] last:border-0">
                    <th scope="row" className="px-3 py-2.5">
                      <p className="text-[10px] font-medium text-[#d6ddcd]">{brand?.name} · {process?.code}</p>
                      <p className="mt-0.5 text-[8px] text-[#68725c]">{process?.name} · {brandProcess.shift}</p>
                    </th>
                    <td className="px-3 py-2.5">
                      <ActionForm action={updateRuleAction} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="month" value={month} />
                        <input type="hidden" name="brandProcessId" value={brandProcess.id} />
                        <select key={brandProcess.calendarRule} name="calendarRule" defaultValue={brandProcess.calendarRule} className={cnWidth("w-[190px]")}>
                          <option value="all_days">All days</option>
                          <option value="except_holidays">Except holidays</option>
                          <option value="off_sundays_holidays">Off Sundays & holidays</option>
                        </select>
                        <input key={brandProcess.minStaff} name="minStaff" type="number" min={1} max={10} defaultValue={brandProcess.minStaff} aria-label={`Minimum staff for ${brand?.name} ${process?.code}`} className={cnWidth("w-[68px]")} />
                        <SubmitButton>Save</SubmitButton>
                      </ActionForm>
                    </td>
                    <td className="px-3 py-2.5 text-[9px] text-[#77816b]">{brandProcess.minStaff} required</td>
                    <td className="px-3 py-2.5 text-right text-[8px] text-[#5f6954]">Regenerates roster</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rules.length === 0 ? <EmptyState title="No rules match this search" description="Try a brand, process name, or process code." /> : null}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <SectionHeading title="Add an allocation" description="Allocations define which brands and processes an employee can cover." />
          <ActionForm action={createAllocationAction} className="mt-4 space-y-3">
            <input type="hidden" name="month" value={month} />
            <Field label="Employee">
              <select name="employeeId" required defaultValue="" className={controlClassName}>
                <option value="" disabled>Select employee</option>
                {data.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
              </select>
            </Field>
            <Field label="Brand process">
              <select name="brandProcessId" required defaultValue="" className={controlClassName}>
                <option value="" disabled>Select brand process</option>
                {data.brandProcesses.map((brandProcess) => (
                  <option key={brandProcess.id} value={brandProcess.id}>{brandById.get(brandProcess.brandId)?.name} · {processById.get(brandProcess.processId)?.code}</option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-[10px] text-[#9aa48c]">
              <input type="checkbox" name="isPrimary" value="on" className="size-3.5 accent-[#a7e942]" />
              Mark as a primary resource
            </label>
            <SubmitButton><Plus className="size-3.5" />Add allocation</SubmitButton>
          </ActionForm>
          <p className="mt-3 rounded-lg border border-[#d6a54b]/10 bg-[#d6a54b]/[0.035] p-3 text-[9px] leading-4 text-[#a9946c]">
            To resolve Harbor Goods&apos; NDR gap, allocate an available employee to Harbor Goods · NDR. Saving regenerates the roster and recalculates coverage.
          </p>
        </Card>

        <Card>
          <SectionHeading title="Add an employee" description="New employees still need at least one allocation before they can be scheduled." />
          <ActionForm action={createEmployeeAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Full name"><input name="name" required minLength={2} maxLength={80} className={controlClassName} /></Field>
            <Field label="Email"><input name="email" type="email" required maxLength={254} className={controlClassName} /></Field>
            <Field label="Role"><input name="role" required minLength={2} maxLength={100} defaultValue="Customer Support Specialist" className={controlClassName} /></Field>
            <Field label="Pod"><select name="podId" required defaultValue="" className={controlClassName}><option value="" disabled>Select pod</option>{data.pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select></Field>
            <Field label="Weekly off"><select name="weeklyOff" defaultValue="Sun" className={controlClassName}>{WEEKDAYS.map((weekday) => <option key={weekday} value={weekday}>{weekday}</option>)}</select></Field>
            <Field label="Preferred shift"><input name="preferredShift" required defaultValue="09:00-17:00" placeholder="09:00-17:00" className={controlClassName} /></Field>
            <div className="sm:col-span-2"><SubmitButton><UserPlus className="size-3.5" />Add employee</SubmitButton></div>
          </ActionForm>
        </Card>
      </div>

      <Card>
        <SectionHeading title="Current allocations" description={`${allocations.length} matching allocations. Removing one immediately regenerates the roster.`} />
        <div className="mt-4 max-h-[420px] overflow-auto rounded-xl border border-white/[0.055]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-[#171b16]">
              <tr className="border-b border-white/[0.06] text-[8px] uppercase tracking-[0.12em] text-[#66705a]">
                <th className="px-3 py-3 font-medium">Employee</th><th className="px-3 py-3 font-medium">Brand</th><th className="px-3 py-3 font-medium">Process</th><th className="px-3 py-3 font-medium">Type</th><th className="px-3 py-3 text-right font-medium">Remove</th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((allocation) => {
                const employee = employeeById.get(allocation.employeeId);
                const brandProcess = brandProcessById.get(allocation.brandProcessId);
                const brand = brandById.get(brandProcess?.brandId ?? "");
                const process = processById.get(brandProcess?.processId ?? "");
                return (
                  <tr key={allocation.id} className="border-b border-white/[0.045] last:border-0">
                    <td className="px-3 py-2.5 text-[10px] text-[#d1dac6]">{employee?.name}</td>
                    <td className="px-3 py-2.5 text-[9px] text-[#8c977e]">{brand?.name}</td>
                    <td className="px-3 py-2.5 text-[9px] text-[#8c977e]">{process?.code}</td>
                    <td className="px-3 py-2.5"><StatusPill tone={allocation.isPrimary ? "green" : "muted"}>{allocation.isPrimary ? "Primary" : "Relief"}</StatusPill></td>
                    <td className="px-3 py-2.5 text-right">
                      <ActionForm action={deleteAllocationAction}>
                        <input type="hidden" name="month" value={month} /><input type="hidden" name="allocationId" value={allocation.id} />
                        <button type="submit" aria-label={`Remove ${employee?.name} allocation`} className="inline-grid size-7 place-items-center rounded-md text-[#727d65] hover:bg-[#ff8175]/[0.06] hover:text-[#e7a29b]"><Trash2 className="size-3.5" /></button>
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {allocations.length === 0 ? <EmptyState title="No allocations match" description="Clear the search or add a new allocation." /> : null}
      </Card>

      <Card>
        <SectionHeading
          title="Public holidays"
          description="Add or remove company holidays. Each change regenerates the selected month and closes processes whose calendars exclude holidays."
          action={<CalendarDays className="size-4 text-[#8da64f]" />}
        />
        <ActionForm action={createHolidayAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="month" value={month} />
          <Field label="Holiday date">
            <input name="date" type="date" min={days[0]} max={days.at(-1)} required className={controlClassName} />
          </Field>
          <Field label="Holiday name">
            <input name="name" required minLength={2} maxLength={100} placeholder="Company holiday" className={controlClassName} />
          </Field>
          <SubmitButton><Plus className="size-3.5" />Add holiday</SubmitButton>
        </ActionForm>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {holidays.map((holiday) => (
            <div key={holiday.id} className="flex items-center gap-3 rounded-xl border border-white/[0.055] bg-white/[0.015] p-3">
              <CalendarDays className="size-4 shrink-0 text-[#d6a54b]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-medium text-[#d4dccb]">{holiday.name}</p>
                <p className="mt-0.5 text-[9px] text-[#6f7963]">{holiday.date}</p>
              </div>
              <ActionForm action={deleteHolidayAction}>
                <input type="hidden" name="month" value={month} />
                <input type="hidden" name="holidayId" value={holiday.id} />
                <button type="submit" aria-label={`Remove ${holiday.name}`} className="inline-grid size-7 shrink-0 place-items-center rounded-md text-[#727d65] hover:bg-[#ff8175]/[0.06] hover:text-[#e7a29b]">
                  <Trash2 className="size-3.5" />
                </button>
              </ActionForm>
            </div>
          ))}
          {holidays.length === 0 ? <p className="text-[10px] text-[#6f7963]">No holidays are configured for this month.</p> : null}
        </div>
      </Card>
    </div>
  );
}

function cnWidth(width: string) {
  return `${controlClassName} ${width}`;
}
