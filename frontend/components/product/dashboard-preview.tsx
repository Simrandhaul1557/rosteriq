import Link from "next/link";
import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  GitMerge,
  LayoutDashboard,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Logo } from "@frontend/components/brand/logo";
import { getMonthDays, getWeekday } from "@backend/lib/roster-dates";
import { generateRoster, getRosterSummary, isProcessOperating } from "@backend/lib/roster-engine";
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
import type { BrandProcess, RosterEntry } from "@backend/lib/roster-types";
import { cn } from "@frontend/lib/utils";

type DashboardPreviewProps = {
  variant?: "hero" | "full";
  className?: string;
};

const PREVIEW_MONTH = "2026-11";
const previewData = {
  pods: seedPods,
  employees: seedEmployees,
  brands: seedBrands,
  processes: seedProcesses,
  brandProcesses: seedBrandProcesses,
  allocations: seedAllocations,
  holidays: seedHolidays(PREVIEW_MONTH),
  leaves: seedLeaves(PREVIEW_MONTH),
  availability: seedAvailability(PREVIEW_MONTH),
};
const previewRoster = generateRoster(previewData, PREVIEW_MONTH);
const previewSummary = getRosterSummary(previewData, PREVIEW_MONTH, previewRoster.entries);
const previewCoveragePercent = ((previewSummary.assigned / previewSummary.required) * 100).toFixed(1);
const previewBrand = seedBrands.find((brand) => brand.code === "HBG") ?? seedBrands[0];
const previewBrandProcesses = seedBrandProcesses.filter(
  (brandProcess) => brandProcess.brandId === previewBrand.id,
);
const previewDates = getMonthDays(PREVIEW_MONTH).slice(9, 16);
const holidayDates = new Set(previewData.holidays.map((holiday) => holiday.date));
const employeeMap = new Map(seedEmployees.map((employee) => [employee.id, employee]));
const podMap = new Map(seedPods.map((pod) => [pod.id, pod.name]));
const processMap = new Map(seedProcesses.map((process) => [process.id, process]));
const previewAssignments = previewRoster.entries
  .filter(
    (entry) =>
      entry.date === "2026-11-12" &&
      entry.status === "working" &&
      entry.brandId === previewBrand.id,
  )
  .slice(0, 3);
const doubleBookings = previewRoster.conflicts.filter(
  (conflict) => conflict.type === "double_booking",
).length;

const sidebarItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Roster", icon: CalendarDays, active: true },
  { label: "Coverage", icon: ShieldCheck },
  { label: "People", icon: Users },
  { label: "Configuration", icon: Settings2 },
];

const metrics = [
  {
    label: "Employees",
    value: String(seedEmployees.length),
    change: `Across ${seedPods.length} pods`,
    icon: Users,
    color: "text-primary",
  },
  {
    label: "Brands",
    value: String(seedBrands.length),
    change: `${seedBrandProcesses.length} process rules`,
    icon: GitMerge,
    color: "text-primary",
  },
  {
    label: "Staffed coverage",
    value: `${previewCoveragePercent}%`,
    change: `${previewSummary.assigned} / ${previewSummary.required} required`,
    icon: ShieldCheck,
    color: "text-primary",
  },
  {
    label: "Blocking issues",
    value: String(previewSummary.errors).padStart(2, "0"),
    change: "Publish requires review",
    icon: ShieldAlert,
    color: "text-[#e6b65f]",
  },
] as const;

function coverageState(brandProcess: BrandProcess, date: string) {
  if (!isProcessOperating(brandProcess, date, holidayDates)) {
    return { state: "closed" as const, actual: 0, required: brandProcess.minStaff };
  }

  const actual = previewRoster.entries.filter(
    (entry) =>
      entry.date === date &&
      entry.status === "working" &&
      entry.brandId === previewBrand.id &&
      entry.processIds.includes(brandProcess.id),
  ).length;

  return {
    state: actual >= brandProcess.minStaff ? ("covered" as const) : ("gap" as const),
    actual,
    required: brandProcess.minStaff,
  };
}

function assignmentProcesses(entry: RosterEntry) {
  return entry.processIds
    .map((processId) => processMap.get(processId)?.code ?? processId)
    .join(" · ");
}

export function DashboardPreview({ variant = "hero", className }: DashboardPreviewProps) {
  const isFull = variant === "full";

  return (
    <figure className={cn("dashboard-shadow overflow-hidden rounded-[20px] border border-white/10 bg-[#0b0e0a]", className)}>
      <figcaption className="sr-only">
        Product preview computed from RosterIQ&apos;s included sample dataset and deterministic scheduler. The preview is read-only.
      </figcaption>
      <div className="overflow-x-auto scrollbar-subtle">
        <div className="min-w-[920px]">
          <div className="flex min-h-[570px]">
            <aside className="flex w-[184px] shrink-0 flex-col border-r border-white/[0.065] bg-[#0d100b] p-3.5">
              <div className="px-2 py-2">
                <Logo compact href="/" />
              </div>
              <div className="mt-5 px-3 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#6f7768]">
                Workspace
              </div>
              <div className="mt-2 space-y-1">
                {sidebarItems.map((item) => (
                  <div
                    key={item.label}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[10px] font-medium",
                      item.active
                        ? "bg-[#202719] text-[#e9f7d2]"
                        : "text-[#8e9686]",
                    )}
                  >
                    <item.icon className={cn("size-3.5", item.active && "text-primary")} strokeWidth={1.7} />
                    {item.label}
                  </div>
                ))}
              </div>
              <div className="mt-3 px-3 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#6f7768]">
                Manage
              </div>
              <div className="mt-2 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[10px] font-medium text-[#8e9686]">
                <Settings2 className="size-3.5" strokeWidth={1.7} />
                Rules & allocations
              </div>
              <div className="mt-auto rounded-lg border border-white/[0.065] bg-white/[0.018] p-3">
                <div className="flex items-center gap-2">
                  <div className="grid size-7 place-items-center rounded-full bg-[#28321e] text-[9px] font-semibold text-[#dfffab]">
                    MC
                  </div>
                  <div>
                    <p className="text-[9px] font-medium text-[#e6eadf]">Maya Chen</p>
                    <p className="text-[8px] text-[#78816f]">Pod Lead · Aurora</p>
                  </div>
                </div>
              </div>
            </aside>

            <div className="min-w-0 flex-1">
              <div className="flex h-12 items-center justify-between border-b border-white/[0.065] px-5">
                <div className="flex items-center gap-2 text-[9px] text-[#78816f]">
                  <span>Workspace</span>
                  <span>/</span>
                  <span className="text-[#cdd3c5]">Roster</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full border border-[#657d36]/40 bg-[#1b2611] px-2.5 py-1 text-[8px] font-medium text-[#c8ec8a]">
                    Sample dataset · Draft
                  </span>
                  <Link href="/#how-it-works" aria-label="Learn how RosterIQ works" className="text-[#727b69] transition-colors hover:text-primary">
                    <CircleHelp className="size-3.5" />
                  </Link>
                  <div className="grid size-6 place-items-center rounded-full bg-[#28321e] text-[8px] font-semibold text-[#dfffab]">
                    MC
                  </div>
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-end justify-between">
                  <div>
                    <h3 className="text-[17px] font-medium tracking-[-0.035em] text-[#f0f3ea]">Monthly roster workspace</h3>
                    <p className="mt-1 text-[9px] text-[#7f8876]">A real draft from the included workforce, brand, and process rules.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 items-center gap-2 rounded-md border border-white/[0.075] bg-white/[0.02] px-2.5 text-[8px] text-[#a8b09f]">
                      <CalendarDays className="size-3" />
                      November 2026
                      <ChevronDown className="size-3" />
                    </span>
                    <Link href="/register" className="flex h-7 items-center gap-1.5 rounded-md bg-primary px-3 text-[8px] font-semibold text-primary-foreground transition-colors hover:bg-[#d3ff75]">
                      <Sparkles className="size-3" />
                      Open workspace
                    </Link>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-4 gap-3">
                  {metrics.map((metric) => (
                    <div key={metric.label} className="rounded-lg border border-white/[0.07] bg-[#11150e] p-3.5">
                      <div className="flex items-center justify-between">
                        <dt className="text-[8px] font-medium uppercase tracking-[0.09em] text-[#8e9784]">{metric.label}</dt>
                        <metric.icon className={cn("size-3.5", metric.color)} strokeWidth={1.7} />
                      </div>
                      <dd className="mt-2.5 text-[26px] font-medium leading-none tracking-[-0.055em] text-[#f1f4eb]">{metric.value}</dd>
                      <div className="mt-3 text-[8px] text-[#78816f]">{metric.change}</div>
                    </div>
                  ))}
                </dl>

                <div className="mt-3 grid grid-cols-[1.45fr_0.8fr] gap-3">
                  <div className="rounded-lg border border-white/[0.07] bg-[#11150e] p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-[10px] font-medium text-[#e7ebdf]">Brand-process coverage</h4>
                        <p className="mt-0.5 text-[8px] text-[#77816d]">Harbor Goods · 10–16 November</p>
                      </div>
                      <span className="rounded-md border border-white/[0.07] px-2 py-1 text-[8px] text-[#a1aa97]">Actual / minimum</span>
                    </div>
                    <div className="mt-3 grid grid-cols-[44px_repeat(7,1fr)] gap-1.5">
                      <span />
                      {previewDates.map((date) => (
                        <span key={date} className="pb-1 text-center text-[7px] font-medium uppercase tracking-[0.08em] text-[#707a66]">
                          {getWeekday(date)} {Number(date.slice(8))}
                        </span>
                      ))}
                      {previewBrandProcesses.map((brandProcess) => (
                        <div key={brandProcess.id} className="contents">
                          <span className="flex items-center text-[8px] text-[#9ba591]">
                            {processMap.get(brandProcess.processId)?.code}
                          </span>
                          {previewDates.map((date) => {
                            const coverage = coverageState(brandProcess, date);
                            return (
                              <span
                                key={date}
                                title={`${processMap.get(brandProcess.processId)?.name} on ${date}: ${coverage.state}`}
                                className={cn(
                                  "grid h-7 place-items-center rounded-[3px] border text-[7px]",
                                  coverage.state === "covered" && "border-[#94bd3e]/20 bg-[#719629]/65 text-[#e6f4d3]",
                                  coverage.state === "gap" && "border-[#a58742]/25 bg-[#9b7a36]/40 text-[#f0d99f]",
                                  coverage.state === "closed" && "border-white/[0.045] bg-white/[0.02] text-[#59624f]",
                                )}
                              >
                                {coverage.state === "closed" ? "—" : `${coverage.actual}/${coverage.required}`}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center gap-4 text-[7px] text-[#7d8772]">
                      <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-[2px] bg-[#7da733]" />Covered</span>
                      <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-[2px] bg-[#a0833d]" />Gap</span>
                      <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-[2px] bg-[#3b4334]" />Closed</span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.07] bg-[#11150e] p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-[10px] font-medium text-[#e7ebdf]">Roster health</h4>
                        <p className="mt-0.5 text-[8px] text-[#77816d]">Validation summary</p>
                      </div>
                      <ShieldCheck className="size-3.5 text-primary" strokeWidth={1.7} />
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {[
                        ["Operating calendars", "Applied", true],
                        ["Approved leave", "Honored", true],
                        ["Double bookings", String(doubleBookings), doubleBookings === 0],
                        ["Coverage gaps", String(previewSummary.errors), previewSummary.errors === 0],
                        ["Weekly-off warnings", String(previewSummary.warnings), previewSummary.warnings === 0],
                      ].map(([label, status, passed]) => (
                        <div key={String(label)} className="flex items-center justify-between border-b border-white/[0.055] pb-2.5 last:border-0 last:pb-0">
                          <span className="text-[8px] text-[#a0aa94]">{label}</span>
                          <span className={cn("flex items-center gap-1 text-[7px]", passed ? "text-[#bfe982]" : "text-[#e4c274]")}>
                            {passed ? <Check className="size-2.5" /> : <ShieldAlert className="size-2.5" />}
                            {status}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center gap-2 rounded-md bg-[#2a2413] px-2.5 py-2">
                      <div className="size-1.5 shrink-0 rounded-full bg-[#e4c274]" />
                      <p className="text-[7px] leading-3 text-[#d9c28b]">Draft requires review. Blocking coverage issues prevent publication.</p>
                    </div>
                  </div>
                </div>

                {isFull ? (
                  <div className="mt-3 rounded-lg border border-white/[0.07] bg-[#11150e] p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-[10px] font-medium text-[#e7ebdf]">Employee-day assignments</h4>
                        <p className="mt-0.5 text-[8px] text-[#77816d]">Thursday, 12 November</p>
                      </div>
                      <Link href="/register" className="text-[8px] text-primary transition-colors hover:text-[#d3ff75]">Open roster</Link>
                    </div>
                    <div className="mt-3 grid grid-cols-[1.2fr_0.8fr_1fr_0.9fr_0.8fr_0.6fr] gap-3 border-b border-white/[0.06] pb-2 text-[7px] uppercase tracking-[0.08em] text-[#68735e]">
                      <span>Employee</span><span>Pod</span><span>Brand</span><span>Processes</span><span>Source</span><span>Status</span>
                    </div>
                    {previewAssignments.map((entry) => {
                      const employee = employeeMap.get(entry.employeeId);
                      return (
                        <div key={entry.id} className="grid grid-cols-[1.2fr_0.8fr_1fr_0.9fr_0.8fr_0.6fr] items-center gap-3 border-b border-white/[0.05] py-2.5 last:border-0 last:pb-0">
                          <span className="flex items-center gap-2 text-[8px] text-[#d5dccb]">
                            <span className="grid size-5 place-items-center rounded-full bg-[#26311d] text-[6px] text-[#dfffab]">
                              {employee?.name.split(" ").map((part) => part[0]).join("")}
                            </span>
                            {employee?.name}
                          </span>
                          <span className="text-[8px] text-[#8f9b82]">{employee ? podMap.get(employee.podId) : "—"}</span>
                          <span className="text-[8px] text-[#8f9b82]">{previewBrand.code}</span>
                          <span className="text-[8px] text-[#8f9b82]">{assignmentProcesses(entry)}</span>
                          <span className="text-[8px] capitalize text-[#8f9b82]">{entry.source}</span>
                          <span className="w-fit rounded-full bg-[#332b16] px-2 py-0.5 text-[7px] text-[#e4c274]">Draft</span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
