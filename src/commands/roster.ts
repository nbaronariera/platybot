import { EmbedBuilder, GuildMember, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { getMailbox, listParticipants } from "../mailboxes.js";
import { memberIsDead } from "../players.js";

// Lista de jugadores con rol, buzón y estado (vivo/muerto). Herramienta del árbitro.
export const roster: Command = {
  level: "manager",
  data: new SlashCommandBuilder().setName("roster").setDescription("List players with role, mailbox and status"),
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const ids = listParticipants(ctx.db);
    if (ids.length === 0) {
      await interaction.editReply("No players with a mailbox yet.");
      return;
    }
    const guild = await interaction.client.guilds.fetch(ctx.config.guildId);
    const lines: string[] = [];
    for (const id of ids) {
      const member = (await guild.members.fetch(id).catch(() => null)) as GuildMember | null;
      const role = member && member.roles.highest.name !== "@everyone" ? member.roles.highest.name : "No role";
      const dead = member ? memberIsDead(member, ctx.config.deadRoleId) : false;
      const mb = getMailbox(ctx.db, id);
      lines.push(`${dead ? "☠️" : "🟢"} <@${id}> · ${role} · ${mb ? `<#${mb}>` : "no mailbox"}`);
    }
    const embed = new EmbedBuilder().setTitle("📋 Roster").setDescription(lines.join("\n").slice(0, 4000));
    await interaction.editReply({ embeds: [embed] });
  },
};
