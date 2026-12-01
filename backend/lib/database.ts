import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";

type SqlValue = string | number | bigint | null | Uint8Array;

export type DatabaseRow = Record<string, unknown>;

type SqliteStatement = {
  get(...parameters: SqlValue[]): unknown;
  all(...parameters: SqlValue[]): unknown[];
  run(...parameters: SqlValue[]): { changes?: number };
};

type SqliteDatabase = {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
};

type DatabaseContext = PoolClient | { kind: "sqlite" };
type DatabaseOperation<T> = () => Promise<T>;

type DatabaseResult = {
  rows: DatabaseRow[];
  rowCount: number;
};

const transactionContext = new AsyncLocalStorage<DatabaseContext>();
let sqliteDatabase: SqliteDatabase | undefined;
let pool: Pool | undefined;
let sqliteTransactionTail: Promise<void> = Promise.resolve();

export function validateDatabaseConfiguration(
  nodeEnvironment = process.env.NODE_ENV,
  databaseUrl = process.env.DATABASE_URL,
): void {
  if (nodeEnvironment === "production" && !databaseUrl) {
    throw new Error(
      "DATABASE_URL must be configured in production. SQLite is only supported for local development and tests.",
    );
  }
}

function openSqliteDatabase(): SqliteDatabase {
  if (sqliteDatabase) {
    return sqliteDatabase;
  }

  const sqlite = process.getBuiltinModule("node:sqlite") as
    | { DatabaseSync?: new (databasePath: string) => SqliteDatabase }
    | undefined;

  if (!sqlite?.DatabaseSync) {
    throw new Error(
      "node:sqlite is unavailable. Set DATABASE_URL to a PostgreSQL database or use Node.js 26 or newer.",
    );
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

  sqliteDatabase = new sqlite.DatabaseSync(databasePath);
  sqliteDatabase.exec("PRAGMA foreign_keys = ON;");
  sqliteDatabase.exec("PRAGMA busy_timeout = 5000;");

  try {
    sqliteDatabase.exec("PRAGMA journal_mode = WAL;");
  } catch {
    console.warn("SQLite WAL mode is unavailable; using the default journal mode.");
  }

  return sqliteDatabase;
}

function getPool(): Pool {
  validateDatabaseConfiguration();

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
    });
    attachDatabasePool(pool);
  }

  return pool;
}

function toPostgresPlaceholders(sql: string): string {
  let parameterIndex = 0;
  return sql.replace(/\?/g, () => `$${++parameterIndex}`);
}

async function execute(sql: string, parameters: SqlValue[] = []): Promise<DatabaseResult> {
  validateDatabaseConfiguration();

  const context = transactionContext.getStore();

  if (context && "kind" in context && context.kind === "sqlite") {
    const statement = openSqliteDatabase().prepare(sql);
    if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql)) {
      const result = statement.all(...parameters);
      return { rows: result as DatabaseRow[], rowCount: result.length };
    }

    const result = statement.run(...parameters);
    return { rows: [], rowCount: Number(result.changes ?? 0) };
  }

  if (!process.env.DATABASE_URL) {
    const sqlite = openSqliteDatabase();
    const statement = sqlite.prepare(sql);
    if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql)) {
      const result = statement.all(...parameters);
      return { rows: result as DatabaseRow[], rowCount: result.length };
    }

    const result = statement.run(...parameters);
    return { rows: [], rowCount: Number(result.changes ?? 0) };
  }

  const queryable = context && "query" in context ? context : getPool();
  const result = await queryable.query(
    toPostgresPlaceholders(sql),
    parameters as unknown[],
  );
  return {
    rows: result.rows as DatabaseRow[],
    rowCount: result.rowCount ?? 0,
  };
}

export async function queryRows<T extends DatabaseRow>(
  sql: string,
  parameters: SqlValue[] = [],
): Promise<T[]> {
  const result = await execute(sql, parameters);
  return result.rows.map((row) => ({ ...row })) as T[];
}

export async function queryRow<T extends DatabaseRow>(
  sql: string,
  parameters: SqlValue[] = [],
): Promise<T | undefined> {
  const result = await execute(sql, parameters);
  const row = result.rows[0];
  return row ? ({ ...row } as T) : undefined;
}

export async function executeSql(
  sql: string,
  parameters: SqlValue[] = [],
): Promise<number> {
  const result = await execute(sql, parameters);
  return result.rowCount;
}

export async function executeSqlScript(sql: string): Promise<void> {
  validateDatabaseConfiguration();

  if (!process.env.DATABASE_URL) {
    openSqliteDatabase().exec(sql);
    return;
  }

  const context = transactionContext.getStore();
  const queryable = context && "query" in context ? context : getPool();
  await queryable.query(sql);
}

export async function withTransaction<T>(
  operation: DatabaseOperation<T>,
): Promise<T> {
  validateDatabaseConfiguration();
  const context = transactionContext.getStore();
  if (context) {
    return operation();
  }

  if (!process.env.DATABASE_URL) {
    let release!: () => void;
    const previous = sqliteTransactionTail;
    sqliteTransactionTail = new Promise<void>((resolveTransaction) => {
      release = resolveTransaction;
    });
    await previous;

    let began = false;
    try {
      const sqlite = openSqliteDatabase();
      sqlite.exec("BEGIN IMMEDIATE");
      began = true;
      const result = await transactionContext.run({ kind: "sqlite" }, operation);
      sqlite.exec("COMMIT");
      began = false;
      return result;
    } catch (error) {
      if (began) {
        try {
          openSqliteDatabase().exec("ROLLBACK");
        } catch (rollbackError) {
          console.error("SQLite transaction rollback failed.", rollbackError);
        }
      }
      throw error;
    } finally {
      release();
    }
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await transactionContext.run(client, operation);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function lockTransaction(key: number): Promise<void> {
  if (process.env.DATABASE_URL) {
    await executeSql("SELECT pg_advisory_xact_lock(?)", [key]);
  }
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function closeDatabaseForTests(): void {
  sqliteDatabase?.close();
  sqliteDatabase = undefined;
  if (pool) {
    void pool.end();
    pool = undefined;
  }
}
