import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.js";
import { queueMessage, scheduleMessage, passTurn, getDueMessages, getTurnState } from "./turns.js";

test("scheduling y pass-turn entregan el conjunto correcto", () => {
  const db = openDb(":memory:");
  const a = queueMessage(db, "u1", "u2", "hola"); // se programa 'next' (turno 2)
  const b = queueMessage(db, "u1", "u3", "luego"); // se programa +2 (turno 3)
  const c = queueMessage(db, "u1", "u4", "espera"); // se paraliza

  scheduleMessage(db, a, { kind: "next" });
  scheduleMessage(db, b, { kind: "in", turns: 2 });
  scheduleMessage(db, c, { kind: "hold" });

  assert.equal(getDueMessages(db).length, 0, "nada vence antes de pasar turno");

  assert.equal(passTurn(db), 2);
  let due = getDueMessages(db).map((m) => m.id);
  assert.deepEqual(due, [a], "solo el programado para 'next' vence en el turno 2");

  // marcamos entregado a mano (delivery.ts lo hace en runtime)
  db.prepare("UPDATE messages SET status='delivered' WHERE id=?").run(a);

  assert.equal(passTurn(db), 3);
  due = getDueMessages(db).map((m) => m.id);
  assert.deepEqual(due, [b], "el +2 vence en el turno 3; el paralizado nunca");
  assert.equal(getTurnState(db).deadline, null, "pasar turno limpia la deadline");
});
