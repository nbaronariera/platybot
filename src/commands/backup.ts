import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { runBackup } from "../backup.js";
import { logAction } from "../audit.js";

export const backupCmd: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("backup")
    .setDescription("Send a backup to the backup channel")
    .addBooleanOption((o) => o.setName("full").setDescription("Include a full database snapshot")),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const full = interaction.options.getBoolean("full") ?? false;
    const summary = await runBackup(interaction.client, ctx.db, ctx.config.backupChannelId, full);
    logAction(ctx.db, interaction.user.id, "backup", undefined, { full });
    await interaction.editReply(summary);
  },
};
