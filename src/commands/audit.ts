import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { runBackup } from "../backup.js";
import { logAction } from "../audit.js";

interface AuditRow {
  id: number;
  actor_id: string;
  action: string;
  target: string | null;
  created_at: number;
}

export const auditCmd: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("audit")
    .setDescription("Show or export the audit log")
    .addBooleanOption((o) => o.setName("export").setDescription("Send a compressed incremental export")),
  async execute(interaction, ctx) {
    if (interaction.options.getBoolean("export")) {
      await interaction.deferReply();
      const summary = await runBackup(interaction.client, ctx.db, ctx.config.backupChannelId, false);
      logAction(ctx.db, interaction.user.id, "audit.export");
      await interaction.editReply(summary);
      return;
    }
    const rows = ctx.db.prepare("SELECT id, actor_id, action, target, created_at FROM audit ORDER BY id DESC LIMIT 20").all() as AuditRow[];
    const embed = new EmbedBuilder().setTitle("📜 Audit log (last 20)").setDescription(
      rows.length
        ? rows
            .map((r) => `\`#${r.id}\` <t:${Math.floor(r.created_at / 1000)}:t> <@${r.actor_id}> **${r.action}**${r.target ? ` → ${r.target}` : ""}`)
            .join("\n")
        : "_Empty._",
    );
    await interaction.reply({ embeds: [embed] });
  },
};
