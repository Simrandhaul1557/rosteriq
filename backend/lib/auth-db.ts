import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type SqlValue = string | number | bigint | null | Uint8Array;

export type SqliteStatement = {
  get(...parameters: SqlValue[]): unknown;
  all(...parameters: SqlValue[]): unknown[];
  run(...parameters: SqlValue[]): unknown;
};

export type SqliteDatabase = {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
};

type DatabaseSyncConstructor = new (databasePath: string) => SqliteDatabase;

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

let database: SqliteDatabase | undefined;

function openDatabase(databasePath: string): SqliteDatabase {
  // The installed Node types predate node:sqlite, while the app runs on Node 26.
  // getBuiltinModule keeps this boundary typed without adding a dependency.
  const sqlite = process.getBuiltinModule("node:sqlite") as
    | { DatabaseSync?: DatabaseSyncConstructor }
    | undefined;

  if (!sqlite?.DatabaseSync) {
    throw new Error("node:sqlite is unavailable. This app requires Node.js 26 or newer.");
  }

  return new sqlite.DatabaseSync(databasePath);
}

export function getDatabase(): SqliteDatabase {
  if (database) {
    return database;
  }

  const configuredPath = process.env.ROSTERIQ_DB_PATH;
  const databasePath = configuredPath
    ? configuredPath === ":memory:"
      ? configuredPath
      : resolve(configuredPath)
    : resolve(process.cwd(), ".data", "rosteriq.sqlite");

  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const connection = openDatabase(databasePath);

  try {
    connection.exec("PRAGMA foreign_keys = ON;");
    connection.exec("PRAGMA busy_timeout = 5000;");

    try {
      connection.exec("PRAGMA journal_mode = WAL;");
    } catch {
      console.warn("SQLite WAL mode is unavailable; using the default journal mode.");
    }

    connection.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
    `);
  } catch (error) {
    connection.close();
    throw error;
  }

  database = connection;
  return connection;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "DuplicateEmailError";
  }
}

export function findUserByEmail(email: string): UserRecord | undefined {
  const row = getDatabase()
    .prepare(
      `SELECT id, email, name, password_hash AS passwordHash, created_at AS createdAt
       FROM users
       WHERE email = ?`,
    )
    .get(email) as UserRecord | undefined;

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

function insertUserRecord(user: UserRecord): void {
  getDatabase()
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(user.id, user.email, user.name, user.passwordHash, user.createdAt);
}

function mapDuplicateEmail(error: unknown): never {
  const sqliteError = error as { errcode?: unknown; message?: unknown } | null;

  if (
    sqliteError?.errcode === 2067 &&
    typeof sqliteError.message === "string" &&
    sqliteError.message.includes("users.email")
  ) {
    throw new DuplicateEmailError();
  }

  throw error;
}

export function insertUser(user: UserRecord): void {
  try {
    insertUserRecord(user);
  } catch (error) {
    mapDuplicateEmail(error);
  }
}

export function insertInitialUser(user: UserRecord): boolean {
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");

  try {
    const existing = database.prepare("SELECT COUNT(*) AS count FROM users").get() as
      | { count: number }
      | undefined;
    if ((existing?.count ?? 0) > 0) {
      database.exec("COMMIT");
      return false;
    }

    insertUserRecord(user);
    database.exec("COMMIT");
    return true;
  } catch (error) {
    database.exec("ROLLBACK");
    mapDuplicateEmail(error);
  }
}

export function insertSession(session: SessionRecord): void {
  getDatabase()
    .prepare(
      `INSERT INTO sessions (id, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(session.id, session.userId, session.expiresAt, session.createdAt);
}

export function findSessionUser(
  sessionId: string,
  now: number,
): AuthUser | undefined {
  const row = getDatabase()
    .prepare(
      `SELECT users.id, users.name, users.email
       FROM sessions
       INNER JOIN users ON users.id = sessions.user_id
       WHERE sessions.id = ? AND sessions.expires_at > ?`,
    )
    .get(sessionId, now) as AuthUser | undefined;

  if (!row) {
    return undefined;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
  };
}

export function deleteSession(sessionId: string): void {
  getDatabase().prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function deleteExpiredSessions(now: number): void {
  getDatabase()
    .prepare("DELETE FROM sessions WHERE expires_at <= ?")
    .run(now);
}
