import type { ReactNode } from "react";
import { Check, ShieldCheck } from "lucide-react";

import { Logo } from "@frontend/components/brand/logo";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
};

const highlights = [
  "A clear view of team availability",
  "Less time spent untangling spreadsheets",
  "One calm place to plan what comes next",
];

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: AuthShellProps) {
  return (
    <main className="min-h-dvh bg-background font-sans text-foreground lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(500px,0.95fr)]">
      <aside
        aria-label="About RosterIQ"
        className="relative isolate hidden overflow-hidden border-r border-border bg-card lg:flex"
      >
        <div
          aria-hidden="true"
          className="absolute -left-32 top-1/3 size-[28rem] rounded-full bg-primary/10 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.16] [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:64px_64px]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-card to-transparent"
        />

        <div className="relative z-10 flex min-h-dvh w-full flex-col p-8 xl:p-14">
          <Logo />

          <div className="my-auto max-w-xl py-16">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary)]"
              />
              Thoughtful tools for busy teams
            </div>
            <h2 className="max-w-lg text-4xl font-semibold leading-[1.08] tracking-[-0.045em] text-balance xl:text-5xl">
              Good teams deserve a better way to plan.
            </h2>
            <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
              Bring availability, shifts, and the next plan into focus—without
              adding another layer of busywork.
            </p>

            <ul className="mt-9 space-y-4">
              {highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-center gap-3 text-sm text-foreground/85"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary"
                  >
                    <Check className="size-3.5" strokeWidth={2.5} />
                  </span>
                  {highlight}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex max-w-md items-start gap-3 rounded-xl border border-border bg-background p-4">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <div>
              <p className="text-sm font-medium">Your account stays yours.</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Passwords are securely hashed, and sessions are protected with
                HTTP-only cookies.
              </p>
            </div>
          </div>
        </div>
      </aside>

      <section
        aria-labelledby="auth-title"
        className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-5 py-10 sm:px-8 lg:min-h-dvh lg:px-10 lg:py-14"
      >
        <div
          aria-hidden="true"
          className="absolute -top-32 right-0 size-80 rounded-full bg-primary/[0.06] blur-[100px]"
        />
        <div className="relative z-10 mb-8 self-start lg:hidden">
          <Logo />
        </div>

        <div className="relative z-10 w-full max-w-[440px] rounded-2xl border border-border bg-card p-6 shadow-[0_24px_80px_-36px_rgba(0,0,0,0.75)] sm:p-8">
          <header className="mb-7">
            <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              {eyebrow}
            </p>
            <h1
              id="auth-title"
              className="text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-[34px]"
            >
              {title}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {description}
            </p>
          </header>

          {children}
        </div>

        <p className="relative z-10 mt-6 flex items-center gap-2 text-center text-xs text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
          Secure access to your RosterIQ account
        </p>
      </section>
    </main>
  );
}
