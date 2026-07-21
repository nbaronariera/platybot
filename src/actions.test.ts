import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.js";
import { setMailbox } from "./mailboxes.js";
import { recordAction, allSubmitted, submittersOfTurn, claimUmpireNotice, pendingPlayers } from "./actions.js";

test("acciones: cuenta, completitud, reemplazo y aviso único", () => {
  const db = openDb(":memory:");
  setMailbox(db, "p1", "c1", "g");
  setMailbox(db, "p2", "c2", "g");

  recordAction(db, "p1", "Ana", "Rojo", "avanzo");
  assert.equal(allSubmitted(db, 1), false, "falta p2");

  // reenvío del mismo jugador reemplaza, no duplica
  recordAction(db, "p1", "Ana", "Rojo", "cambio de idea");
  assert.equal(submittersOfTurn(db, 1).length, 1);

  recordAction(db, "p2", "Beto", "Azul", "defiendo");
  assert.equal(allSubmitted(db, 1), true, "ya enviaron todos");

  // el aviso al umpire solo se reclama una vez
  assert.equal(claimUmpireNotice(db), true);
  assert.equal(claimUmpireNotice(db), false, "segunda vez no");
});

test("los muertos se excluyen del recuento del turno", () => {
  const db = openDb(":memory:");
  setMailbox(db, "p1", "c1", "g");
  setMailbox(db, "p2", "c2", "g"); // p2 estará "muerto"
  const dead = new Set(["p2"]);

  recordAction(db, "p1", "Ana", "Rojo", "avanzo");
  // solo p1 está vivo y ya envió → turno completo pese a que p2 no envió
  assert.equal(allSubmitted(db, 1, dead), true);
  assert.deepEqual(pendingPlayers(db, 1, dead), [], "p2 muerto no cuenta como pendiente");
});
