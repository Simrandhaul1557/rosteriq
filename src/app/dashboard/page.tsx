import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardOverview } from "@frontend/components/dashboard/dashboard-overview";
import { getCurrentUser } from "@backend/lib/auth";
import { currentMonth, isValidMonth } from "@backend/lib/roster-dates";
import { getRosterWorkspaceData } from "@backend/lib/roster-service";

export const metadata: Metadata = {
  title: "Roster workspace",
  description: "Generate, validate, edit, and publish workforce rosters with RosterIQ.",
  robots: { index: false, follow: false },
};

type DashboardPageProps = {
  searchParams: Promise<{ month?: string | string[] }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const requestedMonth = typeof params.month === "string" ? params.month : currentMonth();
  const month = isValidMonth(requestedMonth) ? requestedMonth : currentMonth();
  const workspace = await getRosterWorkspaceData(month);

  return <DashboardOverview user={user} workspace={workspace} />;
}
