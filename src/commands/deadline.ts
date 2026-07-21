import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { setDeadline } from "../turns.js";
import { updateStatusMessage } from "../status.js";
import { logAction } from "../audit.js";

export const deadline: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("deadline")
    .setDescription("Set or clear the turn deadline")
    .addStringOption((o) =>
      o
        .setName("date")
        .setDescription("ISO date/time (e.g. 2026-07-25 20:00) or 'clear' to remove it")
        .setRequired(true),
    ),
  async execute(interaction, ctx) {
    const raw = interaction.options.getString("date", true).trim();
    if (raw.toLowerCase() === "clear") {
      setDeadline(ctx.db, null);
      logAction(ctx.db, interaction.user.id, "deadline.clear");
      await updateStatusMessage(interaction.client, ctx.db, ctx.config);
      await interaction.reply({ content: "🗑️ Deadline cleared." });
      return;
    }
    const ms = Date.parse(raw.replace(" ", "T"));
    if (Number.isNaN(ms)) {
      await interaction.reply({ content: "Invalid date. Use ISO format, e.g. `2026-07-25 20:00`." });
      return;
    }
    setDeadline(ctx.db, ms);
    logAction(ctx.db, interaction.user.id, "deadline.set", undefined, { ms });
    await updateStatusMessage(interaction.client, ctx.db, ctx.config);
    await interaction.reply({ content: `⏰ Deadline set: <t:${Math.floor(ms / 1000)}:F>.` });
  },
};
