// Estado de turno global y programación de mensajes. Solo toca la BD (sin cliente
// de Discord) para que sea testeable y para que la recuperación tras caída sea trivial:
// el estado real está siempre en sqlite.

import type { DB } from "./db.js";

export interface TurnState {
  current_turn: number;
  deadline: number | null;
  umpire_notified: number;
}

export interface Message {
  id: number;
  sender_id: string;
  recipient_id: string;
  body: string;
  status: string;
  delivery_turn: number | null;
  created_at: number;
  delivered_at: number | null;
}

export function getTurnState(db: DB): TurnState {
  return db.prepare("SELECT current_turn, deadline, umpire_notified FROM turn_state WHERE id = 1").get() as TurnState;
}

// Nuevo mensaje sin filtrar, a la espera de que el manager lo programe.
export function queueMessage(db: DB, senderId: string, recipientId: string, body: string): number {
  const info = db
    .prepare(
      "INSERT INTO messages (sender_id, recipient_id, body, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    )
    .run(senderId, recipientId, body, Date.now());
  return Number(info.lastInsertRowid);
}

// Mensajes pendientes de filtrar o paralizados (lo que el manager debe revisar).
export function listPending(db: DB): Message[] {
  return db
    .prepare("SELECT * FROM messages WHERE status IN ('pending', 'held') ORDER BY created_at")
    .all() as Message[];
}

export type When = { kind: "next" } | { kind: "in"; turns: number } | { kind: "hold" };

// Programa la entrega de un mensaje. Devuelve false si el id no existe.
export function scheduleMessage(db: DB, id: number, when: When): boolean {
  const { current_turn } = getTurnState(db);
  if (when.kind === "hold") {
    const info = db
      .prepare("UPDATE messages SET status = 'held', delivery_turn = NULL WHERE id = ?")
      .run(id);
    return info.changes > 0;
  }
  const turn = when.kind === "next" ? current_turn + 1 : current_turn + when.turns;
  const info = db
    .prepare("UPDATE messages SET status = 'scheduled', delivery_turn = ? WHERE id = ?")
    .run(turn, id);
  return info.changes > 0;
}

// Avanza el turno global. No entrega nada por sí mismo: la entrega la hace el caller
// leyendo getDueMessages() (así una caída a mitad de entrega es recuperable).
export function passTurn(db: DB): number {
  const bump = db.transaction(() => {
    db.prepare(
      "UPDATE turn_state SET current_turn = current_turn + 1, deadline = NULL, umpire_notified = 0 WHERE id = 1",
    ).run();
    return getTurnState(db).current_turn;
  });
  return bump();
}

// Mensajes cuyo turno programado ya venció y siguen sin entregar. Idempotente: úsalo
// tanto al pasar turno como al arrancar (recupera entregas interrumpidas).
export function getDueMessages(db: DB): Message[] {
  const { current_turn } = getTurnState(db);
  return db
    .prepare("SELECT * FROM messages WHERE status = 'scheduled' AND delivery_turn <= ? ORDER BY id")
    .all(current_turn) as Message[];
}

export function markDelivered(db: DB, id: number): void {
  db.prepare("UPDATE messages SET status = 'delivered', delivered_at = ? WHERE id = ?").run(
    Date.now(),
    id,
  );
}

export function setDeadline(db: DB, epochMs: number | null): void {
  db.prepare("UPDATE turn_state SET deadline = ?, umpire_notified = 0 WHERE id = 1").run(epochMs);
}
