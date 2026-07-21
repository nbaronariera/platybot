import { test } from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { openDb, setSetting } from "./db.js";
import { logAction } from "./audit.js";
import { exportIncrementalAudit } from "./backup.js";

test("export de audit incremental: solo filas nuevas y gzip válido", () => {
  const db = openDb(":memory:");
  logAction(db, "u", "a");
  logAction(db, "u", "b");
  logAction(db, "u", "c");

  const first = exportIncrementalAudit(db)!;
  assert.equal(first.newLastId, 3);
  const rows = gunzipSync(first.buffer).toString("utf8").trim().split("\n");
  assert.equal(rows.length, 3, "las 3 filas");
  assert.equal(JSON.parse(rows[0]!).action, "a");

  // simular que se envió: avanzamos el puntero
  setSetting(db, "last_audit_backup_id", String(first.newLastId));

  logAction(db, "u", "d");
  const second = exportIncrementalAudit(db)!;
  assert.equal(second.newLastId, 4);
  assert.equal(gunzipSync(second.buffer).toString("utf8").trim().split("\n").length, 1, "solo la nueva");

  setSetting(db, "last_audit_backup_id", String(second.newLastId));
  assert.equal(exportIncrementalAudit(db), null, "nada nuevo → null");
});
