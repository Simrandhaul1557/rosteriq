import { ArrowRight, CalendarClock, Layers3, ShieldAlert } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@frontend/components/marketing/reveal";
import { SectionHeading } from "@frontend/components/marketing/section-heading";

const rows = [
  {
    problem: "Workforce rules live in separate files",
    solution: "Connect every employee, brand, process, and pod.",
    detail: "Keep primary and relief allocations, operating calendars, minimum staffing, and availability in one shared model.",
    icon: CalendarClock,
  },
  {
    problem: "Coverage gaps surface too late",
    solution: "Validate staffing at the brand-process level.",
    detail: "Compare required and assigned coverage for every operating day, with clear blocking issues before publication.",
    icon: ShieldAlert,
  },
  {
    problem: "One change can invalidate the roster",
    solution: "Regenerate from the latest operational inputs.",
    detail: "Approved leave, comp-offs, availability, and rule updates flow into a fresh deterministic draft for review.",
    icon: Layers3,
  },
];

export function ProblemSolution() {
  return (
    <section id="solutions" className="border-t border-white/[0.065] py-24 sm:py-28 lg:py-32">
      <div className="site-container grid gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHeading
            eyebrow="From friction to flow"
            title="Your workforce shouldn’t run on spreadsheets."
            description="Scheduling gets harder when every change has to be checked across separate files, messages, and systems. RosterIQ turns that fragmentation into one clear operating workflow."
          />
          <Reveal delay={0.15} className="mt-9 hidden items-center gap-3 lg:flex">
            <span className="h-px w-12 bg-primary/60" aria-hidden="true" />
            <p className="text-[12px] font-medium tracking-[-0.01em] text-[#bdc7b2]">One roster. Every process. Every pod.</p>
          </Reveal>
        </div>

        <Stagger className="space-y-3">
          {rows.map((row) => (
            <StaggerItem key={row.problem} direction="left">
              <article className="group rounded-2xl border border-white/[0.075] bg-card p-5 transition-colors hover:border-white/[0.14] sm:p-7">
                <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
                  <div className="grid size-11 place-items-center rounded-xl border border-white/[0.075] bg-white/[0.025] text-muted-foreground transition-colors group-hover:border-primary/20 group-hover:text-primary">
                    <row.icon className="size-[19px]" strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[12px] font-medium text-[#838d79]">{row.problem}</p>
                    <h3 className="mt-2 text-balance text-[19px] font-medium leading-snug tracking-[-0.035em] text-foreground sm:text-[21px]">
                      {row.solution}
                    </h3>
                    <p className="mt-3 max-w-xl text-[13px] leading-6 text-muted-foreground sm:text-[14px]">{row.detail}</p>
                    <div className="mt-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                      The RosterIQ way
                      <ArrowRight className="size-3 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </div>
                  </div>
                </div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
