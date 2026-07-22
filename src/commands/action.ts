import { GuildMember, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { recordAction } from "../actions.js";
import { updateActionMessage, updateStatusMessage } from "../status.js";
import { maybeNotifyUmpire } from "../scheduler.js";
import { computeDeadIds, memberIsDead } from "../players.js";
import { listParticipants } from "../mailboxes.js";
import { logAction } from "../audit.js";

export const action: Command = {
  level: "user",
  data: new SlashCommandBuilder()
    .setName("action")
    .setDescription("Send your turn action to the umpire")
    .addStringOption((o) => o.setName("text").setDescription("Your action").setRequired(true))
    .addBooleanOption((o) =>
      o.setName("append").setDescription("Add to your existing action instead of replacing it"),
    ),
  async execute(interaction, ctx) {
    const text = interaction.options.getString("text", true);
    const append = interaction.options.getBoolean("append") ?? false;
    const member = interaction.member as GuildMember;
    if (memberIsDead(member, ctx.config.deadRoleId)) {
      await interaction.reply({ content: "☠️ You're eliminated and can't submit actions." });
      return;
    }
    const name = member.displayName;
    // Highest Discord role (ignoring @everyone).
    const role = member.roles.highest.name === "@everyone" ? "No role" : member.roles.highest.name;

    const turn = recordAction(ctx.db, interaction.user.id, name, role, text, append);
    logAction(ctx.db, interaction.user.id, "action", String(turn));

    // Un solo barrido de "muertos", compartido por las tres actualizaciones.
    const deadIds = await computeDeadIds(interaction.client, ctx.config, listParticipants(ctx.db));
    await updateActionMessage(interaction.client, ctx.db, ctx.config, deadIds);
    await updateStatusMessage(interaction.client, ctx.db, ctx.config, deadIds);
    await maybeNotifyUmpire(interaction.client, ctx.db, ctx.config, deadIds);
    await interaction.reply({
      content: append ? "✅ Added to your action and sent to the umpire." : "✅ Action recorded and sent to the umpire.",
    });
  },
};
