import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import { SCHEMA_SQL } from "./schema";
import { seedDatabase, seedMinimalDefaults } from "./seed";

const globalForDb = globalThis as unknown as {
  __tigapuluhsatuDb?: DatabaseSync;
};

export function createDatabase(dbPath?: string): DatabaseSync {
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
  const db = new DatabaseSync(target);
  if (target !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(SCHEMA_SQL);
  if (target === ":memory:") {
    seedDatabase(db);
  } else {
    seedMinimalDefaults(db);
  }
  return db;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__tigapuluhsatuDb) {
    globalForDb.__tigapuluhsatuDb = createDatabase();
  }
  return globalForDb.__tigapuluhsatuDb;
}
