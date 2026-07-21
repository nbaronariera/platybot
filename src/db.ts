// Abre la BD sqlite y aplica el esquema. better-sqlite3 es síncrono: perfecto
// para un único proceso autohospedado (nada de callbacks/pools).

import Database from "better-sqlite3";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const schemaPath = fileURLToPath(new URL("./schema.sql", import.meta.url));

export type DB = Database.Database;

export function openDb(path: string): DB {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL"); // más seguro ante caídas
  db.pragma("foreign_keys = ON");
  db.exec(readFileSync(schemaPath, "utf8"));
  migrateStats(db);
  return db;
}

// Migra la tabla ancha legacy `stats` (6 columnas fijas) al modelo clave-valor `player_stats`.
// Idempotente: si `stats` ya no existe (BD nueva o ya migrada), no hace nada.
const LEGACY_STAT_COLUMNS = [
  "health",
  "money",
  "victories",
  "defeats",
  "enemy_kills",
  "allied_deaths",
] as const;

export function migrateStats(db: DB): void {
  const cols = db.prepare("PRAGMA table_info(stats)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "health")) return; // no es la tabla ancha legacy
  const rows = db.prepare("SELECT * FROM stats").all() as Record<string, number | string>[];
  const insert = db.prepare(
    "INSERT OR IGNORE INTO player_stats (player_id, field, value) VALUES (?, ?, ?)",
  );
  db.transaction(() => {
    for (const row of rows) {
      for (const field of LEGACY_STAT_COLUMNS) {
        insert.run(row.player_id, field, row[field]);
      }
    }
    db.exec("DROP TABLE stats");
  })();
}

// Helpers de settings (clave/valor).
export function getSetting(db: DB, key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string | null }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(db: DB, key: string, value: string | null): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, value);
}
