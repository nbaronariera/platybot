import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb, migrateStats } from "./db.js";
import { adjustStat, defineField, getStats, listFields, removeField, setStat } from "./stats.js";

function valueOf(db: ReturnType<typeof openDb>, playerId: string, field: string): number {
  const s = getStats(db, playerId).find((x) => x.field.name === field);
  return s?.value ?? NaN;
}

test("define + adjust parte del default y suma el delta", () => {
  const db = openDb(":memory:");
  defineField(db, "fuel", "Combustible", 50);
  adjustStat(db, "u1", "fuel", -10);
  assert.equal(valueOf(db, "u1", "fuel"), 40, "50 default - 10 = 40");
  setStat(db, "u1", "fuel", 5);
  assert.equal(valueOf(db, "u1", "fuel"), 5);
});

test("un jugador sin fila reporta el default del campo", () => {
  const db = openDb(":memory:");
  defineField(db, "hull", "Casco", 100);
  assert.equal(valueOf(db, "nuevo", "hull"), 100);
});

test("removeField limpia definición y valores", () => {
  const db = openDb(":memory:");
  defineField(db, "ammo", "Munición", 0);
  adjustStat(db, "u1", "ammo", 3);
  assert.ok(removeField(db, "ammo"));
  assert.ok(!listFields(db).some((f) => f.name === "ammo"), "campo desaparece");
  assert.equal(removeField(db, "ammo"), false, "borrar de nuevo no cambia nada");
});

test("migrateStats copia la tabla legacy y la elimina", () => {
  const db = openDb(":memory:"); // ya trae stat_fields sembrados + player_stats vacío
  // Simula una BD pre-migración: recrea la tabla ancha legacy con datos.
  db.exec(
    "CREATE TABLE stats (player_id TEXT PRIMARY KEY, enemy_kills INTEGER, allied_deaths INTEGER," +
      " victories INTEGER, defeats INTEGER, money INTEGER, health INTEGER)",
  );
  db.prepare("INSERT INTO stats VALUES ('u1', 2, 1, 3, 0, 500, 80)").run();

  migrateStats(db);

  assert.equal(valueOf(db, "u1", "money"), 500);
  assert.equal(valueOf(db, "u1", "health"), 80);
  assert.equal(valueOf(db, "u1", "enemy_kills"), 2);
  const legacy = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='stats'").get();
  assert.equal(legacy, undefined, "la tabla legacy se elimina");
});
