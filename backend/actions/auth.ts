"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  authenticateUser,
  createSession,
  deleteCurrentSession,
  hashPassword,
} from "@backend/lib/auth";
import {
  DuplicateEmailError,
  findUserByEmail,
  insertInitialUser,
} from "@backend/lib/auth-db";

export type AuthField = "name" | "email" | "password" | "confirmPassword";

export type AuthActionState = {
  status: "idle" | "error";
  message: string;
  errors: Partial<Record<AuthField, string>>;
};

const AUTH_FIELDS: AuthField[] = [
  "name",
  "email",
  "password",
  "confirmPassword",
];

const emailSchema = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address.")
  .max(254, "Email must be 254 characters or fewer.")
  .email("Enter a valid email address.");

const passwordSchema = z
  .string({ error: "Enter your password." })
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be 128 characters or fewer.");

const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

const registerSchema = z
  .object({
    name: z
      .string({ error: "Enter your name." })
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must be 80 characters or fewer.")
      .refine(
        (name) => !/[\u0000-\u001F\u007F]/.test(name),
        "Name cannot contain control characters.",
      ),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z
      .string({ error: "Confirm your password." })
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .superRefine((data, context) => {
    if (data.password !== data.confirmPassword) {
      context.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

const GENERIC_LOGIN_ERROR = "Email or password is incorrect.";
const GENERIC_REGISTER_ERROR =
  "We couldn't create an account with those details. Try signing in or use a different email.";
const WORKSPACE_ALREADY_CONFIGURED_ERROR =
  "This workspace already has an owner account. Sign in with that account instead.";
const GENERIC_AUTH_ERROR =
  "We couldn't complete that request right now. Please try again.";

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_EMAIL_ATTEMPTS = 8;
const MAX_IP_ATTEMPTS = 30;
const MAX_KEYS_PER_ATTEMPT_MAP = 1000;

type AttemptRecord = {
  count: number;
  resetAt: number;
};

const emailAttempts = new Map<string, AttemptRecord>();
const ipAttempts = new Map<string, AttemptRecord>();

function pruneExpiredAttempts(
  attempts: Map<string, AttemptRecord>,
  now: number,
): void {
  for (const [key, record] of attempts) {
    if (record.resetAt <= now) {
      attempts.delete(key);
    }
  }
}

function retryAfterFor(
  attempts: Map<string, AttemptRecord>,
  key: string,
  limit: number,
  now: number,
): number {
  const record = attempts.get(key);

  if (!record) {
    return 0;
  }

  if (record.resetAt <= now) {
    attempts.delete(key);
    return 0;
  }

  return record.count >= limit
    ? Math.max(1, Math.ceil((record.resetAt - now) / 1000))
    : 0;
}

function getRetryAfter(email: string, ip: string): number {
  const now = Date.now();
  pruneExpiredAttempts(emailAttempts, now);
  pruneExpiredAttempts(ipAttempts, now);

  return Math.max(
    retryAfterFor(emailAttempts, email, MAX_EMAIL_ATTEMPTS, now),
    retryAfterFor(ipAttempts, ip, MAX_IP_ATTEMPTS, now),
  );
}

function recordAttempt(
  attempts: Map<string, AttemptRecord>,
  key: string,
  now: number,
): void {
  const current = attempts.get(key);

  if (current && current.resetAt > now) {
    current.count += 1;
    return;
  }

  if (attempts.size >= MAX_KEYS_PER_ATTEMPT_MAP) {
    const oldestKey = attempts.keys().next().value;
    if (oldestKey !== undefined) {
      attempts.delete(oldestKey);
    }
  }

  attempts.set(key, {
    count: 1,
    resetAt: now + ATTEMPT_WINDOW_MS,
  });
}

function recordFailedAttempt(email: string, ip: string): void {
  const now = Date.now();
  pruneExpiredAttempts(emailAttempts, now);
  pruneExpiredAttempts(ipAttempts, now);
  recordAttempt(emailAttempts, email, now);
  recordAttempt(ipAttempts, ip, now);
}

function clearFailedAttempts(email: string): void {
  emailAttempts.delete(email);
}

async function getClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwardedFor = requestHeaders.get("x-forwarded-for");
  const ip =
    forwardedFor?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "unknown";

  return ip.slice(0, 128);
}

function rateLimitState(retryAfterSeconds: number): AuthActionState {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return {
    status: "error",
    message: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    errors: {},
  };
}

function validationState(error: z.ZodError): AuthActionState {
  const errors: AuthActionState["errors"] = {};

  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || !AUTH_FIELDS.includes(field as AuthField)) {
      continue;
    }

    const authField = field as AuthField;
    errors[authField] ??= issue.message;
  }

  return {
    status: "error",
    message: "Please check the highlighted fields and try again.",
    errors,
  };
}

export async function loginAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const result = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!result.success) {
    return validationState(result.error);
  }

  const { email, password } = result.data;
  const ip = await getClientIp();
  const retryAfter = getRetryAfter(email, ip);

  if (retryAfter > 0) {
    return rateLimitState(retryAfter);
  }

  try {
    const user = await authenticateUser(email, password);

    if (!user) {
      recordFailedAttempt(email, ip);
      return { status: "error", message: GENERIC_LOGIN_ERROR, errors: {} };
    }

    await createSession(user.id);
  } catch (error) {
    console.error("Sign-in failed.", error);
    recordFailedAttempt(email, ip);
    return { status: "error", message: GENERIC_AUTH_ERROR, errors: {} };
  }

  clearFailedAttempts(email);
  redirect("/dashboard");
}

export async function registerAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const result = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!result.success) {
    return validationState(result.error);
  }

  const { name, email, password } = result.data;
  const ip = await getClientIp();
  const retryAfter = getRetryAfter(email, ip);

  if (retryAfter > 0) {
    return rateLimitState(retryAfter);
  }

  let userId: string;

  try {
    const passwordHash = await hashPassword(password);

    if (await findUserByEmail(email)) {
      recordFailedAttempt(email, ip);
      return {
        status: "error",
        message: GENERIC_REGISTER_ERROR,
        errors: {},
      };
    }

    userId = randomUUID();
    const inserted = await insertInitialUser({
      id: userId,
      email,
      name,
      passwordHash,
      createdAt: new Date().toISOString(),
    });
    if (!inserted) {
      recordFailedAttempt(email, ip);
      return {
        status: "error",
        message: WORKSPACE_ALREADY_CONFIGURED_ERROR,
        errors: {},
      };
    }
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      recordFailedAttempt(email, ip);
      return {
        status: "error",
        message: GENERIC_REGISTER_ERROR,
        errors: {},
      };
    }

    console.error("Registration failed.", error);
    recordFailedAttempt(email, ip);
    return { status: "error", message: GENERIC_AUTH_ERROR, errors: {} };
  }

  try {
    await createSession(userId);
  } catch (error) {
    console.error("Could not start the registration session.", error);
    recordFailedAttempt(email, ip);
    return { status: "error", message: GENERIC_AUTH_ERROR, errors: {} };
  }

  clearFailedAttempts(email);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await deleteCurrentSession();
  redirect("/login");
}
