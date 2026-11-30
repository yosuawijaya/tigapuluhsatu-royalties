import { DatabaseSync } from "node:sqlite";
import { Pool, type PoolClient } from "pg";
import fs from "fs";
import path from "path";
import { PG_SCHEMA_SQL, SCHEMA_SQL } from "./schema";
import { seedDatabase, seedMinimalDefaults } from "./seed";

export interface RunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface DbClient {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function translateSqlForPg(sql: string): string {
  let out = "";
  let idx = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === "?" && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }

  return out
    .replace(/datetime\('now'\)/gi, "NOW()")
    .replace(/date\('now'\)/gi, "CURRENT_DATE::text");
}

function shouldReturnId(sql: string): boolean {
  const trimmed = sql.trim();
  if (!/^INSERT\s+INTO\s+/i.test(trimmed)) return false;
  if (/\bRETURNING\b/i.test(trimmed)) return false;
  if (/^INSERT\s+INTO\s+app_settings\b/i.test(trimmed)) return false;
  return true;
}

function coercePgRow<T>(row: Record<string, unknown>): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) {
      result[k] = v.toISOString();
    } else if (
      typeof v === "string" &&
      /^-?\d+$/.test(v) &&
      (k === "cnt" ||
        k === "id" ||
        k.endsWith("_count") ||
        k === "streams" ||
        k === "total_streams")
    ) {
      result[k] = Number(v);
    } else {
      result[k] = v;
    }
  }
  return result as T;
}

class PgClientAdapter implements DbClient {
  constructor(private readonly runner: Pool | PoolClient) {}

  async all<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    const res = await this.runner.query(translateSqlForPg(sql), params);
    return res.rows.map((r) => coercePgRow<T>(r));
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | undefined> {
    const res = await this.runner.query(translateSqlForPg(sql), params);
    return res.rows[0] ? coercePgRow<T>(res.rows[0]) : undefined;
  }

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    let pgSql = translateSqlForPg(sql);
    if (shouldReturnId(pgSql)) {
      pgSql = `${pgSql.replace(/;\s*$/, "")} RETURNING id`;
    }
    const res = await this.runner.query(pgSql, params);
    const firstId = res.rows[0]?.id;
    return {
      lastInsertRowid: firstId !== undefined ? Number(firstId) : 0,
      changes: res.rowCount ?? 0,
    };
  }

  async exec(sql: string): Promise<void> {
    await this.runner.query(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.runner instanceof Pool) {
      const client = await this.runner.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(new PgClientAdapter(client));
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
    return fn(this);
  }

  async close(): Promise<void> {
    if (this.runner instanceof Pool) {
      await this.runner.end();
    }
  }
}

class SqliteClientAdapter implements DbClient {
  constructor(private readonly sqlite: DatabaseSync) {}

  async all<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    return this.sqlite.prepare(sql).all(...params) as T[];
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | undefined> {
    return this.sqlite.prepare(sql).get(...params) as T | undefined;
  }

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    const res = this.sqlite.prepare(sql).run(...params);
    return {
      lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      changes: Number(res.changes ?? 0),
    };
  }

  async exec(sql: string): Promise<void> {
    this.sqlite.exec(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    this.sqlite.exec("BEGIN IMMEDIATE;");
    try {
      const result = await fn(this);
      this.sqlite.exec("COMMIT;");
      return result;
    } catch (err) {
      this.sqlite.exec("ROLLBACK;");
      throw err;
    }
  }

  async close(): Promise<void> {
    this.sqlite.close();
  }
}

const globalForDb = globalThis as unknown as {
  __tigapuluhsatuDbPromise?: Promise<DbClient>;
};

export async function createDatabase(dbPath?: string): Promise<DbClient> {
  if (!dbPath && process.env.DATABASE_URL) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
    const client = new PgClientAdapter(pool);
    await client.exec(PG_SCHEMA_SQL);
    await seedMinimalDefaults(client);
    return client;
  }

  const defaultPath = process.env.SQLITE_PATH
    ? process.env.SQLITE_PATH
    : process.env.VERCEL
      ? "/tmp/tigapuluhsatu.db"
      : path.join(process.cwd(), "data", "tigapuluhsatu.db");
  const target = dbPath ?? defaultPath;

  if (target !== ":memory:") {
    const dir = path.dirname(target);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const sqlite = new DatabaseSync(target);
  if (target !== ":memory:") {
    sqlite.exec("PRAGMA journal_mode = WAL;");
  }
  sqlite.exec(SCHEMA_SQL);
  const client = new SqliteClientAdapter(sqlite);
  if (target === ":memory:") {
    await seedDatabase(client);
  } else {
    await seedMinimalDefaults(client);
  }
  return client;
}

export function getDb(): Promise<DbClient> {
  if (!globalForDb.__tigapuluhsatuDbPromise) {
    globalForDb.__tigapuluhsatuDbPromise = createDatabase();
  }
  return globalForDb.__tigapuluhsatuDbPromise;
}
