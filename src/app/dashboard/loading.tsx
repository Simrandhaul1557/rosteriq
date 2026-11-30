import { LoaderCircle } from "lucide-react";

import { Logo } from "@frontend/components/brand/logo";

export default function DashboardLoading() {
  return (
    <div
      className="min-h-dvh border-t-[3px] border-[#a4e63c] bg-[#0a0c0a] text-[#eef1e9]"
      style={{ fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif" }}
    >
      <aside className="fixed bottom-0 left-0 top-[3px] z-40 hidden w-[218px] border-r border-white/[0.06] bg-[#101310] lg:block">
        <div className="flex h-[82px] items-center px-5"><Logo plain href="/dashboard" className="text-[21px]" /></div>
        <div className="space-y-2 px-3 pt-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-10 animate-pulse rounded-lg bg-white/[0.035]" />)}</div>
      </aside>
      <div className="lg:pl-[218px]">
        <header className="flex h-[80px] items-center border-b border-white/[0.06] bg-[#0d100d] px-4 sm:px-6 lg:px-5">
          <div className="mx-auto flex w-full items-center gap-4"><div className="h-11 w-full max-w-[600px] animate-pulse rounded-xl bg-white/[0.035]" /><div className="ml-auto flex gap-2">{Array.from({ length: 3 }, (_, index) => <div key={index} className="size-9 animate-pulse rounded-full bg-white/[0.035]" />)}</div></div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-5 lg:px-5">
          <h1 className="sr-only">Loading roster workspace</h1>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-[132px] animate-pulse rounded-2xl border border-white/[0.06] bg-[#121512]" />)}</div>
          <div className="mt-4 h-[104px] animate-pulse rounded-2xl border border-white/[0.06] bg-[#121512]" />
          <div className="mt-4 h-[180px] animate-pulse rounded-2xl border border-white/[0.06] bg-[#121512]" />
          <div className="mt-4 h-[520px] animate-pulse rounded-2xl border border-white/[0.06] bg-[#121512]" />
          <p role="status" className="sr-only"><LoaderCircle className="mr-2 inline size-4 animate-spin" />Loading your roster…</p>
        </main>
      </div>
    </div>
  );
}
