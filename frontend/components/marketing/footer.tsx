import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@frontend/components/brand/logo";
import { Reveal, Stagger, StaggerItem } from "@frontend/components/marketing/reveal";

const footerGroups = [
  {
    title: "Platform",
    links: [
      { label: "Features", href: "/#features" },
      { label: "Product preview", href: "/#platform" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Sign in", href: "/login" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Workforce scheduling", href: "/#solutions" },
      { label: "Coverage monitoring", href: "/#features" },
      { label: "Leave management", href: "/#features" },
      { label: "Allocation management", href: "/#features" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Create your workspace", href: "/register" },
      { label: "Explore the platform", href: "/#platform" },
      { label: "Contact", href: "/#contact" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-white/[0.075] bg-[#090b08]">
      <div className="site-container py-14 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.45fr] lg:gap-20">
          <Reveal direction="up">
            <Logo />
            <p className="mt-5 max-w-xs text-[13px] leading-6 text-muted-foreground">
              Brand-process roster management for teams that need every staffing requirement visible.
            </p>
            <Link href="/register" className="mt-6 inline-flex items-center gap-2 text-[12px] font-medium text-primary transition-colors hover:text-[#d8ff8c]">
              Start with RosterIQ
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Reveal>
          <nav aria-label="Footer navigation">
            <Stagger className="grid grid-cols-2 gap-8 sm:grid-cols-3">
              {footerGroups.map((group) => (
                <StaggerItem key={group.title} direction="up">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.13em] text-[#d3dacb]">{group.title}</h2>
                  <ul className="mt-4 space-y-3">
                    {group.links.map((link) => (
                      <li key={link.label}>
                        <Link href={link.href} className="text-[12px] text-muted-foreground transition-colors hover:text-foreground">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </StaggerItem>
              ))}
            </Stagger>
          </nav>
        </div>
        <Reveal delay={0.12} className="mt-14 flex flex-col gap-4 border-t border-white/[0.07] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10px] text-[#727d67]">© 2026 RosterIQ. All rights reserved.</p>
          <p className="flex items-center gap-2 text-[10px] text-[#727d67]">
            <span className="size-1 rounded-full bg-primary/70" aria-hidden="true" />
            Built for clearer days.
          </p>
        </Reveal>
      </div>
    </footer>
  );
}
