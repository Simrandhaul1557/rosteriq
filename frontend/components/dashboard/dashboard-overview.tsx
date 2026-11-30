"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  CircleHelp,
  Cog,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { logoutAction } from "@backend/actions/auth";
import { Logo } from "@frontend/components/brand/logo";
import { RosterWorkspace, type WorkspaceView } from "@frontend/components/dashboard/roster-workspace";
import type { RosterWorkspaceData } from "@backend/lib/roster-service";
import { cn } from "@frontend/lib/utils";

type DashboardUser = {
  name: string;
  email: string;
};

type NavItem = {
  label: string;
  view: WorkspaceView;
  icon: LucideIcon;
};

const navigationGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { label: "Company roster", view: "roster", icon: LayoutDashboard },
      { label: "Brand coverage", view: "coverage", icon: BarChart3 },
      { label: "Employees", view: "people", icon: Users },
    ],
  },
  {
    label: "Manage",
    items: [
      { label: "Rules & allocations", view: "configuration", icon: Settings2 },
    ],
  },
];

const viewTitles: Record<WorkspaceView, string> = {
  roster: "Company roster",
  coverage: "Brand and process coverage",
  people: "Employee workspace",
  configuration: "Rules and allocation settings",
};

function DashboardSidebar({
  active,
  onNavigate,
}: {
  active: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
}) {
  return (
    <div className="flex h-full flex-col bg-[#101310]">
      <div className="flex h-[82px] items-center px-5">
        <Logo plain href="/dashboard" className="text-[21px]" />
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 overflow-y-auto px-3 pb-6 pt-4">
        {navigationGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-2 px-3 text-[8px] font-medium uppercase tracking-[0.16em] text-[#4f5945]">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const isActive = active === item.view;
                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => onNavigate(item.view)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[12px] font-medium transition-colors",
                      isActive
                        ? "bg-gradient-to-r from-[#a7e942] to-[#75a92d] text-[#11160c]"
                        : "text-[#89927e] hover:bg-white/[0.035] hover:text-[#d7ddcf]",
                    )}
                  >
                    <item.icon className={cn("size-[16px]", isActive ? "text-[#11160c]" : "text-[#6f7864] group-hover:text-[#aab59b]")} strokeWidth={1.7} aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/[0.06] p-3">
        <Link href="/#contact" className="flex h-10 items-center gap-3 rounded-lg px-3 text-[12px] font-medium text-[#89927e] transition-colors hover:bg-white/[0.035] hover:text-[#d7ddcf]">
          <CircleHelp className="size-[16px] text-[#6f7864]" strokeWidth={1.7} aria-hidden="true" />
          Help & approach
        </Link>
        <button type="button" onClick={() => onNavigate("configuration")} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[12px] font-medium text-[#89927e] transition-colors hover:bg-white/[0.035] hover:text-[#d7ddcf]">
          <Cog className="size-[16px] text-[#6f7864]" strokeWidth={1.7} aria-hidden="true" />
          Settings
        </button>
      </div>
    </div>
  );
}

export function DashboardOverview({
  user,
  workspace,
}: {
  user: DashboardUser;
  workspace: RosterWorkspaceData;
}) {
  const [activeView, setActiveView] = useState<WorkspaceView>("roster");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const initial = user.name.trim().charAt(0).toUpperCase() || "R";
  const notificationConflicts = useMemo(() => workspace.conflicts.slice(0, 3), [workspace.conflicts]);

  const navigate = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    setMobileOpen(false);
    setNotificationsOpen(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") {
        setMobileOpen(false);
        setNotificationsOpen(false);
        setAccountOpen(false);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!popoverRef.current?.contains(event.target as Node)) {
        setNotificationsOpen(false);
        setAccountOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    document.getElementById("workspace-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      className="min-h-dvh border-t-[3px] border-[#a4e63c] bg-[#0a0c0a] text-[#eef1e9]"
      style={{ fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif" }}
    >
      <aside className="fixed bottom-0 left-0 top-[3px] z-40 hidden w-[218px] border-r border-white/[0.06] lg:block">
        <DashboardSidebar active={activeView} onNavigate={navigate} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[min(84vw,290px)] border-r border-white/10 shadow-2xl">
            <button type="button" aria-label="Close navigation" className="absolute right-3 top-6 z-10 grid size-9 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-[#aeb7a2]" onClick={() => setMobileOpen(false)}><X className="size-4" /></button>
            <DashboardSidebar active={activeView} onNavigate={navigate} />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[218px]">
        <header className="sticky top-0 z-30 flex h-[80px] items-center border-b border-white/[0.06] bg-[#0d100d]/95 px-4 backdrop-blur-xl sm:px-6 lg:px-5">
          <div className="mx-auto flex w-full items-center gap-3">
            <button type="button" aria-label="Open navigation" className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.025] text-[#aeb7a2] lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></button>

            <form onSubmit={submitSearch} className="relative max-w-[600px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#626c57]" strokeWidth={1.8} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search employees, brands, processes..."
                aria-label="Search employees, brands, pods, or processes"
                className="h-11 w-full rounded-xl border border-white/[0.055] bg-white/[0.025] pl-10 pr-16 text-[12px] text-[#dfe5d7] outline-none transition-colors placeholder:text-[#5f6954] focus:border-[#9bc943]/40 focus:bg-white/[0.035]"
              />
              {query ? (
                <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); searchRef.current?.focus(); }} className="absolute right-3 top-1/2 grid size-5 place-items-center rounded text-[#77816b] hover:text-[#d7decf]"><X className="size-3.5" /></button>
              ) : (
                <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-white/[0.08] bg-white/[0.025] px-1.5 py-0.5 text-[9px] text-[#69735d]">/</kbd>
              )}
            </form>

            <div className="ml-auto flex items-center gap-2">
              <span className="mr-1 hidden items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-[10px] font-medium text-[#8c967f] md:inline-flex"><span className="size-1.5 rounded-full bg-[#a6dc47]" />SQLite · Live rules</span>
              <Link href="/" aria-label="Back to website" className="grid size-9 place-items-center rounded-full text-[#77816b] transition-colors hover:bg-white/[0.04] hover:text-[#d9e0d1]"><House className="size-4" strokeWidth={1.7} /></Link>
              <Link href="/#contact" aria-label="Help and contact" className="hidden size-9 place-items-center rounded-full text-[#77816b] transition-colors hover:bg-white/[0.04] hover:text-[#d9e0d1] sm:grid"><CircleHelp className="size-4" strokeWidth={1.7} /></Link>

              <div ref={popoverRef} className="relative flex items-center gap-2">
                <button
                  type="button"
                  aria-label="View roster notifications"
                  aria-expanded={notificationsOpen}
                  onClick={() => { setNotificationsOpen((open) => !open); setAccountOpen(false); }}
                  className="relative grid size-9 place-items-center rounded-full text-[#77816b] transition-colors hover:bg-white/[0.04] hover:text-[#d9e0d1]"
                >
                  <Bell className="size-4" strokeWidth={1.7} />
                  {workspace.summary.errors > 0 ? <span className="absolute right-1.5 top-1.5 grid size-3.5 place-items-center rounded-full bg-[#c6ff42] text-[7px] font-bold text-[#11160c] ring-2 ring-[#0d100d]">{workspace.summary.errors > 9 ? "9+" : workspace.summary.errors}</span> : null}
                </button>

                <button type="button" aria-label="Open account menu" aria-expanded={accountOpen} onClick={() => { setAccountOpen((open) => !open); setNotificationsOpen(false); }} className="grid size-9 place-items-center rounded-full border border-[#9ac545]/30 bg-gradient-to-br from-[#344523] to-[#1c2516] text-[11px] font-semibold text-[#d9ff8a] transition-colors hover:border-[#9ac545]/50">{initial}</button>

                {notificationsOpen ? (
                  <div className="absolute right-0 top-12 w-[310px] overflow-hidden rounded-xl border border-white/[0.08] bg-[#151913] shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3"><p className="text-[12px] font-semibold text-[#e4e9dc]">Roster checks</p><span className="text-[9px] text-[#8da64f]">{workspace.conflicts.length} total</span></div>
                    <div className="space-y-1 p-2">
                      {notificationConflicts.map((conflict) => (
                        <button key={conflict.id} type="button" onClick={() => navigate("coverage")} className="w-full rounded-lg bg-white/[0.02] p-3 text-left hover:bg-white/[0.04]">
                          <p className="flex items-center gap-2 text-[10px] font-medium text-[#d8dfcf]"><AlertTriangle className={cn("size-3.5", conflict.severity === "error" ? "text-[#e2978e]" : "text-[#d6b777]")} />{conflict.type.replaceAll("_", " ")}</p>
                          <p className="mt-1 line-clamp-2 text-[9px] leading-4 text-[#818c74]">{conflict.message}</p>
                        </button>
                      ))}
                      {notificationConflicts.length === 0 ? <div className="p-4 text-center"><ShieldCheck className="mx-auto size-5 text-[#9bc943]" /><p className="mt-2 text-[10px] text-[#aab69a]">All roster checks pass</p></div> : null}
                    </div>
                  </div>
                ) : null}

                {accountOpen ? (
                  <div className="absolute right-0 top-12 w-[260px] overflow-hidden rounded-xl border border-white/[0.08] bg-[#151913] shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
                    <div className="border-b border-white/[0.06] px-4 py-3.5"><p className="truncate text-[12px] font-semibold text-[#e4e9dc]">{user.name}</p><p className="mt-1 truncate text-[10px] text-[#818c74]">{user.email}</p></div>
                    <div className="p-2">
                      <Link href="/#contact" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[11px] font-medium text-[#aab49c] transition-colors hover:bg-white/[0.035] hover:text-[#e2e8d9]"><CircleHelp className="size-3.5" />Help & approach</Link>
                      <form action={logoutAction}><button type="submit" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[11px] font-medium text-[#d6a09a] transition-colors hover:bg-[#ff8175]/[0.06] hover:text-[#ff9a91]"><LogOut className="size-3.5" />Sign out</button></form>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-4 sm:px-5 lg:px-5">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div><h1 className="text-[18px] font-medium tracking-[-0.035em] text-[#eef2e8]">{viewTitles[activeView]}</h1><p className="mt-1 text-[10px] text-[#6f7963]">Smart Roster Management System · DataStraw assessment workspace</p></div>
            <span className="flex items-center gap-1.5 text-[9px] text-[#7f8a72]"><CalendarDays className="size-3.5 text-[#8da64f]" />{workspace.month} · {workspace.data.brands.length} brands · {workspace.data.processes.length} processes</span>
          </div>
          <div id="workspace-content" className="scroll-mt-24"><RosterWorkspace key={workspace.month} workspace={workspace} view={activeView} query={query} onViewChange={navigate} /></div>
          <footer className="mt-5 flex flex-col gap-2 px-1 text-[9px] text-[#505a46] sm:flex-row sm:items-center sm:justify-between"><p>RosterIQ · Deterministic scheduling with persistent SQLite storage</p><p className="flex items-center gap-1.5"><ShieldCheck className="size-3 text-[#778b4d]" />Authenticated workspace</p></footer>
        </main>
      </div>
    </div>
  );
}
