import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { passTurn } from "../turns.js";
import { deliverDue } from "../delivery.js";
import { updateStatusMessage } from "../status.js";
import { logAction } from "../audit.js";

export const passTurnCmd: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("pass-turn")
    .setDescription("Advance the turn and deliver scheduled messages"),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const turn = passTurn(ctx.db);
    const failures = await deliverDue(interaction.client, ctx.db);
    await updateStatusMessage(interaction.client, ctx.db, ctx.config);
    logAction(ctx.db, interaction.user.id, "pass-turn", String(turn), { failures });
    const tail = failures.length ? `\n⚠️ Not delivered:\n${failures.join("\n")}` : "";
    await interaction.editReply(`⏭️ Turn **${turn}**. Messages delivered.${tail}`);
  },
};
