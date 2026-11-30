"use client";

import Link from "next/link";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useRef, useState, useActionState } from "react";

import type { AuthActionState } from "@backend/actions/auth";
import { Button } from "@frontend/components/ui/button";
import { Input } from "@frontend/components/ui/input";
import { Label } from "@frontend/components/ui/label";

type AuthFormProps = {
  mode: "login" | "register";
  action: (
    state: AuthActionState,
    formData: FormData,
  ) => Promise<AuthActionState>;
};

const initialState: AuthActionState = {
  status: "idle",
  message: "",
  errors: {},
};

function descriptionIds(errorId: string | undefined, hintId?: string) {
  return [hintId, errorId].filter(Boolean).join(" ") || undefined;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <p id={id} className="min-h-5 pt-1.5 text-xs leading-4 text-destructive">
      {message}
    </p>
  );
}

export function AuthForm({ mode, action }: AuthFormProps) {
  const isRegister = mode === "register";
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status !== "error" || isPending) {
      return;
    }

    const firstInvalid = formRef.current?.querySelector<HTMLInputElement>(
      '[aria-invalid="true"]',
    );
    const errorSummary = formRef.current?.querySelector<HTMLElement>(
      "[data-auth-error]",
    );

    (firstInvalid ?? errorSummary)?.focus();
  }, [isPending, state]);

  const emailError = state.errors.email;
  const passwordError = state.errors.password;
  const nameError = state.errors.name;
  const confirmationError = state.errors.confirmPassword;
  const emailId = `${mode}-email`;
  const passwordId = `${mode}-password`;
  const nameId = `${mode}-name`;
  const confirmationId = `${mode}-confirm-password`;

  function normalizeEmail() {
    setEmail((current) => current.trim().toLowerCase());
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-busy={isPending}
      className="space-y-5"
    >
      <fieldset disabled={isPending} className="space-y-5">
        {isRegister ? (
          <div>
            <Label htmlFor={nameId}>Full name</Label>
            <Input
              id={nameId}
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Alex Morgan"
              minLength={2}
              maxLength={80}
              required
              aria-invalid={Boolean(nameError)}
              aria-describedby={descriptionIds(
                nameError ? `${nameId}-error` : undefined,
              )}
              className="mt-2 h-11"
            />
            <FieldError id={`${nameId}-error`} message={nameError} />
          </div>
        ) : null}

        <div>
          <Label htmlFor={emailId}>Email address</Label>
          <Input
            id={emailId}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={normalizeEmail}
            placeholder="you@company.com"
            maxLength={254}
            required
            aria-invalid={Boolean(emailError)}
            aria-describedby={descriptionIds(
              emailError ? `${emailId}-error` : undefined,
            )}
            className="mt-2 h-11"
          />
          <FieldError id={`${emailId}-error`} message={emailError} />
        </div>

        <div>
          <Label htmlFor={passwordId}>Password</Label>
          <div className="relative mt-2">
            <Input
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isRegister ? "new-password" : "current-password"}
              placeholder={isRegister ? "At least 8 characters" : "Enter your password"}
              minLength={8}
              maxLength={128}
              required
              aria-invalid={Boolean(passwordError)}
              aria-describedby={descriptionIds(
                passwordError ? `${passwordId}-error` : undefined,
                isRegister ? `${passwordId}-hint` : undefined,
              )}
              className="h-11 pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute top-1 right-1 grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          {isRegister ? (
            <p id={`${passwordId}-hint`} className="pt-1.5 text-xs text-muted-foreground">
              Use at least 8 characters.
            </p>
          ) : null}
          <FieldError id={`${passwordId}-error`} message={passwordError} />
        </div>

        {isRegister ? (
          <div>
            <Label htmlFor={confirmationId}>Confirm password</Label>
            <div className="relative mt-2">
              <Input
                id={confirmationId}
                name="confirmPassword"
                type={showConfirmation ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Enter your password again"
                minLength={8}
                maxLength={128}
                required
                aria-invalid={Boolean(confirmationError)}
                aria-describedby={descriptionIds(
                  confirmationError ? `${confirmationId}-error` : undefined,
                )}
                className="h-11 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowConfirmation((current) => !current)}
                aria-label={
                  showConfirmation ? "Hide confirmed password" : "Show confirmed password"
                }
                aria-pressed={showConfirmation}
                className="absolute top-1 right-1 grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showConfirmation ? (
                  <EyeOff aria-hidden="true" className="size-4" />
                ) : (
                  <Eye aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
            <FieldError id={`${confirmationId}-error`} message={confirmationError} />
          </div>
        ) : null}
      </fieldset>

      {state.status === "error" && state.message ? (
        <div
          data-auth-error
          tabIndex={-1}
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm leading-5 text-destructive outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
        >
          {state.message}
        </div>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isPending}
        className="h-11 w-full gap-2 px-4 text-[15px]"
      >
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <ArrowRight aria-hidden="true" className="size-4" />
        )}
        {isPending
          ? isRegister
            ? "Creating your account…"
            : "Signing you in…"
          : isRegister
            ? "Create account"
            : "Sign in"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {isRegister ? "Already have an account?" : "New to RosterIQ?"}{" "}
        <Link
          href={isRegister ? "/login" : "/register"}
          className="font-medium text-primary underline-offset-4 transition-colors hover:text-primary/80 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
