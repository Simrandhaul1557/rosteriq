"use client";

import {
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

import type { RosterActionState } from "@backend/actions/dashboard";
import { cn } from "@frontend/lib/utils";

const initialState: RosterActionState = { status: "idle", message: "" };

type RosterAction = (
  previousState: RosterActionState,
  formData: FormData,
) => Promise<RosterActionState>;

export function Card({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "rounded-2xl border border-white/[0.07] bg-[#121512] p-4 sm:p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2 className="text-[14px] font-medium tracking-[-0.025em] text-[#e4e9dc]">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-[10px] leading-4 text-[#717c64]">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function StatusPill({
  children,
  tone = "muted",
  className,
}: {
  children: ReactNode;
  tone?: "green" | "amber" | "red" | "muted";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-medium",
        tone === "green" && "border-[#76b93c]/20 bg-[#76b93c]/10 text-[#b9e985]",
        tone === "amber" && "border-[#d6a54b]/20 bg-[#d6a54b]/10 text-[#e0bf7d]",
        tone === "red" && "border-[#ff8175]/20 bg-[#ff8175]/10 text-[#ff9f96]",
        tone === "muted" && "border-white/[0.07] bg-white/[0.025] text-[#929c86]",
        className,
      )}
    >
      <span
        className={cn(
          "size-1 rounded-full",
          tone === "green" && "bg-[#9ddd4f]",
          tone === "amber" && "bg-[#d6a54b]",
          tone === "red" && "bg-[#ff8175]",
          tone === "muted" && "bg-[#78836b]",
        )}
      />
      {children}
    </span>
  );
}

export function SubmitButton({
  children,
  className,
  disabled,
  title,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      title={title}
      className={cn(
        "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#a7e942] to-[#75a92d] px-3 text-[10px] font-semibold text-[#11160c] transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a7e942]/50 disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
    >
      {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
}: {
  action: RosterAction;
  children: ReactNode;
  className?: string;
  confirmMessage?: string;
}) {
  const [state, formAction] = useActionState(action, initialState);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (confirmMessage && !window.confirm(confirmMessage)) {
      event.preventDefault();
    }
  };

  return (
    <form action={formAction} onSubmit={handleSubmit} className={className}>
      {children}
      {state.status !== "idle" ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn(
            "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[10px] leading-4",
            state.status === "error"
              ? "border-[#ff8175]/15 bg-[#ff8175]/[0.05] text-[#e7a29b]"
              : "border-[#9ddd4f]/15 bg-[#9ddd4f]/[0.05] text-[#b9d993]",
          )}
        >
          {state.status === "error" ? (
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          )}
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function Field({
  label,
  children,
  className,
  hint,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  hint?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[9px] font-medium uppercase tracking-[0.1em] text-[#77816b]">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[9px] leading-4 text-[#626d56]">{hint}</span> : null}
    </label>
  );
}

export const controlClassName =
  "h-9 w-full rounded-lg border border-white/[0.075] bg-white/[0.025] px-2.5 text-[11px] text-[#dfe5d7] outline-none transition-colors placeholder:text-[#5f6954] focus:border-[#9bc943]/40 focus:bg-white/[0.035]";

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-5">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="roster-dialog-title"
        className={cn(
          "relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-white/[0.09] bg-[#151913] p-5 shadow-[0_30px_100px_rgba(0,0,0,0.65)] sm:max-w-[520px] sm:rounded-2xl",
          className,
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="roster-dialog-title" className="text-[16px] font-medium tracking-[-0.03em] text-[#eef2e8]">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-[10px] leading-4 text-[#7f8a72]">{description}</p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-full border border-white/[0.08] text-[#8d9780] transition-colors hover:bg-white/[0.04] hover:text-[#e2e8d9]"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/[0.08] px-5 py-10 text-center">
      <p className="text-[12px] font-medium text-[#cbd4c0]">{title}</p>
      <p className="mx-auto mt-1 max-w-[360px] text-[10px] leading-4 text-[#717c64]">{description}</p>
    </div>
  );
}
