import { CalendarCheck2, CheckCheck, FileSliders, Play, Settings2, UploadCloud } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@frontend/components/marketing/reveal";
import { SectionHeading } from "@frontend/components/marketing/section-heading";

const steps = [
  {
    title: "Configure workforce",
    description: "Add employees, pods, pod leads, and primary or relief allocations.",
    icon: Settings2,
  },
  {
    title: "Define operating rules",
    description: "Set brand-process calendars, public holidays, and minimum staffing.",
    icon: FileSliders,
  },
  {
    title: "Generate roster",
    description: "Build a deterministic monthly draft from the current inputs.",
    icon: UploadCloud,
  },
  {
    title: "Validate coverage",
    description: "Review staffing gaps, leave conflicts, double bookings, and warnings.",
    icon: CheckCheck,
  },
  {
    title: "Review and publish",
    description: "Make manual adjustments, resolve blockers, then approve the roster.",
    icon: CalendarCheck2,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-t border-white/[0.065] py-24 sm:py-28 lg:py-32">
      <div className="site-container">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <SectionHeading
            eyebrow="A calmer workflow"
            title="From workforce inputs to a published roster."
            description="A deliberate five-step process that keeps operational context visible at every decision."
          />
          <Reveal delay={0.12} className="flex items-center gap-3 lg:pb-2">
            <span className="grid size-9 place-items-center rounded-full border border-primary/20 bg-primary/[0.07] text-primary"><Play className="ml-0.5 size-3.5" /></span>
            <p className="text-[11px] leading-5 text-[#939e88]">Configure once.<br />Build with clarity.</p>
          </Reveal>
        </div>

        <Stagger className="relative mt-16 grid gap-8 lg:grid-cols-5 lg:gap-5" stagger={0.1}>
          <div className="absolute left-[19px] top-5 h-[calc(100%-2.5rem)] w-px bg-gradient-to-b from-primary/45 via-white/10 to-transparent lg:left-0 lg:right-0 lg:top-5 lg:h-px lg:w-auto lg:bg-gradient-to-r from-primary/45 via-white/10 to-transparent" aria-hidden="true" />
          {steps.map((step, index) => (
            <StaggerItem key={step.title} className="relative flex gap-5 lg:block" direction={index % 2 === 0 ? "up" : "right"}>
              <div className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-[#11150e] text-[11px] font-semibold text-primary lg:mx-0">
                0{index + 1}
              </div>
              <div className="lg:mt-7">
                <step.icon className="size-[18px] text-[#a5b198]" strokeWidth={1.6} aria-hidden="true" />
                <h3 className="mt-4 text-[15px] font-medium tracking-[-0.025em] text-foreground">{step.title}</h3>
                <p className="mt-2 max-w-[220px] text-[12px] leading-6 text-muted-foreground">{step.description}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
