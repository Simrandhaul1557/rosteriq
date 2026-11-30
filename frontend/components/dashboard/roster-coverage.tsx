"use client";

import { CalendarDays, CheckCircle2, ShieldAlert } from "lucide-react";

import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import { getEntryCoveredProcessIds, getOperatingBrandProcesses } from "@backend/lib/roster-engine";
import { formatDate, getMonthDays } from "@backend/lib/roster-dates";
import { cn } from "@frontend/lib/utils";

import { Card, EmptyState, SectionHeading, StatusPill } from "./roster-ui";

export function CoverageView({
  workspace,
  selectedDate,
  query,
}: {
  workspace: RosterWorkspaceData;
  selectedDate: string;
  query: string;
}) {
  const { data, entries, month } = workspace;
  const normalizedQuery = query.trim().toLowerCase();
  const brands = data.brands.filter((brand) =>
    `${brand.name} ${brand.code}`.toLowerCase().includes(normalizedQuery),
  );
  const days = getMonthDays(month);
  const coveredByEntry = new Map(
    entries.map((entry) => [entry.id, getEntryCoveredProcessIds(data, entry)]),
  );

  const processSummaries = data.processes.map((process) => {
    let required = 0;
    let assigned = 0;
    for (const date of days) {
      for (const brandProcess of data.brandProcesses.filter((item) => item.processId === process.id)) {
        if (!getOperatingBrandProcesses(data, brandProcess.brandId, date).some((item) => item.id === brandProcess.id)) {
          continue;
        }
        required += brandProcess.minStaff;
        const actual = entries.filter(
          (entry) => entry.date === date && entry.status === "working" && coveredByEntry.get(entry.id)?.includes(brandProcess.id),
        ).length;
        assigned += Math.min(actual, brandProcess.minStaff);
      }
    }
    return { process, required, assigned, missing: required - assigned };
  });

  return (
    <div className="space-y-4">
      <Card>
        <SectionHeading
          title="Brand coverage"
          description={`${formatDate(selectedDate)} · Actual staff against each operating process minimum.`}
          action={<StatusPill tone={selectedDate && workspace.conflicts.some((conflict) => conflict.date === selectedDate && conflict.severity === "error") ? "red" : "green"}>{selectedDate && workspace.conflicts.some((conflict) => conflict.date === selectedDate && conflict.severity === "error") ? "Coverage issue" : "Rules checked"}</StatusPill>}
        />

        <div className="mt-4 overflow-x-auto rounded-xl border border-white/[0.055]">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.065] bg-white/[0.015] text-[8px] uppercase tracking-[0.12em] text-[#66705a]">
                <th className="px-3 py-3 font-medium">Brand</th>
                {data.processes.map((process) => (
                  <th key={process.id} className="px-3 py-3 text-center font-medium">{process.code}</th>
                ))}
                <th className="px-3 py-3 text-right font-medium">Day status</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((brand) => {
                const operating = getOperatingBrandProcesses(data, brand.id, selectedDate);
                const hasGap = operating.some((brandProcess) => {
                  const actual = entries.filter(
                    (entry) => entry.date === selectedDate && entry.status === "working" && coveredByEntry.get(entry.id)?.includes(brandProcess.id),
                  ).length;
                  return actual < brandProcess.minStaff;
                });
                return (
                  <tr key={brand.id} className="border-b border-white/[0.045] last:border-0">
                    <th scope="row" className="px-3 py-3">
                      <p className="text-[11px] font-medium text-[#dce3d2]">{brand.name}</p>
                      <p className="mt-0.5 text-[8px] text-[#69735d]">{brand.code} · {data.brandProcesses.filter((item) => item.brandId === brand.id).length} processes</p>
                    </th>
                    {data.processes.map((process) => {
                      const brandProcess = operating.find((item) => item.processId === process.id);
                      if (!brandProcess) {
                        return (
                          <td key={process.id} className="px-3 py-3 text-center text-[9px] text-[#454e3e]">Off</td>
                        );
                      }
                      const actual = entries.filter(
                        (entry) => entry.date === selectedDate && entry.status === "working" && coveredByEntry.get(entry.id)?.includes(brandProcess.id),
                      ).length;
                      const met = actual >= brandProcess.minStaff;
                      return (
                        <td key={process.id} className="px-3 py-3 text-center">
                          <span className={cn("inline-flex min-w-[42px] items-center justify-center rounded-md border px-2 py-1 text-[9px] font-medium", met ? "border-[#8fbf3e]/15 bg-[#8fbf3e]/[0.07] text-[#b9d993]" : "border-[#ff8175]/15 bg-[#ff8175]/[0.05] text-[#e7a29b]")}>
                            {actual}/{brandProcess.minStaff}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 text-right">
                      <StatusPill tone={hasGap ? "red" : operating.length === 0 ? "muted" : "green"}>
                        {hasGap ? "Gap" : operating.length === 0 ? "Closed" : "Covered"}
                      </StatusPill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {brands.length === 0 ? <EmptyState title="No brands match this search" description="Try a brand name or code." /> : null}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {processSummaries.map(({ process, required, assigned, missing }) => (
          <Card key={process.id}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-[#dce3d2]">{process.name}</p>
                <p className="mt-1 text-[9px] text-[#6d775f]">{process.code} · Monthly process coverage</p>
              </div>
              {missing === 0 ? <CheckCircle2 className="size-4 text-[#9bc943]" /> : <ShieldAlert className="size-4 text-[#d6a54b]" />}
            </div>
            <p className="mt-4 text-[30px] font-medium leading-none tracking-[-0.055em] text-[#c1e693]">{assigned}<span className="text-[14px] text-[#68725c]">/{required}</span></p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.055]">
              <div className="h-full rounded-full bg-gradient-to-r from-[#6e9d2c] to-[#c6ff42]" style={{ width: `${required ? Math.round((assigned / required) * 100) : 100}%` }} />
            </div>
            <p className="mt-2 text-[8px] text-[#68725c]">{missing} uncovered process-days</p>
          </Card>
        ))}
      </div>

      <Card>
        <SectionHeading title="Operating calendars" description="Holidays close every process except those explicitly configured for all days." />
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(["all_days", "except_holidays", "off_sundays_holidays"] as const).map((rule) => (
            <div key={rule} className="rounded-xl border border-white/[0.055] bg-white/[0.015] p-3">
              <div className="flex items-center gap-2 text-[#cbd4c0]"><CalendarDays className="size-3.5 text-[#8da64f]" /><p className="text-[10px] font-medium">{rule.replaceAll("_", " ")}</p></div>
              <p className="mt-2 text-[9px] leading-4 text-[#6f7963]">{rule === "all_days" ? "Operates every day, including Sundays and public holidays." : rule === "except_holidays" ? "Operates Sundays but closes on configured public holidays." : "Closes on Sundays and configured public holidays."}</p>
              <p className="mt-2 text-[8px] text-[#59634f]">{data.brandProcesses.filter((item) => item.calendarRule === rule).length} brand processes</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
