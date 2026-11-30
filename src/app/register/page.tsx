import type { Metadata } from "next";

import { registerAction } from "@backend/actions/auth";
import { AuthForm } from "@frontend/components/auth/auth-form";
import { AuthShell } from "@frontend/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create your RosterIQ account and get started.",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <AuthShell
      eyebrow="Get started"
      title="Create your account"
      description="Create the owner account for a fresh RosterIQ workspace. Registration closes after the first account."
    >
      <AuthForm mode="register" action={registerAction} />
    </AuthShell>
  );
}
