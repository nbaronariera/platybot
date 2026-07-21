import { EmbedBuilder, GuildMember, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { recordAction } from "../actions.js";
import { postToActionChannel, updateStatusMessage } from "../status.js";
import { maybeNotifyUmpire } from "../scheduler.js";
import { memberIsDead } from "../players.js";
import { logAction } from "../audit.js";

export const action: Command = {
  level: "user",
  data: new SlashCommandBuilder()
    .setName("action")
    .setDescription("Send your turn action to the umpire")
    .addStringOption((o) => o.setName("text").setDescription("Your action").setRequired(true)),
  async execute(interaction, ctx) {
    const text = interaction.options.getString("text", true);
    const member = interaction.member as GuildMember;
    if (memberIsDead(member, ctx.config.deadRoleId)) {
      await interaction.reply({ content: "☠️ You're eliminated and can't submit actions." });
      return;
    }
    const name = member.displayName;
    // Highest Discord role (ignoring @everyone).
    const role = member.roles.highest.name === "@everyone" ? "No role" : member.roles.highest.name;

    const turn = recordAction(ctx.db, interaction.user.id, name, role, text);
    logAction(ctx.db, interaction.user.id, "action", String(turn));

    const embed = new EmbedBuilder()
      .setTitle(`🗒️ Action — Turn ${turn}`)
      .setAuthor({ name: `${name} · ${role}` })
      .setDescription(text)
      .setTimestamp();
    await postToActionChannel(interaction.client, ctx.db, { embeds: [embed] });
    await updateStatusMessage(interaction.client, ctx.db, ctx.config);
    await maybeNotifyUmpire(interaction.client, ctx.db, ctx.config);
    await interaction.reply({ content: "✅ Action recorded and sent to the umpire." });
  },
};
