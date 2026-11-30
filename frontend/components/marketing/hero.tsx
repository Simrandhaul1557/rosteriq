"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldCheck, Sparkles, Users } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Button } from "@frontend/components/ui/button";
import { DashboardPreview } from "@frontend/components/product/dashboard-preview";
import { Stagger, StaggerItem } from "@frontend/components/marketing/reveal";

gsap.registerPlugin(ScrollTrigger);

export function Hero() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;

    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      const context = gsap.context(() => {
        const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });

        timeline
          .from(".hero-eyebrow", { opacity: 0, y: 12, duration: 0.65 })
          .from(
            ".hero-title-line > span",
            { yPercent: 115, opacity: 0, duration: 1.05, stagger: 0.11 },
            "-=0.3",
          )
          .from(
            ".hero-copy",
            { opacity: 0, y: 16, duration: 0.75, stagger: 0.08 },
            "-=0.62",
          )
          .from(
            ".hero-preview",
            { opacity: 0, y: 52, scale: 0.975, duration: 1.15 },
            "-=0.58",
          );

        gsap.to(".hero-preview-inner", {
          y: -26,
          ease: "none",
          scrollTrigger: {
            trigger: element,
            start: "top top",
            end: "bottom top",
            scrub: 1.1,
          },
        });
      }, element);

      return () => context.revert();
    });

    return () => media.revert();
  }, []);

  return (
    <section ref={root} id="top" className="relative overflow-hidden pb-20 pt-36 sm:pb-24 sm:pt-44 lg:pb-28">
      <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-[850px]" aria-hidden="true" />
      <div className="ambient-glow pointer-events-none absolute left-1/2 top-[340px] h-[520px] w-[900px] -translate-x-1/2 rounded-full opacity-80" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-background via-background/60 to-transparent" aria-hidden="true" />

      <div className="site-container relative">
        <div className="mx-auto max-w-5xl text-center">
          <div className="hero-eyebrow mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-3.5 py-2">
            <span className="relative flex size-1.5" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-50" />
              <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
            </span>
            <span className="text-[10px] font-medium uppercase tracking-[0.17em] text-[#c0c9b5] sm:text-[11px]">
              Intelligent workforce operations
            </span>
          </div>

          <h1 className="text-balance text-[clamp(3.2rem,7.4vw,6.35rem)] font-medium leading-[0.99] tracking-[-0.068em] text-foreground">
            <span className="hero-title-line block overflow-hidden pb-[0.08em]">
              <span className="block">Workforce scheduling,</span>
            </span>
            <span className="hero-title-line block overflow-hidden pb-[0.08em] text-[#a7b09d]">
              <span className="block">without the chaos.</span>
            </span>
          </h1>

          <p className="hero-copy mx-auto mt-6 max-w-[650px] text-pretty text-[15px] leading-7 text-muted-foreground sm:mt-7 sm:text-[17px] sm:leading-8">
            Generate intelligent rosters, validate coverage before you publish, and manage your people from one calm, connected workspace.
          </p>

          <div className="hero-copy mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              className="h-12 w-full rounded-full bg-primary px-6 text-[14px] font-semibold text-primary-foreground shadow-[0_0_30px_rgba(198,255,66,0.1)] transition-all hover:-translate-y-0.5 hover:bg-[#d3ff75] sm:w-auto"
            >
              <Link href="/register">
                Get Started
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 w-full rounded-full border-white/12 bg-white/[0.025] px-6 text-[14px] font-medium text-foreground transition-all hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.055] sm:w-auto"
            >
              <Link href="#platform">
                Explore Platform
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="hero-preview relative mx-auto mt-14 max-w-[1160px] sm:mt-16 lg:mt-20">
          <div className="pointer-events-none absolute -inset-x-12 -top-12 bottom-10 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(139,198,34,0.12),transparent_68%)]" aria-hidden="true" />
          <div className="hero-preview-inner relative">
            <DashboardPreview />
          </div>
        </div>

        <Stagger className="mx-auto mt-8 grid max-w-3xl gap-3 border-t border-white/[0.07] pt-6 sm:grid-cols-3 sm:gap-6">
          {[
            { icon: Sparkles, label: "Rule-based roster generation" },
            { icon: ShieldCheck, label: "Coverage validation built in" },
            { icon: Users, label: "One workforce source of truth" },
          ].map((item) => (
            <StaggerItem
              key={item.label}
              className="flex items-center justify-center gap-2 text-[11px] text-[#8f9985] sm:text-[12px]"
            >
              <item.icon className="size-3.5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden="true" />
              {item.label}
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
