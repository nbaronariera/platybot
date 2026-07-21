import { GuildMember, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { queueMessage } from "../turns.js";
import { memberIsDead } from "../players.js";
import { logAction } from "../audit.js";

export const send: Command = {
  level: "user",
  data: new SlashCommandBuilder()
    .setName("send")
    .setDescription("Send a message to another user (goes through the umpire)")
    .addUserOption((o) => o.setName("user").setDescription("Recipient").setRequired(true))
    .addStringOption((o) => o.setName("text").setDescription("Message text").setRequired(true)),
  async execute(interaction, ctx) {
    if (memberIsDead(interaction.member as GuildMember, ctx.config.deadRoleId)) {
      await interaction.reply({ content: "☠️ You're eliminated and can't send messages." });
      return;
    }
    const recipient = interaction.options.getUser("user", true);
    const text = interaction.options.getString("text", true);
    const id = queueMessage(ctx.db, interaction.user.id, recipient.id, text);
    logAction(ctx.db, interaction.user.id, "send", recipient.id, { id });
    await interaction.reply({
      content: `✉️ Message #${id} queued for <@${recipient.id}>. The umpire will decide when it's delivered.`,
    });
  },
};
