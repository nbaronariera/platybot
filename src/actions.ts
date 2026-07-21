// Acciones de turno enviadas por los jugadores al árbitro. Una por jugador y turno.

import type { DB } from "./db.js";
import { listParticipants } from "./mailboxes.js";
import { getTurnState } from "./turns.js";

export interface Action {
  turn: number;
  player_id: string;
  player_name: string;
  player_role: string;
  body: string;
  created_at: number;
}

// Registra (o reemplaza) la acción del jugador para el turno actual.
export function recordAction(
  db: DB,
  playerId: string,
  playerName: string,
  playerRole: string,
  body: string,
): number {
  const { current_turn } = getTurnState(db);
  db.prepare(
    "INSERT INTO actions (turn, player_id, player_name, player_role, body, created_at) " +
      "VALUES (?, ?, ?, ?, ?, ?) " +
      "ON CONFLICT(turn, player_id) DO UPDATE SET player_name = excluded.player_name, " +
      "player_role = excluded.player_role, body = excluded.body, created_at = excluded.created_at",
  ).run(current_turn, playerId, playerName, playerRole, body, Date.now());
  return current_turn;
}

export function submittersOfTurn(db: DB, turn: number): { player_id: string; player_name: string }[] {
  return db
    .prepare("SELECT player_id, player_name FROM actions WHERE turn = ? ORDER BY created_at")
    .all(turn) as { player_id: string; player_name: string }[];
}

// Participantes vivos = con buzón y sin el rol de muerto.
export function activeParticipants(db: DB, deadIds: Set<string> = new Set()): string[] {
  return listParticipants(db).filter((p) => !deadIds.has(p));
}

// ¿Han enviado todos los participantes VIVOS su acción de este turno?
export function allSubmitted(db: DB, turn: number, deadIds: Set<string> = new Set()): boolean {
  const active = activeParticipants(db, deadIds);
  if (active.length === 0) return false;
  const submitted = new Set(submittersOfTurn(db, turn).map((s) => s.player_id));
  return active.every((p) => submitted.has(p));
}

export function pendingPlayers(db: DB, turn: number, deadIds: Set<string> = new Set()): string[] {
  const submitted = new Set(submittersOfTurn(db, turn).map((s) => s.player_id));
  return activeParticipants(db, deadIds).filter((p) => !submitted.has(p));
}

// Marca que ya se avisó al umpire este turno (evita spam). Devuelve true si es la 1ª vez.
export function claimUmpireNotice(db: DB): boolean {
  const info = db
    .prepare("UPDATE turn_state SET umpire_notified = 1 WHERE id = 1 AND umpire_notified = 0")
    .run();
  return info.changes > 0;
}
