import { EmbedBuilder, SlashCommandBuilder, type TextChannel } from "discord.js";
import type { Command } from "../context.js";
import { getMailbox } from "../mailboxes.js";
import { logAction } from "../audit.js";

// Mensaje directo del árbitro a UN buzón (a diferencia de /broadcast, que va a todos).
export const whisper: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("whisper")
    .setDescription("Send an umpire message to a single player's mailbox")
    .addUserOption((o) => o.setName("user").setDescription("Recipient").setRequired(true))
    .addStringOption((o) => o.setName("text").setDescription("Message").setRequired(true)),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const user = interaction.options.getUser("user", true);
    const text = interaction.options.getString("text", true);
    const channelId = getMailbox(ctx.db, user.id);
    if (!channelId) {
      await interaction.editReply(`<@${user.id}> has no mailbox set.`);
      return;
    }
    const ch = await interaction.client.channels.fetch(channelId).catch(() => null);
    if (!ch || !ch.isTextBased() || ch.isDMBased()) {
      await interaction.editReply(`<@${user.id}>'s mailbox is unreachable.`);
      return;
    }
    const embed = new EmbedBuilder().setTitle("🔒 Umpire whisper").setDescription(text).setTimestamp();
    await (ch as TextChannel).send({ content: `<@${user.id}>`, embeds: [embed] });
    logAction(ctx.db, interaction.user.id, "whisper", user.id);
    await interaction.editReply(`✅ Whisper sent to <@${user.id}>.`);
  },
};
