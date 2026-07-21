// Mensaje vivo de estado del turno (se edita, no se repostea), broadcast del árbitro
// y aviso al umpire cuando el turno está completo.

import { EmbedBuilder, type Client, type MessageCreateOptions, type TextChannel } from "discord.js";
import type { DB } from "./db.js";
import { getSetting, setSetting } from "./db.js";
import { getMailbox, listParticipants } from "./mailboxes.js";
import { getTurnState } from "./turns.js";
import { submittersOfTurn } from "./actions.js";
import { computeDeadIds } from "./players.js";
import type { Config } from "./config.js";

export const KEY = {
  actionChannel: "action_channel_id",
  statusChannel: "status_channel_id",
  statusMessage: "status_message_id",
  statusIntervalDays: "status_interval_days",
} as const;

async function textChannel(client: Client, channelId: string | null): Promise<TextChannel | null> {
  if (!channelId) return null;
  const ch = await client.channels.fetch(channelId).catch(() => null);
  return ch && ch.isTextBased() && !ch.isDMBased() ? (ch as TextChannel) : null;
}

export function renderStatus(db: DB, deadIds: Set<string> = new Set()): EmbedBuilder {
  const { current_turn, deadline } = getTurnState(db);
  const participants = listParticipants(db);
  const active = participants.filter((p) => !deadIds.has(p));
  const submittedIds = new Set(submittersOfTurn(db, current_turn).map((s) => s.player_id));
  const submittedActive = active.filter((p) => submittedIds.has(p)).length;

  const lines = participants.length
    ? participants
        .map((p) =>
          deadIds.has(p) ? `☠️ <@${p}> (eliminated)` : `${submittedIds.has(p) ? "✅" : "⌛"} <@${p}>`,
        )
        .join("\n")
    : "_No one has a mailbox yet._";

  return new EmbedBuilder()
    .setTitle(`🎲 Turn ${current_turn}`)
    .setDescription(
      `Actions received: **${submittedActive}/${active.length}**\n` +
        (deadline ? `Deadline: <t:${Math.floor(deadline / 1000)}:R>` : "Deadline: _not set_"),
    )
    .addFields({ name: "Players", value: lines })
    .setTimestamp();
}

// Edita el mensaje vivo; si no existe (o se borró), lo crea y guarda su id.
export async function updateStatusMessage(client: Client, db: DB, config: Config): Promise<void> {
  const channel = await textChannel(client, getSetting(db, KEY.statusChannel));
  if (!channel) return;
  const deadIds = await computeDeadIds(client, config, listParticipants(db));
  const embed = renderStatus(db, deadIds);
  const msgId = getSetting(db, KEY.statusMessage);
  if (msgId) {
    const existing = await channel.messages.fetch(msgId).catch(() => null);
    if (existing) {
      await existing.edit({ embeds: [embed] });
      return;
    }
  }
  const sent = await channel.send({ embeds: [embed] });
  setSetting(db, KEY.statusMessage, sent.id);
}

export async function broadcast(client: Client, db: DB, text: string): Promise<number> {
  const embed = new EmbedBuilder().setTitle("📢 Umpire announcement").setDescription(text).setTimestamp();
  let delivered = 0;
  for (const userId of listParticipants(db)) {
    const channel = await textChannel(client, getMailbox(db, userId));
    if (channel) {
      await channel.send({ content: `<@${userId}>`, embeds: [embed] });
      delivered++;
    }
  }
  return delivered;
}

// Envía cualquier payload (texto o embed) al canal de acciones/umpire, si está configurado.
export async function postToActionChannel(
  client: Client,
  db: DB,
  payload: string | MessageCreateOptions,
): Promise<void> {
  const channel = await textChannel(client, getSetting(db, KEY.actionChannel));
  if (channel) await channel.send(payload as MessageCreateOptions);
}
