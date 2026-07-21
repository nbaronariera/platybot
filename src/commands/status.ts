import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { renderStatus } from "../status.js";
import { computeDeadIds } from "../players.js";
import { listParticipants } from "../mailboxes.js";

export const statusCmd: Command = {
  level: "user",
  data: new SlashCommandBuilder().setName("status").setDescription("Show the current turn status"),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const deadIds = await computeDeadIds(interaction.client, ctx.config, listParticipants(ctx.db));
    await interaction.editReply({ embeds: [renderStatus(ctx.db, deadIds)] });
  },
};
