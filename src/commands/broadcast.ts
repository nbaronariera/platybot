import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { broadcast } from "../status.js";
import { logAction } from "../audit.js";

export const broadcastCmd: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("broadcast")
    .setDescription("Send an announcement to every mailbox")
    .addStringOption((o) => o.setName("text").setDescription("Announcement text").setRequired(true)),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const text = interaction.options.getString("text", true);
    const count = await broadcast(interaction.client, ctx.db, text);
    logAction(ctx.db, interaction.user.id, "broadcast", undefined, { count });
    await interaction.editReply(`📢 Announcement sent to ${count} mailbox(es).`);
  },
};
