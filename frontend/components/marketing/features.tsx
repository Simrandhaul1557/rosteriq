import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  GitMerge,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { SectionHeading } from "@frontend/components/marketing/section-heading";
import { Stagger, StaggerItem } from "@frontend/components/marketing/reveal";
import { cn } from "@frontend/lib/utils";

const employees = [
  { initials: "MC", name: "Maya Chen", role: "Pod Lead", pod: "Aurora", status: "Active" },
  { initials: "OH", name: "Omar Haddad", role: "Customer Support Specialist", pod: "Aurora", status: "Active" },
  { initials: "PN", name: "Priya Nair", role: "Cart Conversion Specialist", pod: "Aurora", status: "Active" },
];

function GenerationVisual() {
  return (
    <div className="mt-7 rounded-xl border border-white/[0.075] bg-[#0d100b] p-4">
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-3">
        {[
          { label: "Workforce", icon: Users },
          { label: "Rules", icon: GitMerge },
          { label: "Roster", icon: CalendarDays },
        ].map((item, index) => (
          <div key={item.label} className="contents">
            <div className="rounded-lg border border-white/[0.075] bg-white/[0.025] px-3 py-3 text-center">
              <item.icon className="mx-auto size-4 text-[#8c987d]" strokeWidth={1.6} />
              <p className="mt-2 text-[9px] font-medium text-[#b9c2ae]">{item.label}</p>
            </div>
            {index < 2 ? <ArrowRight className="size-3 text-primary/70" aria-hidden="true" /> : null}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between rounded-lg bg-[#1b2412] px-3 py-2.5">
        <span className="flex items-center gap-2 text-[10px] text-[#c8d8b3]"><Sparkles className="size-3 text-primary" />Deterministic draft generated</span>
        <span className="flex items-center gap-1 text-[9px] text-primary"><Check className="size-3" />Ready to validate</span>
      </div>
    </div>
  );
}

function WorkforceVisual() {
  return (
    <div className="mt-7 space-y-2">
      {employees.map((employee) => (
        <div key={employee.name} className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0e110c] px-3 py-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#26321c] text-[8px] font-semibold text-[#dfffab]">{employee.initials}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-medium text-[#dce2d4]">{employee.name}</p>
            <p className="truncate text-[8px] text-[#7f8a73]">{employee.role} · {employee.pod}</p>
          </div>
          <span className="flex items-center gap-1.5 text-[8px] text-[#9cad89]"><span className="size-1 rounded-full bg-primary/80" />{employee.status}</span>
        </div>
      ))}
    </div>
  );
}

function CoverageVisual() {
  const values = ["covered", "covered", "covered", "closed", "covered", "covered", "gap", "covered", "covered", "gap", "covered", "covered", "closed", "covered", "covered", "covered", "covered", "closed", "covered", "covered", "covered"];
  return (
    <div className="mt-7 rounded-xl border border-white/[0.065] bg-[#0e110c] p-4">
      <div className="grid grid-cols-7 gap-1.5">
        {values.map((value, index) => (
          <span key={index} className={cn(
            "h-5 rounded-[3px] border",
            value === "covered" && "border-[#94bd3e]/20 bg-[#719629]/65",
            value === "gap" && "border-[#a58742]/25 bg-[#9b7a36]/40",
            value === "closed" && "border-white/[0.045] bg-white/[0.02]",
          )} />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[8px] text-[#7d8870]"><span>Mon</span><span>Brand × process × day</span><span>Sun</span></div>
    </div>
  );
}

function ConflictVisual() {
  return (
    <div className="mt-7 rounded-xl border border-white/[0.065] bg-[#0e110c] p-4">
      <div className="space-y-2">
        <div className="ml-5 rounded-md border border-[#a3833c]/25 bg-[#a3833c]/10 px-3 py-2 text-[9px] text-[#c5b184]">Same employee · Brand A</div>
        <div className="mr-5 rounded-md border border-[#a3833c]/25 bg-[#a3833c]/10 px-3 py-2 text-[9px] text-[#c5b184]">Same day · Brand B</div>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-[9px] text-[#bed79b]"><ShieldCheck className="size-3.5 text-primary" />Cross-brand double booking caught</div>
    </div>
  );
}

function LeaveVisual() {
  return (
    <div className="mt-7 rounded-xl border border-white/[0.065] bg-[#0e110c] p-3">
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 28 }, (_, index) => {
          const approved = [3, 4, 10, 17, 18, 24].includes(index);
          const pending = index === 20;
          return (
            <span key={index} className={`grid aspect-square place-items-center rounded-[4px] text-[8px] ${approved ? "bg-[#26341a] text-[#d5f5aa]" : pending ? "bg-[#332b16] text-[#e4c274]" : "bg-white/[0.025] text-[#727e65]"}`}>
              {index + 1}
            </span>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-[7px] text-[#7d8772]">
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-[2px] bg-[#7da733]" />Approved</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-[2px] bg-[#a0833d]" />Pending</span>
      </div>
    </div>
  );
}

function AllocationVisual() {
  return (
    <div className="mt-7 space-y-2 rounded-xl border border-white/[0.065] bg-[#0e110c] p-4">
      {[
        ["Primary resource", "Harbor Goods · NDR"],
        ["Minimum staffing", "1 employee"],
        ["Relief allocation", "None configured"],
      ].map(([label, value]) => (
        <div key={label} className="flex items-center justify-between border-b border-white/[0.055] pb-2.5 text-[9px] last:border-0 last:pb-0">
          <span className="text-[#7f8a73]">{label}</span>
          <span className="text-[#c0c9b4]">{value}</span>
        </div>
      ))}
      <div className="flex items-center gap-2 rounded-md bg-[#2a2413] px-2.5 py-2 text-[8px] text-[#d9bd78]">
        <ShieldCheck className="size-3" />Coverage gap surfaced for review
      </div>
    </div>
  );
}

const features = [
  {
    title: "Deterministic Roster Generation",
    description: "Turn allocations, operating calendars, minimum staffing, and availability into a repeatable monthly draft.",
    icon: Sparkles,
    className: "lg:col-span-2",
    visual: <GenerationVisual />,
  },
  {
    title: "Pod & Workforce Management",
    description: "Keep employees, pod leads, weekly-off preferences, and date-specific availability together.",
    icon: Users,
    visual: <WorkforceVisual />,
  },
  {
    title: "Brand-Process Coverage",
    description: "Compare required and assigned staffing for every process, with operating and closed days clearly separated.",
    icon: ChartNoAxesCombined,
    visual: <CoverageVisual />,
  },
  {
    title: "Conflict Detection",
    description: "Catch cross-brand double bookings, approved leave conflicts, explicit unavailability, and staffing gaps.",
    icon: ShieldCheck,
    visual: <ConflictVisual />,
  },
  {
    title: "Leave & Availability",
    description: "Record planned leave, comp-offs, and unavailable dates, then regenerate against the updated inputs.",
    icon: CalendarDays,
    visual: <LeaveVisual />,
  },
  {
    title: "Allocation & Rule Management",
    description: "Manage primary and relief resources, edit process calendars, and adjust minimum staffing with regeneration.",
    icon: GitMerge,
    className: "lg:col-span-2",
    visual: <AllocationVisual />,
  },
];

export function Features() {
  return (
    <section id="features" className="border-t border-white/[0.065] bg-[#0a0c09] py-24 sm:py-28 lg:py-32">
      <div className="site-container">
        <SectionHeading
          eyebrow="Built for the whole roster"
          title="Everything your team needs to schedule with confidence."
          description="From the first allocation to the final published draft, RosterIQ keeps people, brand-process requirements, and coverage connected."
          align="center"
        />
        <Stagger className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3" stagger={0.09}>
          {features.map((feature, index) => (
            <StaggerItem key={feature.title} className={cn("h-full", feature.className)} direction={index % 2 === 0 ? "up" : "right"}>
              <article className="feature-card flex h-full min-h-[340px] flex-col rounded-2xl border border-white/[0.075] bg-card p-6 sm:p-7">
                <div className="flex items-start justify-between gap-4">
                  <div className="grid size-10 place-items-center rounded-xl border border-white/[0.075] bg-white/[0.025] text-primary">
                    <feature.icon className="size-[18px]" strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <span className="text-[9px] font-medium tracking-[0.12em] text-[#65705b]">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-[20px] font-medium tracking-[-0.04em] text-foreground">{feature.title}</h3>
                <p className="mt-2.5 max-w-lg text-[13px] leading-6 text-muted-foreground">{feature.description}</p>
                <div className="mt-auto">{feature.visual}</div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
