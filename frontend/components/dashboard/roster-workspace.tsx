"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  CircleGauge,
  Clock3,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
  WandSparkles,
} from "lucide-react";

import {
  assignBackupAction,
  generateRosterAction,
  markEmployeeOffAction,
  publishRosterAction,
  selectMonthAction,
} from "@backend/actions/dashboard";
import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import {
  getBackupCandidates,
  getEmployeeBrandProcessIds,
  getEmployeeUnavailability,
} from "@backend/lib/roster-engine";
import { formatDate, formatMonth, getMonthDays } from "@backend/lib/roster-dates";
import type { RosterConflict } from "@backend/lib/roster-types";
import { cn } from "@frontend/lib/utils";

import { ConfigurationView } from "./roster-configuration";
import { CoverageView } from "./roster-coverage";
import { PeopleView } from "./roster-people";
import { RosterMatrix, type RosterCellSelection } from "./roster-matrix";
import {
  ActionForm,
  Card,
  Dialog,
  EmptyState,
  Field,
  SectionHeading,
  StatusPill,
  SubmitButton,
  controlClassName,
} from "./roster-ui";

export type WorkspaceView = "roster" | "coverage" | "people" | "configuration";

const conflictLabels: Record<RosterConflict["type"], string> = {
  coverage_gap: "Coverage gap",
  double_booking: "Double booking",
  preference_violation: "Weekly-off preference",
  leave_conflict: "Leave conflict",
  unavailable_conflict: "Unavailable employee",
  allocation_mismatch: "Allocation mismatch",
  primary_unavailable: "Primary unavailable",
};

export function RosterWorkspace({
  workspace,
  view,
  query,
  onViewChange,
}: {
  workspace: RosterWorkspaceData;
  view: WorkspaceView;
  query: string;
  onViewChange: (view: WorkspaceView) => void;
}) {
  const { month, data, run, entries, conflicts, summary } = workspace;
  const days = useMemo(() => getMonthDays(month), [month]);
  const [selectedDate, setSelectedDate] = useState(() =>
    conflicts.find((conflict) => conflict.severity === "error")?.date ??
    (days.includes(`${month}-12`) ? `${month}-12` : days[0]),
  );
  const [selectedCell, setSelectedCell] = useState<RosterCellSelection | null>(null);
  const [selectedConflict, setSelectedConflict] = useState<RosterConflict | null>(null);
  const [showAllConflicts, setShowAllConflicts] = useState(false);

  const closeCell = useCallback(() => setSelectedCell(null), []);
  const closeConflict = useCallback(() => setSelectedConflict(null), []);
  const openConfiguration = useCallback(() => {
    setSelectedConflict(null);
    onViewChange("configuration");
  }, [onViewChange]);

  const activeEmployees = data.employees.filter((employee) => employee.active).length;
  const pendingLeaves = data.leaves.filter(
    (leave) => leave.status === "pending" && leave.startDate.startsWith(month),
  ).length;
  const exactCoveragePercent = summary.required === 0
    ? 100
    : Math.min(100, (summary.assigned / summary.required) * 100);
  const coverageLabel = summary.assigned < summary.required
    ? exactCoveragePercent.toFixed(1)
    : String(Math.round(exactCoveragePercent));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Roster coverage"
          value={`${coverageLabel}%`}
          detail={`${summary.assigned} of ${summary.required} required process-days`}
          icon={CircleGauge}
          tone={summary.missing > 0 ? "amber" : "green"}
          progress={exactCoveragePercent}
        />
        <MetricCard
          label="Blocking conflicts"
          value={String(summary.errors).padStart(2, "0")}
          detail={`${summary.warnings} warnings · ${summary.missing} uncovered`}
          icon={ShieldAlert}
          tone={summary.errors > 0 ? "red" : "green"}
        />
        <MetricCard
          label="Working assignments"
          value={String(summary.workingDays).padStart(2, "0")}
          detail={`${entries.filter((entry) => entry.source === "manual").length} manually edited`}
          icon={UserCheck}
          tone="green"
        />
        <MetricCard
          label="Available workforce"
          value={String(activeEmployees).padStart(2, "0")}
          detail={`${data.pods.length} pods · ${pendingLeaves} pending leave`}
          icon={Users}
          tone="muted"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <form action={selectMonthAction} className="flex items-end gap-2">
              <Field label="Roster month">
                <input name="month" type="month" defaultValue={month} required className={cn(controlClassName, "w-[150px]")} />
              </Field>
              <button type="submit" className={cn(controlClassName, "w-auto px-3 hover:border-[#9bc943]/30 hover:text-[#dce5d2]")}>Open</button>
            </form>
            <Field label="Focus date">
              <input
                type="date"
                min={days[0]}
                max={days.at(-1)}
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
                className={cn(controlClassName, "w-[150px]")}
              />
            </Field>
            <div className="pb-1">
              <StatusPill tone={run.status === "published" ? "green" : "amber"}>
                {run.status === "published" ? "Published" : "Draft"}
              </StatusPill>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ActionForm action={generateRosterAction} confirmMessage="Regenerate generated assignments using the current rules? Manual overrides will be kept and revalidated.">
              <input type="hidden" name="month" value={month} />
              <SubmitButton className="border border-white/[0.08] bg-white/[0.035] text-[#cbd4c0] hover:bg-white/[0.06]">
                <RefreshCw className="size-3.5" />Regenerate
              </SubmitButton>
            </ActionForm>
            <ActionForm action={publishRosterAction}>
              <input type="hidden" name="month" value={month} />
              <SubmitButton
                disabled={summary.errors > 0 || run.status === "published"}
                title={summary.errors > 0 ? "Resolve all blocking conflicts before publishing" : undefined}
              >
                <Send className="size-3.5" />Publish roster
              </SubmitButton>
            </ActionForm>
          </div>
        </div>
        <p className="mt-3 text-[9px] leading-4 text-[#65705a]">
          {formatMonth(month)} · Generated {new Date(run.generatedAt).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}
          {summary.errors > 0 ? " · Publishing is blocked until every error-severity conflict is resolved." : " · All blocking checks pass."}
        </p>
      </Card>

      <ConflictPanel
        conflicts={conflicts}
        showAll={showAllConflicts}
        onToggleShowAll={() => setShowAllConflicts((value) => !value)}
        onAssignBackup={setSelectedConflict}
        onSelectCell={setSelectedCell}
      />

      {view === "roster" ? <RosterMatrix workspace={workspace} query={query} onSelectCell={setSelectedCell} /> : null}
      {view === "coverage" ? <CoverageView workspace={workspace} selectedDate={selectedDate} query={query} /> : null}
      {view === "people" ? <PeopleView workspace={workspace} selectedDate={selectedDate} query={query} /> : null}
      {view === "configuration" ? <ConfigurationView workspace={workspace} query={query} /> : null}

      <RosterCellDialog
        key={selectedCell ? `cell:${selectedCell.employeeId}:${selectedCell.date}` : "cell:closed"}
        selection={selectedCell}
        workspace={workspace}
        onClose={closeCell}
      />
      <BackupAssignmentDialog
        key={selectedConflict ? `backup:${selectedConflict.id}` : "backup:closed"}
        conflict={selectedConflict}
        workspace={workspace}
        onClose={closeConflict}
        onOpenConfiguration={openConfiguration}
      />
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  progress,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof CircleGauge;
  tone: "green" | "amber" | "red" | "muted";
  progress?: number;
}) {
  return (
    <Card className="min-h-[132px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[9px] font-medium uppercase tracking-[0.12em] text-[#6d775f]">{label}</p>
          <p className={cn("mt-3 text-[36px] font-medium leading-none tracking-[-0.06em]", tone === "red" ? "text-[#ff9b91]" : tone === "amber" ? "text-[#e0bf7d]" : "text-[#c1e693]")}>{value}</p>
        </div>
        <span className={cn("grid size-8 place-items-center rounded-lg border", tone === "red" ? "border-[#ff8175]/10 bg-[#ff8175]/[0.04] text-[#d98d85]" : tone === "amber" ? "border-[#d6a54b]/10 bg-[#d6a54b]/[0.04] text-[#c4a76f]" : "border-[#8fbf3e]/10 bg-[#8fbf3e]/[0.04] text-[#93b35f]")}>
          <Icon className="size-4" strokeWidth={1.6} />
        </span>
      </div>
      {progress !== undefined ? (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.055]"><div className="h-full rounded-full bg-gradient-to-r from-[#6e9d2c] to-[#c6ff42]" style={{ width: `${progress}%` }} /></div>
      ) : null}
      <p className="mt-3 text-[9px] text-[#6b755e]">{detail}</p>
    </Card>
  );
}

function ConflictPanel({
  conflicts,
  showAll,
  onToggleShowAll,
  onAssignBackup,
  onSelectCell,
}: {
  conflicts: RosterConflict[];
  showAll: boolean;
  onToggleShowAll: () => void;
  onAssignBackup: (conflict: RosterConflict) => void;
  onSelectCell: (selection: RosterCellSelection) => void;
}) {
  const visible = showAll ? conflicts : conflicts.slice(0, 4);
  const errorCount = conflicts.filter((conflict) => conflict.severity === "error").length;

  return (
    <Card>
      <SectionHeading
        title="Conflict center"
        description={conflicts.length ? `${errorCount} blocking issues and ${conflicts.length - errorCount} warnings detected from the saved roster.` : "No coverage, availability, or double-booking conflicts were detected."}
        action={<StatusPill tone={errorCount ? "red" : conflicts.length ? "amber" : "green"}>{conflicts.length ? `${conflicts.length} need review` : "All clear"}</StatusPill>}
      />
      {visible.length ? (
        <div className="mt-4 grid gap-2 lg:grid-cols-2">
          {visible.map((conflict) => (
            <div key={conflict.id} className={cn("rounded-xl border p-3", conflict.severity === "error" ? "border-[#ff8175]/10 bg-[#ff8175]/[0.025]" : "border-[#d6a54b]/10 bg-[#d6a54b]/[0.025]")}>
              <div className="flex items-start gap-3">
                {conflict.severity === "error" ? <ShieldAlert className="mt-0.5 size-4 shrink-0 text-[#d98d85]" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#c4a76f]" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[10px] font-medium text-[#d9e0d0]">{conflictLabels[conflict.type]}</p>
                    <span className="text-[8px] text-[#707b63]">{formatDate(conflict.date)}</span>
                  </div>
                  <p className="mt-1 text-[9px] leading-4 text-[#89947b]">{conflict.message}</p>
                  {conflict.suggestions.length ? <p className="mt-1 text-[8px] leading-4 text-[#626d56]">{conflict.suggestions.slice(0, 2).join(" · ")}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {conflict.type === "coverage_gap" && conflict.brandId ? (
                      <button type="button" onClick={() => onAssignBackup(conflict)} className="inline-flex items-center gap-1.5 text-[9px] font-medium text-[#b9d993] hover:text-[#d5f0b5]">Assign backup <ArrowRight className="size-3" /></button>
                    ) : null}
                    {conflict.employeeId ? (
                      <button type="button" onClick={() => onSelectCell({ employeeId: conflict.employeeId!, date: conflict.date })} className="inline-flex items-center gap-1.5 text-[9px] font-medium text-[#98a38a] hover:text-[#d5ddcb]">Edit employee day <ArrowRight className="size-3" /></button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#8fbf3e]/10 bg-[#8fbf3e]/[0.025] p-4">
          <CheckCircle2 className="size-5 text-[#9bc943]" />
          <div><p className="text-[11px] font-medium text-[#cbd8bc]">The saved roster passes all blocking checks</p><p className="mt-1 text-[9px] text-[#6f7b61]">You can publish it, or continue making changes to return it to draft.</p></div>
        </div>
      )}
      {conflicts.length > 4 ? (
        <button type="button" onClick={onToggleShowAll} className="mt-3 inline-flex items-center gap-1.5 text-[9px] font-medium text-[#93a080] hover:text-[#c8d3ba]">{showAll ? "Show fewer" : `View all ${conflicts.length} conflicts`}<ChevronDown className={cn("size-3 transition-transform", showAll && "rotate-180")} /></button>
      ) : null}
    </Card>
  );
}

function RosterCellDialog({
  selection,
  workspace,
  onClose,
}: {
  selection: RosterCellSelection | null;
  workspace: RosterWorkspaceData;
  onClose: () => void;
}) {
  const employee = selection ? workspace.data.employees.find((item) => item.id === selection.employeeId) : undefined;
  const entry = selection
    ? workspace.entries.find((item) => item.employeeId === selection.employeeId && item.date === selection.date)
    : undefined;
  const allocatedBrandIds = employee
    ? [...new Set(workspace.data.allocations.filter((allocation) => {
        if (!allocation.active || allocation.employeeId !== employee.id) return false;
        return workspace.data.brandProcesses.some((brandProcess) => brandProcess.id === allocation.brandProcessId);
      }).map((allocation) => workspace.data.brandProcesses.find((brandProcess) => brandProcess.id === allocation.brandProcessId)?.brandId).filter((id): id is string => Boolean(id)))]
    : [];
  const [brandId, setBrandId] = useState(entry?.brandId ?? allocatedBrandIds[0] ?? "");

  if (!selection || !employee) {
    return null;
  }

  const brand = workspace.data.brands.find((item) => item.id === brandId);
  const processIds = brandId ? getEmployeeBrandProcessIds(workspace.data, employee.id, brandId, selection.date) : [];
  const unavailable = getEmployeeUnavailability(workspace.data, employee.id, selection.date);
  const processById = new Map(workspace.data.processes.map((process) => [process.id, process]));
  const brandProcessById = new Map(workspace.data.brandProcesses.map((item) => [item.id, item]));

  return (
    <Dialog open onClose={onClose} title={`${employee.name} · ${formatDate(selection.date)}`} description="Manual changes are saved to SQLite and immediately revalidated against every roster rule.">
      <input type="hidden" name="month" value={workspace.month} />
      {unavailable ? (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#d6a54b]/15 bg-[#d6a54b]/[0.04] p-3 text-[10px] leading-4 text-[#c6ad7d]"><CalendarOff className="mt-0.5 size-4 shrink-0" />{unavailable.reason} Working assignments will be rejected until availability changes.</div>
      ) : null}

      {entry?.status === "working" ? (
        <div className="mb-4 rounded-xl border border-[#8fbf3e]/10 bg-[#8fbf3e]/[0.025] p-3">
          <p className="text-[8px] uppercase tracking-[0.12em] text-[#6d785f]">Current assignment</p>
          <p className="mt-1 text-[11px] font-medium text-[#cbd8bc]">{workspace.data.brands.find((item) => item.id === entry.brandId)?.name} · {entry.processIds.map((id) => processById.get(brandProcessById.get(id)?.processId ?? "")?.code).filter(Boolean).join(" · ")}</p>
          <p className="mt-1 text-[8px] text-[#68725c]">{entry.source === "manual" ? "Manual assignment" : "Generated assignment"}{entry.note ? ` · ${entry.note}` : ""}</p>
        </div>
      ) : entry?.status === "off" ? (
        <div className="mb-4 rounded-xl border border-[#d6a54b]/10 bg-[#d6a54b]/[0.025] p-3 text-[10px] text-[#c6ad7d]">Manual day off{entry.note ? ` · ${entry.note}` : ""}</div>
      ) : null}

      <ActionForm action={assignBackupAction} className="rounded-xl border border-white/[0.065] p-3">
        <input type="hidden" name="month" value={workspace.month} />
        <input type="hidden" name="employeeId" value={employee.id} />
        <input type="hidden" name="date" value={selection.date} />
        <SectionHeading title="Assign to a brand" description="All operating processes this employee is allocated to will be bundled for the selected brand." />
        {allocatedBrandIds.length ? (
          <>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Field label="Brand"><select name="brandId" value={brandId} onChange={(event) => setBrandId(event.target.value)} required className={controlClassName}>{allocatedBrandIds.map((id) => <option key={id} value={id}>{workspace.data.brands.find((item) => item.id === id)?.name}</option>)}</select></Field>
              <Field label="Note"><input name="note" maxLength={240} placeholder="Optional reason" className={controlClassName} /></Field>
            </div>
            <p className="mt-2 text-[9px] text-[#758168]">{brand?.name}: {processIds.length ? processIds.map((id) => processById.get(brandProcessById.get(id)?.processId ?? "")?.code).filter(Boolean).join(" · ") : "no operating allocated processes on this date"}</p>
            <div className="mt-3"><SubmitButton disabled={!brandId || processIds.length === 0}><CalendarCheck2 className="size-3.5" />Save assignment</SubmitButton></div>
          </>
        ) : (
          <EmptyState title="No brand allocation" description="Add an allocation in Configuration before assigning this employee." />
        )}
      </ActionForm>

      <ActionForm action={markEmployeeOffAction} className="mt-3 rounded-xl border border-white/[0.065] p-3">
        <input type="hidden" name="month" value={workspace.month} />
        <input type="hidden" name="employeeId" value={employee.id} />
        <input type="hidden" name="date" value={selection.date} />
        <SectionHeading title="Mark as day off" description="This removes the working assignment and creates a visible coverage gap where required." />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input name="note" maxLength={240} placeholder="Reason for manual day off" className={cn(controlClassName, "flex-1")} />
          <SubmitButton className="border border-[#d6a54b]/20 bg-[#d6a54b]/10 text-[#d8bc87] hover:bg-[#d6a54b]/15"><CalendarOff className="size-3.5" />Mark off</SubmitButton>
        </div>
      </ActionForm>
    </Dialog>
  );
}

function BackupAssignmentDialog({
  conflict,
  workspace,
  onClose,
  onOpenConfiguration,
}: {
  conflict: RosterConflict | null;
  workspace: RosterWorkspaceData;
  onClose: () => void;
  onOpenConfiguration: () => void;
}) {
  const candidates = useMemo(
    () => conflict?.brandId
      ? getBackupCandidates(workspace.data, workspace.entries, conflict.date, conflict.brandId, conflict.brandProcessId ?? undefined)
      : [],
    [conflict, workspace.data, workspace.entries],
  );
  const [employeeId, setEmployeeId] = useState(candidates[0]?.id ?? "");

  if (!conflict?.brandId) {
    return null;
  }

  const brand = workspace.data.brands.find((item) => item.id === conflict.brandId);
  const brandProcess = workspace.data.brandProcesses.find((item) => item.id === conflict.brandProcessId);
  const process = workspace.data.processes.find((item) => item.id === brandProcess?.processId);
  const podById = new Map(workspace.data.pods.map((pod) => [pod.id, pod]));

  return (
    <Dialog open onClose={onClose} title={`Assign backup · ${brand?.name}`} description={`${formatDate(conflict.date)} · ${process?.name ?? "Brand coverage"}. Only available, allocated employees are offered.`}>
      {candidates.length ? (
        <ActionForm action={assignBackupAction}>
          <input type="hidden" name="month" value={workspace.month} />
          <input type="hidden" name="date" value={conflict.date} />
          <input type="hidden" name="brandId" value={conflict.brandId} />
          {conflict.brandProcessId ? <input type="hidden" name="brandProcessId" value={conflict.brandProcessId} /> : null}
          <Field label="Available backup">
            <select name="employeeId" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} required className={controlClassName}>
              {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · {podById.get(candidate.podId)?.name} · weekly off {candidate.weeklyOff}</option>)}
            </select>
          </Field>
          <Field label="Note" className="mt-3"><input name="note" maxLength={240} placeholder="Coverage reason" className={controlClassName} /></Field>
          <div className="mt-4"><SubmitButton disabled={!employeeId}><WandSparkles className="size-3.5" />Save backup assignment</SubmitButton></div>
        </ActionForm>
      ) : (
        <div>
          <EmptyState title="No allocated backup is available" description="This is a genuine unresolved gap. Add a relief allocation to an available employee, regenerate, then return here to assign coverage." />
          <button type="button" onClick={onOpenConfiguration} className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#a7e942] px-3 text-[10px] font-semibold text-[#11160c]">Open allocation settings <ArrowRight className="size-3.5" /></button>
        </div>
      )}
      <div className="mt-4 flex items-start gap-2 border-t border-white/[0.06] pt-3 text-[9px] leading-4 text-[#68725c]"><Clock3 className="mt-0.5 size-3.5 shrink-0" />Saving recalculates coverage, leave conflicts, double booking, and primary availability immediately.</div>
    </Dialog>
  );
}
