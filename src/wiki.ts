// Wiki: canales de Discord designados por el admin. Búsqueda por palabras (siempre) y
// respuesta con IA (RAG: recupera fragmentos por keywords y los pasa al LLM).
// ponytail: retrieval por keywords; embeddings/vector DB solo si el recall es pobre.

import type { Client, TextChannel } from "discord.js";
import type { DB } from "./db.js";
import type { Llm } from "./llm.js";

export function designateChannel(db: DB, channelId: string, guildId: string, addedBy: string): void {
  db.prepare(
    "INSERT OR IGNORE INTO wiki_channels (channel_id, guild_id, added_by, added_at) VALUES (?, ?, ?, ?)",
  ).run(channelId, guildId, addedBy, Date.now());
}

export function listWikiChannels(db: DB): string[] {
  return (db.prepare("SELECT channel_id FROM wiki_channels").all() as { channel_id: string }[]).map(
    (r) => r.channel_id,
  );
}

// Reindexa todos los canales wiki (últimos ~500 mensajes cada uno). Devuelve nº indexado.
export async function reindex(client: Client, db: DB): Promise<number> {
  let total = 0;
  for (const channelId of listWikiChannels(db)) {
    const ch = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || !ch.isTextBased() || ch.isDMBased()) continue;
    db.prepare("DELETE FROM wiki_index WHERE channel_id = ?").run(channelId);

    const insert = db.prepare(
      "INSERT OR IGNORE INTO wiki_index (channel_id, message_id, author, content, indexed_at) VALUES (?, ?, ?, ?, ?)",
    );
    let before: string | undefined;
    for (let page = 0; page < 5; page++) {
      const batch = await (ch as TextChannel).messages.fetch({ limit: 100, before });
      if (batch.size === 0) break;
      for (const m of batch.values()) {
        if (m.content.trim()) {
          insert.run(channelId, m.id, m.author.username, m.content, Date.now());
          total++;
        }
        before = m.id;
      }
      if (batch.size < 100) break;
    }
  }
  return total;
}

export interface WikiHit {
  author: string;
  content: string;
  score: number;
}

// Búsqueda por palabras: puntúa cada fragmento por nº de términos que contiene.
export function search(db: DB, query: string, limit = 5): WikiHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (terms.length === 0) return [];
  const rows = db.prepare("SELECT author, content FROM wiki_index").all() as {
    author: string;
    content: string;
  }[];
  return rows
    .map((r) => {
      const lc = r.content.toLowerCase();
      const score = terms.reduce((n, t) => n + (lc.includes(t) ? 1 : 0), 0);
      return { ...r, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// RAG: recupera contexto por keywords y pide al LLM una respuesta.
export async function ask(db: DB, llm: Llm, query: string): Promise<string> {
  const hits = search(db, query, 6);
  if (hits.length === 0) return "I couldn't find anything relevant in the wiki for that.";
  const context = hits.map((h, i) => `[${i + 1}] (${h.author}) ${h.content}`).join("\n\n");
  return llm.ask(query, context);
}
