// Mensaje vivo de estado del turno (se edita, no se repostea), broadcast del árbitro
// y aviso al umpire cuando el turno está completo.

import { EmbedBuilder, type Client, type MessageCreateOptions, type TextChannel } from "discord.js";
import type { DB } from "./db.js";
import { getSetting, setSetting } from "./db.js";
import { getMailbox, listParticipants } from "./mailboxes.js";
import { getTurnState } from "./turns.js";
import { listActions, submittersOfTurn } from "./actions.js";
import { computeDeadIds } from "./players.js";
import type { Config } from "./config.js";

export const KEY = {
  actionChannel: "action_channel_id",
  actionMessage: "action_message_id",
  actionMessageTurn: "action_message_turn",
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

  // Jugadores en la descripción (tope 4096), no en un campo (tope 1024): aguanta muchos más.
  return new EmbedBuilder()
    .setTitle(`🎲 Turn ${current_turn}`)
    .setDescription(
      (`Actions received: **${submittedActive}/${active.length}**\n` +
        (deadline ? `Deadline: <t:${Math.floor(deadline / 1000)}:R>` : "Deadline: _not set_") +
        `\n\n${lines}`).slice(0, 4096),
    )
    .setTimestamp();
}

// Edita el mensaje vivo; si no existe (o se borró), lo crea y guarda su id.
// deadIds opcional: si el caller ya lo calculó, evita un segundo barrido de miembros.
export async function updateStatusMessage(
  client: Client,
  db: DB,
  config: Config,
  deadIds?: Set<string>,
): Promise<void> {
  const channel = await textChannel(client, getSetting(db, KEY.statusChannel));
  if (!channel) return;
  deadIds ??= await computeDeadIds(client, config, listParticipants(db));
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

// Índice compacto de las acciones de un turno: una línea por participante con ✅/⌛ y un
// preview corto del cuerpo. Nunca lleva textos completos (evita los topes de embed de Discord).
export function renderActionSummary(db: DB, turn: number, deadIds: Set<string> = new Set()): EmbedBuilder {
  const participants = listParticipants(db);
  const active = participants.filter((p) => !deadIds.has(p));
  const actions = new Map(listActions(db, turn).map((a) => [a.player_id, a]));
  const submittedActive = active.filter((p) => actions.has(p)).length;

  const render = (withPreview: boolean): string =>
    participants
      .map((p) => {
        if (deadIds.has(p)) return `☠️ <@${p}> (eliminated)`;
        const a = actions.get(p);
        if (!a) return `⌛ <@${p}>`;
        if (!withPreview) return `✅ <@${p}>`;
        const preview = a.body.split("\n")[0].slice(0, 150);
        const ellipsis = a.body.length > preview.length ? "…" : "";
        return `✅ <@${p}> — ${preview}${ellipsis}`;
      })
      .join("\n");

  // Con muchos jugadores los previews no caben en 4096; cae a la lista compacta antes de cortar.
  let lines = participants.length ? render(true) : "_No one has a mailbox yet._";
  if (lines.length > 4096) lines = render(false);

  return new EmbedBuilder()
    .setTitle(`🗒️ Turn ${turn} — Actions (${submittedActive}/${active.length})`)
    .setDescription(lines.slice(0, 4096))
    .setFooter({ text: "Use /actions to read full texts" })
    .setTimestamp();
}

// Mensaje vivo de acciones en el action channel: uno por turno, editado in-place al llegar o
// corregir acciones (sin spam). Al cambiar de turno el anterior queda sellado y se crea uno nuevo.
export async function updateActionMessage(
  client: Client,
  db: DB,
  config: Config,
  deadIds?: Set<string>,
): Promise<void> {
  const channel = await textChannel(client, getSetting(db, KEY.actionChannel));
  if (!channel) return;
  const { current_turn } = getTurnState(db);
  deadIds ??= await computeDeadIds(client, config, listParticipants(db));
  const embed = renderActionSummary(db, current_turn, deadIds);
  const msgId = getSetting(db, KEY.actionMessage);
  const msgTurn = getSetting(db, KEY.actionMessageTurn);
  if (msgId && msgTurn === String(current_turn)) {
    const existing = await channel.messages.fetch(msgId).catch(() => null);
    if (existing) {
      await existing.edit({ embeds: [embed] });
      return;
    }
  }
  const sent = await channel.send({ embeds: [embed] });
  setSetting(db, KEY.actionMessage, sent.id);
  setSetting(db, KEY.actionMessageTurn, String(current_turn));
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
