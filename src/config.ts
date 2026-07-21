// Carga y valida la configuración desde variables de entorno.
// Usa process.loadEnvFile (Node 22, built-in) — sin dependencia dotenv.

import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const config = {
  token: required("DISCORD_TOKEN"),
  guildId: required("GUILD_ID"),
  adminRoleId: required("ADMIN_ROLE_ID"),
  managerRoleId: required("MANAGER_ROLE_ID"),
  deadRoleId: process.env.DEAD_ROLE_ID ?? "", // rol que marca a un jugador como eliminado

  backupChannelId: process.env.BACKUP_CHANNEL_ID ?? "",
  dbPath: process.env.DB_PATH ?? "./data/platybot.db",
  backupIntervalHours: Number(process.env.BACKUP_INTERVAL_HOURS ?? "24"),
  llm: {
    provider: (process.env.LLM_PROVIDER ?? "none") as
      | "claude"
      | "openai"
      | "ollama"
      | "none",
    anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
    anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001",
    openaiKey: process.env.OPENAI_API_KEY ?? "",
    openaiModel: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    ollamaUrl: process.env.OLLAMA_URL ?? "http://localhost:11434",
    ollamaModel: process.env.OLLAMA_MODEL ?? "llama3.1",
  },
};

export type Config = typeof config;
