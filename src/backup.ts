// Backups comprimidos y comprimibles: el audit se exporta de forma INCREMENTAL
// (solo filas nuevas desde el último backup) como JSONL gzipeado, para no saturar el
// canal. El snapshot completo de la BD es opcional y también va gzipeado.

import { AttachmentBuilder, type Client, type TextChannel } from "discord.js";
import { gzipSync } from "node:zlib";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DB } from "./db.js";
import { getSetting, setSetting } from "./db.js";

const KEY_LAST_AUDIT = "last_audit_backup_id";

interface AuditRow {
  id: number;
  actor_id: string;
  action: string;
  target: string | null;
  detail: string | null;
  created_at: number;
}

// Exporta el audit nuevo (filas con id > puntero) como JSONL gzipeado. NO avanza el
// puntero: eso lo hace el caller tras enviar con éxito. null si no hay nada nuevo.
export function exportIncrementalAudit(
  db: DB,
): { buffer: Buffer; name: string; newLastId: number } | null {
  const last = Number(getSetting(db, KEY_LAST_AUDIT) ?? "0");
  const rows = db.prepare("SELECT * FROM audit WHERE id > ? ORDER BY id").all(last) as AuditRow[];
  if (rows.length === 0) return null;
  const jsonl = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
  const buffer = gzipSync(Buffer.from(jsonl, "utf8"));
  const newLastId = rows[rows.length - 1]!.id;
  return { buffer, name: `audit-${last + 1}-${newLastId}.jsonl.gz`, newLastId };
}

// Snapshot completo y consistente de la BD (VACUUM INTO), gzipeado.
function fullSnapshot(db: DB): AttachmentBuilder {
  const tmp = join(tmpdir(), `platybot-${Date.now()}.db`);
  try {
    db.prepare("VACUUM INTO ?").run(tmp);
    const gz = gzipSync(readFileSync(tmp));
    return new AttachmentBuilder(gz, { name: `platybot-${new Date().toISOString().slice(0, 10)}.db.gz` });
  } finally {
    rmSync(tmp, { force: true });
  }
}

async function backupChannel(client: Client, channelId: string): Promise<TextChannel | null> {
  if (!channelId) return null;
  const ch = await client.channels.fetch(channelId).catch(() => null);
  return ch && ch.isTextBased() && !ch.isDMBased() ? (ch as TextChannel) : null;
}

// Ejecuta un backup. full=true añade el snapshot completo. Devuelve un resumen legible.
export async function runBackup(
  client: Client,
  db: DB,
  channelId: string,
  full: boolean,
): Promise<string> {
  const channel = await backupChannel(client, channelId);
  if (!channel) return "No backup channel configured (BACKUP_CHANNEL_ID).";

  const files: AttachmentBuilder[] = [];
  const audit = exportIncrementalAudit(db);
  if (audit) files.push(new AttachmentBuilder(audit.buffer, { name: audit.name }));
  if (full) files.push(fullSnapshot(db));

  if (files.length === 0) return "Nothing new to back up.";

  await channel.send({
    content: `🗄️ ${full ? "Full" : "Incremental"} backup — ${new Date().toISOString()}`,
    files,
  });
  // Advance the pointer only after a successful send.
  if (audit) setSetting(db, KEY_LAST_AUDIT, String(audit.newLastId));
  return `Backup sent (${files.length} file(s)).`;
}

// Backups automáticos periódicos (incrementales).
export function startBackupScheduler(client: Client, db: DB, channelId: string, intervalHours: number): void {
  if (intervalHours <= 0 || !channelId) return;
  setInterval(
    () => void runBackup(client, db, channelId, false).catch((e) => console.error("backup:", e)),
    intervalHours * 3600_000,
  );
}
