import { ChannelType, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { setSetting } from "../db.js";
import { KEY, updateStatusMessage } from "../status.js";
import { logAction } from "../audit.js";

export const configCmd: Command = {
  level: "admin",
  data: new SlashCommandBuilder()
    .setName("config")
    .setDescription("Bot configuration (admin)")
    .addSubcommand((s) =>
      s
        .setName("action-channel")
        .setDescription("Channel where actions and umpire notices are posted")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("status-channel")
        .setDescription("Channel for the live turn status message")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true),
        )
        .addIntegerOption((o) =>
          o.setName("days").setDescription("Refresh every N days (0 = only on events)"),
        ),
    ),
  async execute(interaction, ctx) {
    const sub = interaction.options.getSubcommand();
    const channel = interaction.options.getChannel("channel", true);
    if (sub === "action-channel") {
      setSetting(ctx.db, KEY.actionChannel, channel.id);
      logAction(ctx.db, interaction.user.id, "config.action-channel", channel.id);
      await interaction.reply({ content: `⚙️ Action channel: <#${channel.id}>.` });
      return;
    }
    // status-channel
    const days = interaction.options.getInteger("days") ?? 0;
    setSetting(ctx.db, KEY.statusChannel, channel.id);
    setSetting(ctx.db, KEY.statusIntervalDays, String(days));
    setSetting(ctx.db, KEY.statusMessage, null); // force creating a fresh message
    logAction(ctx.db, interaction.user.id, "config.status-channel", channel.id, { days });
    await updateStatusMessage(interaction.client, ctx.db, ctx.config);
    await interaction.reply({
      content: `⚙️ Status channel: <#${channel.id}> (refresh: ${days === 0 ? "events only" : days + "d"}).`,
    });
  },
};
