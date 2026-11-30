import { cn } from "@frontend/lib/utils";
import { Reveal } from "@frontend/components/marketing/reveal";

type SectionHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
};

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: SectionHeadingProps) {
  return (
    <Reveal className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <div
        className={cn(
          "mb-5 flex items-center gap-2.5",
          align === "center" && "justify-center",
        )}
      >
        <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
      </div>
      <h2 className="text-balance text-[clamp(2rem,4.2vw,3.65rem)] font-medium leading-[1.08] tracking-[-0.055em] text-foreground">
        {title}
      </h2>
      {description ? (
        <p
          className={cn(
            "mt-5 max-w-2xl text-pretty text-[15px] leading-7 text-muted-foreground sm:text-base",
            align === "center" && "mx-auto",
          )}
        >
          {description}
        </p>
      ) : null}
    </Reveal>
  );
}
