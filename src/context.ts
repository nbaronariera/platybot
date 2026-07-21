// Contexto compartido que se inyecta en cada comando.

import type { ChatInputCommandInteraction, SlashCommandOptionsOnlyBuilder, SlashCommandSubcommandsOnlyBuilder, SlashCommandBuilder } from "discord.js";
import type { DB } from "./db.js";
import type { Config } from "./config.js";
import type { Llm } from "./llm.js";
import type { Level } from "./permissions.js";

export interface Ctx {
  db: DB;
  config: Config;
  llm: Llm | null;
}

export interface Command {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;
  level: Level;
  execute(interaction: ChatInputCommandInteraction, ctx: Ctx): Promise<void>;
}
