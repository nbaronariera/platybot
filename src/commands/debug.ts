import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { getTurnState } from "../turns.js";

// Admin only. Inspection utilities; extend as needed.
export const debug: Command = {
  level: "admin",
  data: new SlashCommandBuilder()
    .setName("debug")
    .setDescription("(admin) Debugging utilities")
    .addSubcommand((s) => s.setName("state").setDescription("Show internal counters")),
  async execute(interaction, ctx) {
    const { current_turn, deadline, umpire_notified } = getTurnState(ctx.db);
    const counts = ctx.db
      .prepare(
        "SELECT (SELECT COUNT(*) FROM mailboxes) AS mailboxes, (SELECT COUNT(*) FROM messages) AS messages, " +
          "(SELECT COUNT(*) FROM wiki_index) AS wiki, (SELECT COUNT(*) FROM audit) AS audit",
      )
      .get() as Record<string, number>;
    const embed = new EmbedBuilder().setTitle("🐛 Debug").setDescription(
      `Turn: **${current_turn}** · deadline: ${deadline ?? "—"} · umpire_notified: ${umpire_notified}\n` +
        `Mailboxes: ${counts.mailboxes} · Messages: ${counts.messages} · Wiki: ${counts.wiki} · Audit: ${counts.audit}`,
    );
    await interaction.reply({ embeds: [embed] });
  },
};
