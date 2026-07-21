// Buzones: un canal del servidor que un usuario registra como suyo.

import type { DB } from "./db.js";

export function setMailbox(db: DB, userId: string, channelId: string, guildId: string): void {
  db.prepare(
    "INSERT INTO mailboxes (user_id, channel_id, guild_id, created_at) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(user_id) DO UPDATE SET channel_id = excluded.channel_id",
  ).run(userId, channelId, guildId, Date.now());
}

export function getMailbox(db: DB, userId: string): string | null {
  const row = db.prepare("SELECT channel_id FROM mailboxes WHERE user_id = ?").get(userId) as
    | { channel_id: string }
    | undefined;
  return row?.channel_id ?? null;
}

// Participantes = todos los que tienen buzón registrado.
export function listParticipants(db: DB): string[] {
  return (db.prepare("SELECT user_id FROM mailboxes").all() as { user_id: string }[]).map(
    (r) => r.user_id,
  );
}
