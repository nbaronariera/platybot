// Log de auditoría append-only. Cada mutación llama logAction().

import type { DB } from "./db.js";

export function logAction(
  db: DB,
  actorId: string,
  action: string,
  target?: string,
  detail?: unknown,
): void {
  db.prepare(
    "INSERT INTO audit (actor_id, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(actorId, action, target ?? null, detail ? JSON.stringify(detail) : null, Date.now());
}
