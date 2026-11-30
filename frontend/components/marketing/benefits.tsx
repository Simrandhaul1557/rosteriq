import { ClipboardCheck, GitCompareArrows, History, Radar } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@frontend/components/marketing/reveal";
import { SectionHeading } from "@frontend/components/marketing/section-heading";

const benefits = [
  {
    icon: Radar,
    label: "Coverage visibility",
    title: "Coverage you can verify",
    description: "Compare required and assigned staff by brand, process, and day, with operating and closed days clearly separated.",
  },
  {
    icon: ClipboardCheck,
    label: "Rule validation",
    title: "Rules you can evidence",
    description: "Review approved leave, comp-offs, availability, cross-brand conflicts, and weekly-off preferences in one place.",
  },
  {
    icon: History,
    label: "Change control",
    title: "Changes you can act on",
    description: "Regenerate after operational changes, edit employee days manually, and return a published roster to draft when needed.",
  },
  {
    icon: GitCompareArrows,
    label: "Operational context",
    title: "Decisions with context",
    description: "Move between company, pod, coverage, employee, and configuration views without losing the underlying roster context.",
  },
];

export function Benefits() {
  return (
    <section className="border-t border-white/[0.065] py-24 sm:py-28 lg:py-32">
      <div className="site-container grid gap-14 lg:grid-cols-[0.78fr_1.22fr] lg:gap-20">
        <div>
          <SectionHeading
            eyebrow="Operational clarity"
            title="Better operations, measured by what matters."
            description="RosterIQ is designed around the checks and visibility your team needs—not inflated promises or vanity metrics."
          />
          <Reveal delay={0.12} className="mt-9 rounded-xl border border-white/[0.075] bg-card px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.13em] text-primary">A practical standard</p>
            <p className="mt-2 text-[13px] leading-6 text-[#aeb8a3]">Every published roster should be explainable, validated, and easy to act on.</p>
          </Reveal>
        </div>

        <Stagger className="grid gap-3 sm:grid-cols-2">
          {benefits.map((benefit, index) => (
            <StaggerItem key={benefit.title} className="h-full" direction={index % 2 === 0 ? "up" : "right"}>
              <article className="h-full rounded-2xl border border-white/[0.075] bg-card p-6">
                <benefit.icon className="size-5 text-primary" strokeWidth={1.6} aria-hidden="true" />
                <p className="mt-6 text-[9px] font-semibold uppercase tracking-[0.15em] text-[#77836a]">{benefit.label}</p>
                <h3 className="mt-2 text-[18px] font-medium tracking-[-0.035em] text-foreground">{benefit.title}</h3>
                <p className="mt-3 text-[12px] leading-6 text-muted-foreground">{benefit.description}</p>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
