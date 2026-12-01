import "server-only";

import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";

import {
  deleteExpiredSessions,
  deleteSession,
  findSessionUser,
  findUserByEmail,
  insertSession,
  type AuthUser,
  type UserRecord,
} from "@backend/lib/auth-db";

export type { AuthUser } from "@backend/lib/auth-db";

const SESSION_COOKIE_NAME = "rosteriq_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const SESSION_CLEANUP_INTERVAL_MS = 60_000;

const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_SALT_LENGTH = 16;
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

let lastSessionCleanupAt = 0;
let dummyPasswordHash: Promise<string> | undefined;

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      PASSWORD_KEY_LENGTH,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAXMEM,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(PASSWORD_SALT_LENGTH);
  const derivedKey = await derivePasswordKey(password, salt);

  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    derivedKey.toString("base64url"),
  ].join("$");
}

function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  const parts = encodedHash.split("$");

  if (
    parts.length !== 6 ||
    parts[0] !== "scrypt" ||
    Number(parts[1]) !== SCRYPT_N ||
    Number(parts[2]) !== SCRYPT_R ||
    Number(parts[3]) !== SCRYPT_P ||
    !/^[A-Za-z0-9_-]{22}$/.test(parts[4]) ||
    !/^[A-Za-z0-9_-]{43}$/.test(parts[5])
  ) {
    return Promise.resolve(false);
  }

  const salt = Buffer.from(parts[4], "base64url");
  const expectedKey = Buffer.from(parts[5], "base64url");

  if (salt.length !== PASSWORD_SALT_LENGTH || expectedKey.length !== PASSWORD_KEY_LENGTH) {
    return Promise.resolve(false);
  }

  return derivePasswordKey(password, salt).then((candidateKey) =>
    timingSafeEqual(candidateKey, expectedKey),
  );
}

function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= hashPassword(randomBytes(32).toString("base64url"));
  return dummyPasswordHash;
}

function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AuthUser | null> {
  const user = await findUserByEmail(email);

  if (!user) {
    // Perform the same expensive derivation for unknown emails as for real users.
    await verifyPassword(password, await getDummyPasswordHash());
    return null;
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  return isValid ? toAuthUser(user) : null;
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function cleanExpiredSessionsOpportunistically(now: number): void {
  if (now - lastSessionCleanupAt < SESSION_CLEANUP_INTERVAL_MS) {
    return;
  }

  lastSessionCleanupAt = now;
  void deleteExpiredSessions(now).catch((error: unknown) => {
    console.error("Failed to clean up expired sessions.", error);
  });
}

export async function createSession(userId: string): Promise<void> {
  const now = Date.now();
  const token = randomBytes(32).toString("base64url");
  const sessionId = hashSessionToken(token);

  cleanExpiredSessionsOpportunistically(now);
  await insertSession({
    id: sessionId,
    userId,
    expiresAt: now + SESSION_MAX_AGE_SECONDS * 1000,
    createdAt: new Date(now).toISOString(),
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions(),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  // Session expiry and database reads must run per request, not during prerender.
  await connection();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token || token.length > 128) {
    return null;
  }

  const now = Date.now();
  cleanExpiredSessionsOpportunistically(now);

  return (await findSessionUser(hashSessionToken(token), now)) ?? null;
}

export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  try {
    if (token) {
      await deleteSession(hashSessionToken(token));
    }
  } catch (error) {
    console.error("Failed to delete the current session.", error);
    throw new Error("We couldn't sign you out. Please try again.");
  } finally {
    cookieStore.set(SESSION_COOKIE_NAME, "", {
      ...sessionCookieOptions(),
      maxAge: 0,
    });
  }
}
