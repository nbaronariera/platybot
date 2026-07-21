import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";

export const help: Command = {
  level: "user",
  data: new SlashCommandBuilder().setName("help").setDescription("List available commands"),
  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setTitle("🤖 Platybot — commands")
      .addFields(
        {
          name: "Players",
          value: [
            "`/send <user> <text>` — send a message (goes through the umpire)",
            "`/action <text>` — send your turn action to the umpire",
            "`/status` — show the current turn status",
            "`/stats view [user]` — view player stats",
            "`/roll <dice>` — roll dice, e.g. 2d6+1",
            "`/wiki search|ask <query>` — search / ask the wiki",
            "`/help` — this list",
          ].join("\n"),
        },
        {
          name: "Manager",
          value: [
            "`/mailbox set <user> <channel>` — assign a player's mailbox",
            "`/queue` — messages awaiting filtering",
            "`/schedule <id> <next|N|hold>` — schedule/freeze delivery",
            "`/pass-turn` — advance the turn and deliver",
            "`/broadcast <text>` — announce to every mailbox",
            "`/whisper <user> <text>` — private message to one mailbox",
            "`/deadline <date|clear>` — set/clear the turn deadline",
            "`/roster` — players, roles, mailboxes and alive/dead status",
            "`/stats set|add <user> <field> <n>` — adjust player stats",
            "`/stats define|undefine <field>` — configure stat fields (fuel, hull…)",
            "`/backup [full]` · `/audit [export]` — backups / audit",
          ].join("\n"),
        },
        {
          name: "Admin",
          value: [
            "`/config action-channel <channel>` — actions/umpire channel",
            "`/config status-channel <channel> [days]` — live status channel",
            "`/wiki designate <channel>` · `/wiki reindex` — manage wiki",
            "`/debug state` — internal counters",
          ].join("\n"),
        },
      )
      .setFooter({ text: "Managers can use player commands; admins can use everything." });
    await interaction.reply({ embeds: [embed] });
  },
};
