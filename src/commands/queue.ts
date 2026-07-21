import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { listPending } from "../turns.js";

export const queue: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("queue")
    .setDescription("List messages waiting to be filtered"),
  async execute(interaction, ctx) {
    const pending = listPending(ctx.db);
    if (pending.length === 0) {
      await interaction.reply({ content: "No pending messages." });
      return;
    }
    const embed = new EmbedBuilder().setTitle("📥 Messages awaiting filtering").setDescription(
      pending
        .map(
          (m) =>
            `**#${m.id}** [${m.status}] <@${m.sender_id}> → <@${m.recipient_id}>\n> ${m.body.slice(0, 200)}`,
        )
        .join("\n\n")
        .slice(0, 4000),
    );
    await interaction.reply({ embeds: [embed] });
  },
};
