import "server-only";

import {
  executeSql,
  lockTransaction,
  queryRow,
  withTransaction,
  type DatabaseRow,
} from "@backend/lib/database";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
};

export type UserRecord = AuthUser & {
  passwordHash: string;
  createdAt: string;
};

export type SessionRecord = {
  id: string;
  userId: string;
  expiresAt: number;
  createdAt: string;
};

let authSchemaPromise: Promise<void> | undefined;

export async function ensureAuthSchema(): Promise<void> {
  if (authSchemaPromise) {
    return authSchemaPromise;
  }

  authSchemaPromise = withTransaction(async () => {
    await lockTransaction(674820);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
    await executeSql(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at BIGINT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
    await executeSql("CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id)");
    await executeSql("CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at)");
  }).catch((error: unknown) => {
    authSchemaPromise = undefined;
    throw error;
  });

  return authSchemaPromise;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "DuplicateEmailError";
  }
}

export async function findUserByEmail(email: string): Promise<UserRecord | undefined> {
  await ensureAuthSchema();
  const row = await queryRow<UserRecord & DatabaseRow>(
    `SELECT id, email, name, password_hash AS "passwordHash", created_at AS "createdAt"
     FROM users
     WHERE email = ?`,
    [email],
  );

  if (!row) {
    return undefined;
  }

  // node:sqlite returns null-prototype rows; create a plain object so this
  // data can also cross a Server-to-Client Component boundary.
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.passwordHash,
    createdAt: row.createdAt,
  };
}

async function insertUserRecordAsync(user: UserRecord): Promise<void> {
  await executeSql(
    `INSERT INTO users (id, email, name, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [user.id, user.email, user.name, user.passwordHash, user.createdAt],
  );
}

function mapDuplicateEmail(error: unknown): never {
  const databaseError = error as {
    code?: unknown;
    constraint?: unknown;
    errcode?: unknown;
    message?: unknown;
  } | null;

  if (
    (databaseError?.errcode === 2067 &&
      typeof databaseError.message === "string" &&
      databaseError.message.includes("users.email")) ||
    (databaseError?.code === "23505" &&
      databaseError.constraint === "users_email_key")
  ) {
    throw new DuplicateEmailError();
  }

  throw error;
}

export async function insertUser(user: UserRecord): Promise<void> {
  await ensureAuthSchema();
  try {
    await insertUserRecordAsync(user);
  } catch (error) {
    mapDuplicateEmail(error);
  }
}

export async function insertInitialUser(user: UserRecord): Promise<boolean> {
  await ensureAuthSchema();
  try {
    return await withTransaction(async () => {
      await lockTransaction(674821);
      const existing = await queryRow<{ count: number | string } & DatabaseRow>(
        "SELECT COUNT(*) AS count FROM users",
      );
      if (Number(existing?.count ?? 0) > 0) {
        return false;
      }

      await insertUserRecordAsync(user);
      return true;
    });
  } catch (error) {
    mapDuplicateEmail(error);
  }
}

export async function insertSession(session: SessionRecord): Promise<void> {
  await ensureAuthSchema();
  await executeSql(
    `INSERT INTO sessions (id, user_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [session.id, session.userId, session.expiresAt, session.createdAt],
  );
}

export async function findSessionUser(
  sessionId: string,
  now: number,
): Promise<AuthUser | undefined> {
  await ensureAuthSchema();
  const row = await queryRow<AuthUser & DatabaseRow>(
    `SELECT users.id, users.name, users.email
     FROM sessions
     INNER JOIN users ON users.id = sessions.user_id
     WHERE sessions.id = ? AND sessions.expires_at > ?`,
    [sessionId, now],
  );

  if (!row) {
    return undefined;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
  };
}

export async function deleteSession(sessionId: string): Promise<void> {
  await ensureAuthSchema();
  await executeSql("DELETE FROM sessions WHERE id = ?", [sessionId]);
}

export async function deleteExpiredSessions(now: number): Promise<void> {
  await ensureAuthSchema();
  await executeSql("DELETE FROM sessions WHERE expires_at <= ?", [now]);
}
