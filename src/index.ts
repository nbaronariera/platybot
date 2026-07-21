// Arranque del bot. Todo el estado vive en sqlite, así que reiniciar tras una caída es:
// abrir la BD, reentregar mensajes vencidos que quedaran a medias, y reanudar el ticker.

import { Client, GatewayIntentBits, Events, REST, Routes } from "discord.js";
import { config } from "./config.js";
import { openDb } from "./db.js";
import { makeLlm } from "./llm.js";
import { commands, commandMap } from "./commands/index.js";
import { requireLevel } from "./permissions.js";
import { deliverDue } from "./delivery.js";
import { updateStatusMessage } from "./status.js";
import { startScheduler, maybeNotifyUmpire } from "./scheduler.js";
import { startBackupScheduler } from "./backup.js";
import type { Ctx } from "./context.js";

const db = openDb(config.dbPath);
const ctx: Ctx = { db, config, llm: makeLlm(config.llm) };

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

async function registerCommands(): Promise<void> {
  const rest = new REST().setToken(config.token);
  const appId = client.application!.id;
  await rest.put(Routes.applicationGuildCommands(appId, config.guildId), {
    body: commands.map((c) => c.data.toJSON()),
  });
  console.log(`Registered ${commands.length} commands in guild ${config.guildId}.`);
}

// State recovery on (re)start: redeliver anything overdue and refresh.
async function recoverState(): Promise<void> {
  const failures = await deliverDue(client, db);
  if (failures.length) console.warn("Pending deliveries after startup:", failures);
  await updateStatusMessage(client, db, config);
  await maybeNotifyUmpire(client, db, config);
}

client.once(Events.ClientReady, async (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  await registerCommands();
  await recoverState();
  startScheduler(client, db, config);
  startBackupScheduler(client, db, config.backupChannelId, config.backupIntervalHours);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = commandMap.get(interaction.commandName);
  if (!command) return;
  try {
    if (!(await requireLevel(interaction, command.level))) return;
    await command.execute(interaction, ctx);
  } catch (err) {
    console.error(`Error in /${interaction.commandName}:`, err);
    const content = "❌ An error occurred while running the command.";
    if (interaction.deferred || interaction.replied) await interaction.editReply(content).catch(() => {});
    else await interaction.reply({ content }).catch(() => {});
  }
});

function shutdown(): void {
  console.log("Shutting down…");
  db.close();
  client.destroy();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

client.login(config.token);
