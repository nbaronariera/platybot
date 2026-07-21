import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";
import {
  adjustStat,
  defineField,
  getStats,
  isStatField,
  isValidFieldName,
  removeField,
  setStat,
} from "../stats.js";
import { logAction } from "../audit.js";
import type { DB } from "../db.js";

function render(db: DB, userId: string): EmbedBuilder {
  const embed = new EmbedBuilder().setTitle("📊 Player stats").setDescription(`<@${userId}>`);
  const stats = getStats(db, userId);
  if (stats.length === 0) {
    embed.addFields({ name: "—", value: "No stat fields defined." });
  } else {
    embed.addFields(
      stats.map(({ field, value }) => ({ name: field.label, value: String(value), inline: true })),
    );
  }
  return embed;
}

export const stats: Command = {
  level: "user", // 'view' es de todos; el resto se comprueba dentro (manager)
  data: new SlashCommandBuilder()
    .setName("stats")
    .setDescription("Player statistics")
    .addSubcommand((s) =>
      s
        .setName("view")
        .setDescription("View a player's stats")
        .addUserOption((o) => o.setName("user").setDescription("Player (defaults to you)")),
    )
    .addSubcommand((s) =>
      s
        .setName("set")
        .setDescription("(manager) Set a stat to an absolute value")
        .addUserOption((o) => o.setName("user").setDescription("Player").setRequired(true))
        // ponytail: string libre; añadir autocomplete si se echa de menos el desplegable
        .addStringOption((o) => o.setName("field").setDescription("Stat name").setRequired(true))
        .addIntegerOption((o) => o.setName("value").setDescription("Value").setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("(manager) Add to a stat (use negatives to subtract)")
        .addUserOption((o) => o.setName("user").setDescription("Player").setRequired(true))
        .addStringOption((o) => o.setName("field").setDescription("Stat name").setRequired(true))
        .addIntegerOption((o) => o.setName("amount").setDescription("Amount (can be negative)").setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName("define")
        .setDescription("(manager) Create/update a stat field")
        .addStringOption((o) => o.setName("name").setDescription("Field id, e.g. fuel").setRequired(true))
        .addStringOption((o) => o.setName("label").setDescription("Shown label (defaults to name)"))
        .addIntegerOption((o) => o.setName("default").setDescription("Default value (0)")),
    )
    .addSubcommand((s) =>
      s
        .setName("undefine")
        .setDescription("(manager) Remove a stat field and its values")
        .addStringOption((o) => o.setName("name").setDescription("Field id").setRequired(true)),
    ),
  async execute(interaction, ctx) {
    const sub = interaction.options.getSubcommand();

    if (sub === "view") {
      const user = interaction.options.getUser("user") ?? interaction.user;
      await interaction.reply({ embeds: [render(ctx.db, user.id)] });
      return;
    }

    // resto → manager
    const { requireLevel } = await import("../permissions.js");
    if (!(await requireLevel(interaction, "manager"))) return;

    if (sub === "define") {
      const name = interaction.options.getString("name", true).toLowerCase();
      if (!isValidFieldName(name)) {
        await interaction.reply({ content: "Invalid name (use a-z, 0-9, _ ; max 32)." });
        return;
      }
      const label = interaction.options.getString("label") ?? name;
      const def = interaction.options.getInteger("default") ?? 0;
      defineField(ctx.db, name, label, def);
      logAction(ctx.db, interaction.user.id, "stats.define", name, { label, default: def });
      await interaction.reply({ content: `Defined stat \`${name}\` (default ${def}).` });
      return;
    }

    if (sub === "undefine") {
      const name = interaction.options.getString("name", true).toLowerCase();
      if (!removeField(ctx.db, name)) {
        await interaction.reply({ content: "Unknown stat." });
        return;
      }
      logAction(ctx.db, interaction.user.id, "stats.undefine", name, {});
      await interaction.reply({ content: `Removed stat \`${name}\`.` });
      return;
    }

    // set / add
    const user = interaction.options.getUser("user", true);
    const field = interaction.options.getString("field", true).toLowerCase();
    if (!isStatField(ctx.db, field)) {
      await interaction.reply({ content: "Unknown stat. Use `/stats define` first." });
      return;
    }

    if (sub === "set") {
      const value = interaction.options.getInteger("value", true);
      setStat(ctx.db, user.id, field, value);
      logAction(ctx.db, interaction.user.id, "stats.set", user.id, { field, value });
    } else {
      const amount = interaction.options.getInteger("amount", true);
      adjustStat(ctx.db, user.id, field, amount);
      logAction(ctx.db, interaction.user.id, "stats.add", user.id, { field, amount });
    }
    await interaction.reply({ embeds: [render(ctx.db, user.id)] });
  },
};
