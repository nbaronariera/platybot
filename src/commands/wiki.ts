import { ChannelType, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import { ask, designateChannel, reindex, search } from "../wiki.js";
import { logAction } from "../audit.js";

export const wiki: Command = {
  level: "user", // admin subcommands are checked inside
  data: new SlashCommandBuilder()
    .setName("wiki")
    .setDescription("Query the game wiki")
    .addSubcommand((s) => s.setName("search").setDescription("Keyword search").addStringOption((o) => o.setName("query").setDescription("Terms").setRequired(true)))
    .addSubcommand((s) => s.setName("ask").setDescription("Ask the AI about the wiki").addStringOption((o) => o.setName("query").setDescription("Your question").setRequired(true)))
    .addSubcommand((s) =>
      s
        .setName("designate")
        .setDescription("(admin) Mark a channel as part of the wiki")
        .addChannelOption((o) => o.setName("channel").setDescription("Channel").addChannelTypes(ChannelType.GuildText).setRequired(true)),
    )
    .addSubcommand((s) => s.setName("reindex").setDescription("(admin) Reindex the wiki channels")),
  async execute(interaction, ctx) {
    const sub = interaction.options.getSubcommand();

    if (sub === "designate" || sub === "reindex") {
      // Inner guard: these subcommands are admin-only.
      const { requireLevel } = await import("../permissions.js");
      if (!(await requireLevel(interaction, "admin"))) return;
    }

    if (sub === "designate") {
      const ch = interaction.options.getChannel("channel", true);
      designateChannel(ctx.db, ch.id, interaction.guildId!, interaction.user.id);
      await interaction.deferReply();
      const n = await reindex(interaction.client, ctx.db);
      logAction(ctx.db, interaction.user.id, "wiki.designate", ch.id, { indexed: n });
      await interaction.editReply(`📚 <#${ch.id}> added to the wiki. ${n} messages indexed.`);
      return;
    }

    if (sub === "reindex") {
      await interaction.deferReply();
      const n = await reindex(interaction.client, ctx.db);
      logAction(ctx.db, interaction.user.id, "wiki.reindex", undefined, { indexed: n });
      await interaction.editReply(`🔄 Wiki reindexed. ${n} messages.`);
      return;
    }

    if (sub === "search") {
      const query = interaction.options.getString("query", true);
      const hits = search(ctx.db, query, 5);
      if (hits.length === 0) {
        await interaction.reply({ content: "No results." });
        return;
      }
      const embed = new EmbedBuilder()
        .setTitle(`🔎 Results for "${query}"`)
        .setDescription(hits.map((h) => `**${h.author}**: ${h.content.slice(0, 300)}`).join("\n\n").slice(0, 4000));
      await interaction.reply({ embeds: [embed] });
      return;
    }

    // ask (RAG)
    if (!ctx.llm) {
      await interaction.reply({ content: "AI is disabled (LLM_PROVIDER=none)." });
      return;
    }
    await interaction.deferReply();
    try {
      const answer = await ask(ctx.db, ctx.llm, interaction.options.getString("query", true));
      logAction(ctx.db, interaction.user.id, "wiki.ask");
      await interaction.editReply(answer.slice(0, 2000));
    } catch (e) {
      await interaction.editReply(`Error querying the AI: ${(e as Error).message}`);
    }
  },
};
