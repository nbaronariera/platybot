// Entrega de mensajes al buzón del destinatario. Marca 'delivered' solo tras postear
// con éxito, de modo que una caída a mitad deja el mensaje reentregable.

import { EmbedBuilder, type Client, type TextChannel } from "discord.js";
import type { DB } from "./db.js";
import { getMailbox } from "./mailboxes.js";
import { getDueMessages, markDelivered, type Message } from "./turns.js";

const MAIL = "✉️";

async function fetchTextChannel(client: Client, channelId: string): Promise<TextChannel | null> {
  const ch = await client.channels.fetch(channelId).catch(() => null);
  return ch && ch.isTextBased() && !ch.isDMBased() ? (ch as TextChannel) : null;
}

// Entrega un mensaje concreto. Devuelve un motivo de fallo, o null si se entregó.
async function deliverOne(client: Client, db: DB, msg: Message): Promise<string | null> {
  const channelId = getMailbox(db, msg.recipient_id);
  if (!channelId) return `<@${msg.recipient_id}> has no registered mailbox`;
  const channel = await fetchTextChannel(client, channelId);
  if (!channel) return `<@${msg.recipient_id}>'s mailbox is unreachable`;

  const embed = new EmbedBuilder()
    .setTitle("📨 New message")
    .setDescription(msg.body)
    .addFields({ name: "From", value: `<@${msg.sender_id}>` })
    .setFooter({ text: `Message #${msg.id}` })
    .setTimestamp(msg.created_at);
  const sent = await channel.send({ content: `<@${msg.recipient_id}>`, embeds: [embed] });
  await sent.react(MAIL).catch(() => {});
  markDelivered(db, msg.id);
  return null;
}

// Entrega todos los mensajes vencidos. Idempotente: se usa al pasar turno y al arrancar
// (recupera entregas interrumpidas por una caída). Devuelve los fallos para avisar al manager.
export async function deliverDue(client: Client, db: DB): Promise<string[]> {
  const failures: string[] = [];
  for (const msg of getDueMessages(db)) {
    const fail = await deliverOne(client, db, msg);
    if (fail) failures.push(`#${msg.id}: ${fail}`);
  }
  return failures;
}
