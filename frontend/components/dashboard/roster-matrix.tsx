"use client";

import { useState } from "react";
import { CalendarOff, Users } from "lucide-react";

import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import { getEmployeeUnavailability } from "@backend/lib/roster-engine";
import { getMonthDays, getWeekday } from "@backend/lib/roster-dates";
import { cn } from "@frontend/lib/utils";

import { Card, EmptyState, SectionHeading, StatusPill, controlClassName } from "./roster-ui";

export type RosterCellSelection = {
  employeeId: string;
  date: string;
};

export function RosterMatrix({
  workspace,
  query,
  onSelectCell,
}: {
  workspace: RosterWorkspaceData;
  query: string;
  onSelectCell: (selection: RosterCellSelection) => void;
}) {
  const [podId, setPodId] = useState("all");
  const { data, entries, month } = workspace;
  const days = getMonthDays(month);
  const normalizedQuery = query.trim().toLowerCase();
  const holidayByDate = new Map(data.holidays.map((holiday) => [holiday.date, holiday.name]));
  const brandById = new Map(data.brands.map((brand) => [brand.id, brand]));
  const processById = new Map(data.processes.map((process) => [process.id, process]));
  const brandProcessById = new Map(data.brandProcesses.map((item) => [item.id, item]));
  const podById = new Map(data.pods.map((pod) => [pod.id, pod]));
  const entryByEmployeeDate = new Map(
    entries.map((entry) => [`${entry.employeeId}:${entry.date}`, entry]),
  );

  const employees = data.employees.filter((employee) => {
    if (podId !== "all" && employee.podId !== podId) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const allocationText = data.allocations
      .filter((allocation) => allocation.active && allocation.employeeId === employee.id)
      .map((allocation) => {
        const brandProcess = brandProcessById.get(allocation.brandProcessId);
        const brand = brandById.get(brandProcess?.brandId ?? "");
        const process = processById.get(brandProcess?.processId ?? "");
        return `${brand?.name ?? ""} ${brand?.code ?? ""} ${process?.name ?? ""} ${process?.code ?? ""}`;
      })
      .join(" ");

    return [
      employee.name,
      employee.email,
      employee.role,
      podById.get(employee.podId)?.name ?? "",
      allocationText,
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });

  return (
    <Card className="overflow-hidden">
      <SectionHeading
        title="Company roster"
        description="One employee-day, one brand. Multiple processes for that brand are bundled automatically."
        action={
          <label className="flex items-center gap-2">
            <Users className="size-3.5 text-[#6f7864]" aria-hidden="true" />
            <span className="sr-only">Filter roster by pod</span>
            <select
              value={podId}
              onChange={(event) => setPodId(event.target.value)}
              className={cn(controlClassName, "w-auto min-w-[140px]")}
            >
              <option value="all">All pods · {data.employees.length}</option>
              {data.pods.map((pod) => (
                <option key={pod.id} value={pod.id}>
                  {pod.name} · {data.employees.filter((employee) => employee.podId === pod.id).length}
                </option>
              ))}
            </select>
          </label>
        }
      />

      <div className="mt-4 max-h-[650px] overflow-auto rounded-xl border border-white/[0.055]">
        <table className="w-full min-w-max border-collapse text-left">
          <caption className="sr-only">
            Monthly employee roster. Select any employee and day cell to edit the assignment.
          </caption>
          <thead className="sticky top-0 z-20 bg-[#171b16]">
            <tr>
              <th className="sticky left-0 z-30 w-[220px] min-w-[220px] border-b border-r border-white/[0.065] bg-[#171b16] px-3 py-2.5 text-[8px] font-medium uppercase tracking-[0.12em] text-[#6e7862]">
                Employee · {employees.length}
              </th>
              {days.map((date) => {
                const holiday = holidayByDate.get(date);
                const weekday = getWeekday(date);
                return (
                  <th
                    key={date}
                    className={cn(
                      "w-[46px] min-w-[46px] border-b border-r border-white/[0.045] px-1 py-2 text-center last:border-r-0",
                      holiday && "bg-[#d6a54b]/[0.055]",
                    )}
                  >
                    <span className={cn("block text-[8px] uppercase", holiday ? "text-[#d6b777]" : "text-[#5f6954]")}>
                      {weekday.slice(0, 1)}
                    </span>
                    <span className="mt-0.5 block text-[10px] font-medium text-[#b9c2ad]">{date.slice(-2)}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {employees.map((employee) => {
              const pod = podById.get(employee.podId);
              return (
                <tr key={employee.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 border-b border-r border-white/[0.055] bg-[#121512] px-3 py-2 group-hover:bg-[#161a14]">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[#9ac545]/15 bg-[#9ac545]/[0.07] text-[8px] font-semibold text-[#c5e59a]">
                        {employee.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-medium text-[#dbe2d1]">{employee.name}</p>
                        <p className="mt-0.5 truncate text-[8px] text-[#69735d]">{pod?.name} · Off {employee.weeklyOff}</p>
                      </div>
                    </div>
                  </th>
                  {days.map((date) => {
                    const entry = entryByEmployeeDate.get(`${employee.id}:${date}`);
                    const unavailable = entry?.status === "working"
                      ? null
                      : getEmployeeUnavailability(data, employee.id, date);
                    const brand = brandById.get(entry?.brandId ?? "");
                    const processCodes = (entry?.processIds ?? [])
                      .map((id) => {
                        const brandProcess = brandProcessById.get(id);
                        return processById.get(brandProcess?.processId ?? "")?.code;
                      })
                      .filter(Boolean)
                      .join("·");
                    const holiday = holidayByDate.get(date);
                    const label = entry?.status === "working"
                      ? `${employee.name}, ${date}: ${brand?.name ?? "Working"}, ${processCodes}`
                      : entry?.status === "off"
                        ? `${employee.name}, ${date}: manual day off`
                        : unavailable
                          ? `${employee.name}, ${date}: ${unavailable.reason}`
                          : `${employee.name}, ${date}: not scheduled`;

                    return (
                      <td
                        key={date}
                        className={cn(
                          "border-b border-r border-white/[0.04] p-0.5 last:border-r-0",
                          holiday && "bg-[#d6a54b]/[0.025]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectCell({ employeeId: employee.id, date })}
                          title={label}
                          aria-label={label}
                          className={cn(
                            "flex h-[38px] w-[43px] flex-col items-center justify-center rounded-md px-0.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#a7e942]",
                            entry?.status === "working"
                              ? "bg-[#8fbf3e]/[0.09] text-[#c1e693] hover:bg-[#8fbf3e]/[0.16]"
                              : entry?.status === "off"
                                ? "bg-[#d6a54b]/[0.055] text-[#bca473] hover:bg-[#d6a54b]/[0.1]"
                                : unavailable
                                  ? "text-[#8f795a] hover:bg-white/[0.025]"
                                  : "text-[#3f4838] hover:bg-white/[0.025] hover:text-[#6d775f]",
                            entry?.source === "manual" && entry.status === "working" && "ring-1 ring-inset ring-[#d6a54b]/30",
                          )}
                        >
                          {entry?.status === "working" ? (
                            <>
                              <span className="text-[8px] font-semibold leading-none">{brand?.code}</span>
                              <span className="mt-1 max-w-full truncate text-[6px] leading-none text-[#8fac6c]">{processCodes}</span>
                            </>
                          ) : entry?.status === "off" ? (
                            <span className="text-[7px] font-medium">Off</span>
                          ) : unavailable ? (
                            <CalendarOff className="size-3" aria-hidden="true" />
                          ) : (
                            <span className="text-[10px] leading-none">·</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {employees.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No employees match this view" description="Clear the search or choose a different pod." />
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[8px] text-[#68725c]">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-[#8fbf3e]/20" />Working</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-[#d6a54b]/10" />Manual off</span>
        <span className="flex items-center gap-1.5"><CalendarOff className="size-3" />Approved leave or unavailable</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm ring-1 ring-[#d6a54b]/40" />Manual assignment</span>
        {days.some((date) => holidayByDate.has(date)) ? (
          <StatusPill tone="amber">Holiday columns are highlighted</StatusPill>
        ) : null}
      </div>
    </Card>
  );
}
