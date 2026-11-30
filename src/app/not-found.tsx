import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@frontend/components/brand/logo";
import { Button } from "@frontend/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 py-16">
      <div className="w-full max-w-md text-center">
        <Logo className="mx-auto" />
        <p className="mt-12 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">404 · Page not found</p>
        <h1 className="mt-4 text-balance text-4xl font-medium tracking-[-0.055em] text-foreground">This page isn’t on the roster.</h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">The link may have changed, or the page may no longer be available.</p>
        <Button asChild className="mt-8 h-11 rounded-full bg-primary px-5 text-primary-foreground hover:bg-[#d3ff75]">
          <Link href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to RosterIQ
          </Link>
        </Button>
      </div>
    </main>
  );
}
