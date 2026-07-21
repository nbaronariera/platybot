import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../context.js";

// Parsea "NdM(+/-K)", p.ej. "2d6", "d20", "3d8+2". Devuelve null si no es válido.
function parseDice(spec: string): { n: number; sides: number; mod: number } | null {
  const m = /^(\d*)d(\d+)([+-]\d+)?$/i.exec(spec.trim());
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  const mod = m[3] ? Number(m[3]) : 0;
  if (n < 1 || n > 100 || sides < 2 || sides > 1000) return null;
  return { n, sides, mod };
}

export function rollDice(spec: string): { rolls: number[]; total: number; mod: number } | null {
  const d = parseDice(spec);
  if (!d) return null;
  const rolls = Array.from({ length: d.n }, () => 1 + Math.floor(Math.random() * d.sides));
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) + d.mod, mod: d.mod };
}

export const roll: Command = {
  level: "user",
  data: new SlashCommandBuilder()
    .setName("roll")
    .setDescription("Roll dice, e.g. 2d6+1")
    .addStringOption((o) => o.setName("dice").setDescription("Dice spec (NdM+K)").setRequired(true)),
  async execute(interaction) {
    const spec = interaction.options.getString("dice", true);
    const r = rollDice(spec);
    if (!r) {
      await interaction.reply({ content: "Invalid dice. Use e.g. `2d6`, `d20`, `3d8+2`." });
      return;
    }
    const modStr = r.mod ? ` ${r.mod > 0 ? "+" : "−"} ${Math.abs(r.mod)}` : "";
    await interaction.reply({ content: `🎲 \`${spec}\` → [${r.rolls.join(", ")}]${modStr} = **${r.total}**` });
  },
};
