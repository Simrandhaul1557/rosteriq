import { Check, Eye, Layers3, ShieldCheck } from "lucide-react";
import { DashboardPreview } from "@frontend/components/product/dashboard-preview";
import { Reveal, Stagger, StaggerItem } from "@frontend/components/marketing/reveal";
import { SectionHeading } from "@frontend/components/marketing/section-heading";

const notes = [
  {
    icon: Eye,
    title: "See the whole month",
    description: "Review employee-day assignments by company or pod without losing brand and process detail.",
  },
  {
    icon: ShieldCheck,
    title: "Know what needs attention",
    description: "Separate blocking coverage issues from weekly-off warnings and resolved requirements.",
  },
  {
    icon: Layers3,
    title: "Keep context connected",
    description: "Bring roster health, availability, allocations, and upcoming assignments into one workspace.",
  },
];

export function Platform() {
  return (
    <section id="platform" className="relative overflow-hidden border-t border-white/[0.065] bg-[#0a0c09] py-24 sm:py-28 lg:py-32">
      <div className="pointer-events-none absolute left-1/2 top-40 h-[600px] w-[1000px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(137,192,35,0.075),transparent_68%)]" aria-hidden="true" />
      <div className="site-container relative">
        <SectionHeading
          eyebrow="One connected workspace"
          title="The whole operation, in one clear view."
          description="A focused dashboard for the decisions that matter: who is available, which brand-process requirements are uncovered, and what needs review before publication."
          align="center"
        />
        <Reveal delay={0.12} className="mt-14">
          <DashboardPreview variant="full" />
        </Reveal>
        <Stagger className="mt-12 grid gap-7 border-t border-white/[0.075] pt-9 md:grid-cols-3">
          {notes.map((note) => (
            <StaggerItem key={note.title} className="flex gap-4" direction="left">
              <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[0.075] bg-white/[0.025] text-primary">
                <note.icon className="size-4" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div>
                <h3 className="flex items-center gap-2 text-[14px] font-medium tracking-[-0.02em] text-foreground">
                  {note.title}
                  <Check className="size-3 text-primary/70" aria-hidden="true" />
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-muted-foreground">{note.description}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
