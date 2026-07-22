import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Command } from "../context.js";
import { listActions, type Action } from "../actions.js";
import { getTurnState } from "../turns.js";
import { logAction } from "../audit.js";

const PAGE_SIZE = 4000; // < 4096, tope de descripción de un embed
const COLLECTOR_MS = 5 * 60_000; // el paginador queda vivo 5 min

// Trocea el cuerpo de una acción en páginas que caben en un embed.
function pagesOf(body: string): string[] {
  const pages: string[] = [];
  for (let i = 0; i < body.length; i += PAGE_SIZE) pages.push(body.slice(i, i + PAGE_SIZE));
  return pages.length ? pages : ["_(empty)_"];
}

// Vista de una acción (jugador `pi`, página `pg`) con los controles de navegación.
function view(turn: number, list: Action[], pi: number, pg: number) {
  const a = list[pi];
  const pages = pagesOf(a.body);
  const embed = new EmbedBuilder()
    .setTitle(`🗒️ Turn ${turn} · ${a.player_name} · ${a.player_role}`)
    .setDescription(pages[pg])
    .setFooter({ text: `Player ${pi + 1}/${list.length} · Page ${pg + 1}/${pages.length}` })
    .setTimestamp(a.created_at);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("pp").setLabel("◀ Player").setStyle(ButtonStyle.Secondary).setDisabled(pi === 0),
    new ButtonBuilder().setCustomId("pn").setLabel("Player ▶").setStyle(ButtonStyle.Secondary).setDisabled(pi === list.length - 1),
    new ButtonBuilder().setCustomId("gp").setLabel("◀ Page").setStyle(ButtonStyle.Primary).setDisabled(pg === 0),
    new ButtonBuilder().setCustomId("gn").setLabel("Page ▶").setStyle(ButtonStyle.Primary).setDisabled(pg >= pages.length - 1),
  );
  return { embeds: [embed], components: [row] };
}

// Revisión bajo demanda de las acciones de un turno. Efímero (solo lo ve quien lo pide).
// Paginador: una acción a la vez, navegando por jugador y por página dentro de cada acción.
export const actions: Command = {
  level: "manager",
  data: new SlashCommandBuilder()
    .setName("actions")
    .setDescription("Review submitted actions for a turn (umpire)")
    .addIntegerOption((o) => o.setName("turn").setDescription("Turn number (default: current)")),
  async execute(interaction, ctx) {
    const turn = interaction.options.getInteger("turn") ?? getTurnState(ctx.db).current_turn;
    const list = listActions(ctx.db, turn);
    logAction(ctx.db, interaction.user.id, "actions", String(turn));

    if (!list.length) {
      await interaction.reply({ content: `No actions submitted for turn ${turn}.`, flags: MessageFlags.Ephemeral });
      return;
    }

    let pi = 0;
    let pg = 0;
    await interaction.reply({ ...view(turn, list, pi, pg), flags: MessageFlags.Ephemeral });
    const msg = await interaction.fetchReply();
    const collector = msg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: COLLECTOR_MS,
      filter: (i) => i.user.id === interaction.user.id,
    });
    collector.on("collect", async (i) => {
      if (i.customId === "pp") {
        pi = Math.max(0, pi - 1);
        pg = 0;
      } else if (i.customId === "pn") {
        pi = Math.min(list.length - 1, pi + 1);
        pg = 0;
      } else if (i.customId === "gp") {
        pg = Math.max(0, pg - 1);
      } else if (i.customId === "gn") {
        pg = Math.min(pagesOf(list[pi].body).length - 1, pg + 1);
      }
      await i.update(view(turn, list, pi, pg));
    });
    collector.on("end", () => {
      interaction.editReply({ components: [] }).catch(() => {});
    });
  },
};
