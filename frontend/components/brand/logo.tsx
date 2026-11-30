import Link from "next/link";
import { cn } from "@frontend/lib/utils";

type LogoProps = {
  href?: string;
  inverted?: boolean;
  compact?: boolean;
  plain?: boolean;
  className?: string;
};

export function Logo({
  href = "/",
  inverted = false,
  compact = false,
  plain = false,
  className,
}: LogoProps) {
  return (
    <Link
      href={href}
      aria-label="RosterIQ home"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-background",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative grid size-8 shrink-0 place-items-center text-foreground",
          !plain && "overflow-hidden rounded-[9px]",
          !plain && (inverted ? "bg-foreground" : "bg-primary"),
          plain && "text-primary",
        )}
      >
        <svg viewBox="0 0 32 32" className="size-[22px]" fill="none">
          <circle cx="8" cy="23" r="3" fill={plain ? "currentColor" : inverted ? "#0a0b09" : "#11150a"} />
          <rect x="14" y="8" width="4.5" height="15" rx="1.2" fill={plain ? "currentColor" : inverted ? "#0a0b09" : "#11150a"} />
          <rect x="21.5" y="5" width="4.5" height="18" rx="1.2" transform="rotate(35 21.5 5)" fill={plain ? "currentColor" : inverted ? "#0a0b09" : "#11150a"} />
        </svg>
      </span>
      {!compact ? (
        <span className="text-[19px] font-semibold tracking-[-0.045em] text-foreground">
          Roster<span className="text-primary">IQ</span>
        </span>
      ) : null}
    </Link>
  );
}
