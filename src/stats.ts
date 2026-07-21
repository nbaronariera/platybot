// Estadísticas por jugador con campos configurables por el árbitro (clave-valor).
// El nombre de campo es siempre un parámetro ligado, nunca se interpola en SQL.

import type { DB } from "./db.js";

export interface StatField {
  name: string;
  label: string;
  default_value: number;
}

const NAME_RE = /^[a-z0-9_]{1,32}$/;

export function isValidFieldName(name: string): boolean {
  return NAME_RE.test(name);
}

export function listFields(db: DB): StatField[] {
  return db
    .prepare("SELECT name, label, default_value FROM stat_fields ORDER BY position, name")
    .all() as StatField[];
}

export function isStatField(db: DB, name: string): boolean {
  return db.prepare("SELECT 1 FROM stat_fields WHERE name = ?").get(name) !== undefined;
}

// Crea o actualiza la definición de un campo. name ya validado por el caller.
export function defineField(db: DB, name: string, label: string, defaultValue: number): void {
  const pos =
    (db.prepare("SELECT MAX(position) AS m FROM stat_fields").get() as { m: number | null }).m ?? -1;
  db.prepare(
    "INSERT INTO stat_fields (name, label, default_value, position) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(name) DO UPDATE SET label = excluded.label, default_value = excluded.default_value",
  ).run(name, label, defaultValue, pos + 1);
}

// Elimina un campo y todos sus valores.
export function removeField(db: DB, name: string): boolean {
  const info = db.prepare("DELETE FROM stat_fields WHERE name = ?").run(name);
  db.prepare("DELETE FROM player_stats WHERE field = ?").run(name);
  return info.changes > 0;
}

// Valores del jugador: cada campo definido con su valor o el default si no tiene fila.
export function getStats(db: DB, playerId: string): { field: StatField; value: number }[] {
  const fields = listFields(db);
  const rows = db
    .prepare("SELECT field, value FROM player_stats WHERE player_id = ?")
    .all(playerId) as { field: string; value: number }[];
  const byField = new Map(rows.map((r) => [r.field, r.value]));
  return fields.map((field) => ({ field, value: byField.get(field.name) ?? field.default_value }));
}

// Suma delta (puede ser negativo). Si no había fila, parte del default del campo.
export function adjustStat(db: DB, playerId: string, field: string, delta: number): void {
  db.prepare(
    "INSERT INTO player_stats (player_id, field, value) " +
      "VALUES (?, ?, (SELECT default_value FROM stat_fields WHERE name = ?) + ?) " +
      "ON CONFLICT(player_id, field) DO UPDATE SET value = value + ?",
  ).run(playerId, field, field, delta, delta);
}

export function setStat(db: DB, playerId: string, field: string, value: number): void {
  db.prepare(
    "INSERT INTO player_stats (player_id, field, value) VALUES (?, ?, ?) " +
      "ON CONFLICT(player_id, field) DO UPDATE SET value = excluded.value",
  ).run(playerId, field, value);
}
