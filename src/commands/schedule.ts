import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { scheduleMessage, type When } from "../turns.js";
import { logAction } from "../audit.js";

// Parses the "when" argument: "next", "hold", or a positive number (in N turns).
function parseWhen(raw: string): When | null {
  const v = raw.trim().toLowerCase();
  if (v === "next") return { kind: "next" };
  if (v === "hold") return { kind: "hold" };
  const n = Number(v.replace(/^\+/, ""));
  if (Number.isInteger(n) && n > 0) return { kind: "in", turns: n };
  return null;
}

export const schedule: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("schedule")
    .setDescription("Schedule when a message is delivered")
    .addIntegerOption((o) => o.setName("id").setDescription("Message ID").setRequired(true))
    .addStringOption((o) =>
      o
        .setName("when")
        .setDescription("'next', a number of turns, or 'hold' to freeze it")
        .setRequired(true),
    ),
  async execute(interaction, ctx) {
    const id = interaction.options.getInteger("id", true);
    const when = parseWhen(interaction.options.getString("when", true));
    if (!when) {
      await interaction.reply({ content: "Invalid value. Use `next`, a number, or `hold`." });
      return;
    }
    if (!scheduleMessage(ctx.db, id, when)) {
      await interaction.reply({ content: `Message #${id} does not exist.` });
      return;
    }
    logAction(ctx.db, interaction.user.id, "schedule", String(id), when);
    const desc =
      when.kind === "hold" ? "frozen" : when.kind === "next" ? "next turn" : `in ${when.turns} turns`;
    await interaction.reply({ content: `✅ Message #${id}: ${desc}.` });
  },
};
