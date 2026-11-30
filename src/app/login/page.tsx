import type { Metadata } from "next";

import { loginAction } from "@backend/actions/auth";
import { AuthForm } from "@frontend/components/auth/auth-form";
import { AuthShell } from "@frontend/components/auth/auth-shell";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your RosterIQ account.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to RosterIQ"
      description="Pick up where you left off and keep your team moving."
    >
      <AuthForm mode="login" action={loginAction} />
    </AuthShell>
  );
}
