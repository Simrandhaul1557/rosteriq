"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Logo } from "@frontend/components/brand/logo";
import { Button } from "@frontend/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@frontend/components/ui/sheet";
import { cn } from "@frontend/lib/utils";

const navigation = [
  { label: "Features", href: "/#features" },
  { label: "Solutions", href: "/#solutions" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Contact", href: "/#contact" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[top,width,transform,border-radius,background-color,border-color,box-shadow] duration-300 ease-out",
        scrolled
          ? "left-1/2 top-3 w-[min(calc(100%-1.5rem),62rem)] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#10130e]/95 shadow-[0_12px_40px_rgba(0,0,0,0.35)]"
          : "border-b border-white/[0.065] bg-background/90",
      )}
    >
      <motion.div
        className={cn(
          "site-container flex h-[76px] items-center justify-between transition-[height] duration-300",
          scrolled && "h-[62px]",
        )}
        initial={reduceMotion ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <Logo />

        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {navigation.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="nav-link text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 sm:flex">
          <Button
            asChild
            variant="ghost"
            className="h-9 rounded-full px-4 text-[13px] font-medium text-muted-foreground hover:bg-white/[0.045] hover:text-foreground"
          >
            <Link href="/login">Sign In</Link>
          </Button>
          <Button
            asChild
            className="h-9 gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:bg-[#d2ff70]"
          >
            <Link href="/register">
              Get Started
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </Button>
        </div>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full border border-white/10 bg-white/[0.025] sm:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="w-[min(88vw,22rem)] border-l border-white/10 bg-[#0e110c] p-0"
          >
            <SheetHeader className="border-b border-white/[0.07] p-6">
              <SheetTitle asChild>
                <Logo />
              </SheetTitle>
              <SheetDescription className="sr-only">RosterIQ navigation</SheetDescription>
            </SheetHeader>
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1 p-4">
              {navigation.map((item) => (
                <SheetClose asChild key={item.label}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-xl px-4 py-3.5 text-base font-medium text-foreground transition-colors hover:bg-white/[0.05]"
                  >
                    {item.label}
                  </Link>
                </SheetClose>
              ))}
            </nav>
            <div className="mt-auto grid gap-3 border-t border-white/[0.07] p-6">
              <SheetClose asChild>
                <Button
                  asChild
                  variant="outline"
                  className="h-11 rounded-full border-white/12 bg-transparent text-foreground hover:bg-white/[0.05]"
                >
                  <Link href="/login">Sign In</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild className="h-11 rounded-full bg-primary text-primary-foreground hover:bg-[#d2ff70]">
                  <Link href="/register">
                    Get Started
                    <ArrowUpRight className="size-4" />
                  </Link>
                </Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      </motion.div>
    </header>
  );
}
