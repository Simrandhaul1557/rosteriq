import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@frontend/components/ui/button";
import { Reveal } from "@frontend/components/marketing/reveal";

export function FinalCta() {
  return (
    <section id="contact" className="pb-24 pt-6 sm:pb-28">
      <div className="site-container">
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] border border-[#9cc744]/20 bg-[#11170c] px-6 py-16 text-center sm:px-12 sm:py-20 lg:py-24">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(166,224,48,0.15),transparent_62%)]" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" aria-hidden="true" />
            <div className="relative mx-auto max-w-3xl">
              <div className="mb-6 flex items-center justify-center gap-2.5">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.19em] text-primary">Make the next roster your easiest</p>
              </div>
              <h2 className="text-balance text-[clamp(2.5rem,5.6vw,4.9rem)] font-medium leading-[1.02] tracking-[-0.06em] text-foreground">
                Give every roster a clear standard.
              </h2>
              <p className="mx-auto mt-6 max-w-xl text-pretty text-[14px] leading-7 text-[#a9b69b] sm:text-base">
                Start with your workforce, set your operating rules, and build a roster you can stand behind.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button asChild className="h-12 w-full rounded-full bg-primary px-6 text-[14px] font-semibold text-primary-foreground hover:-translate-y-0.5 hover:bg-[#d3ff75] sm:w-auto">
                  <Link href="/register">
                    Get Started
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-12 w-full rounded-full border-white/12 bg-transparent px-6 text-[14px] font-medium text-foreground hover:bg-white/[0.05] sm:w-auto">
                  <Link href="/login">
                    Sign In
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
