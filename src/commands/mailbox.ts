import { ChannelType, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { setMailbox } from "../mailboxes.js";
import { logAction } from "../audit.js";

// Solo manager/admin: los jugadores NO se registran su propio buzón.
export const mailbox: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("mailbox")
    .setDescription("Manage player mailboxes (manager)")
    .addSubcommand((s) =>
      s
        .setName("set")
        .setDescription("Assign a channel as a player's mailbox")
        .addUserOption((o) => o.setName("user").setDescription("Player").setRequired(true))
        .addChannelOption((o) =>
          o
            .setName("channel")
            .setDescription("Mailbox channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true),
        ),
    ),
  async execute(interaction, ctx) {
    const user = interaction.options.getUser("user", true);
    const channel = interaction.options.getChannel("channel", true);
    setMailbox(ctx.db, user.id, channel.id, interaction.guildId!);
    logAction(ctx.db, interaction.user.id, "mailbox.set", user.id, { channel: channel.id });
    await interaction.reply({ content: `📬 Mailbox for <@${user.id}> set to <#${channel.id}>.` });
  },
};
