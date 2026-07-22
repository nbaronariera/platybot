// Un único ticker que refresca el estado periódicamente, vigila la deadline y avisa al
// umpire cuando el turno se completa. Estado de "ya avisado" persistido en la BD, así que
// sobrevive a reinicios (no vuelve a spamear tras una caída).
// ponytail: ticker con setInterval; cron lib solo si hace falta precisión horaria.

import type { Client } from "discord.js";
import type { DB } from "./db.js";
import { getSetting, setSetting } from "./db.js";
import type { Config } from "./config.js";
import { getTurnState } from "./turns.js";
import { allSubmitted, claimUmpireNotice, pendingPlayers } from "./actions.js";
import { getMailbox, listParticipants } from "./mailboxes.js";
import { computeDeadIds } from "./players.js";
import { KEY, postToActionChannel, updateStatusMessage } from "./status.js";

const TICK_MS = 60_000;
const KEY_LAST_REFRESH = "last_status_refresh";

// Recordatorios de deadline: 1 semana, 3 días y 24 h antes de que venza.
const REMINDER_MS = [7 * 86_400_000, 3 * 86_400_000, 86_400_000];
const KEY_REMINDERS = "deadline_reminders"; // estado JSON { deadline, fired[] } persistido

// Avisa al umpire una sola vez por turno cuando todos han enviado o venció la deadline.
export async function maybeNotifyUmpire(
  client: Client,
  db: DB,
  config: Config,
  deadIds?: Set<string>,
): Promise<void> {
  const { current_turn, deadline } = getTurnState(db);
  deadIds ??= await computeDeadIds(client, config, listParticipants(db));
  const complete = allSubmitted(db, current_turn, deadIds);
  const expired = deadline != null && Date.now() >= deadline;
  if (!complete && !expired) return;
  if (!claimUmpireNotice(db)) return; // ya avisado este turno

  const reason = complete ? "all actions received" : "deadline reached";
  const pending = pendingPlayers(db, current_turn, deadIds);
  const tail = pending.length ? `\nMissing: ${pending.map((p) => `<@${p}>`).join(", ")}` : "";
  await postToActionChannel(client, db, `🔔 Turn ${current_turn}: ${reason}.${tail}`);
}

// Envía recordatorios a los jugadores que aún no han enviado, al cruzar cada umbral (1 sem,
// 3 d, 24 h) antes de la deadline. Estado en BD (sobrevive reinicios; no re-spamea). Al fijar
// una deadline con menos margen que un umbral, ese umbral se marca ya cumplido (no dispara
// retroactivamente todos de golpe).
export async function checkDeadlineReminders(client: Client, db: DB, config: Config): Promise<void> {
  const { current_turn, deadline } = getTurnState(db);
  if (deadline == null) {
    if (getSetting(db, KEY_REMINDERS)) setSetting(db, KEY_REMINDERS, null);
    return;
  }
  const now = Date.now();
  let state = JSON.parse(getSetting(db, KEY_REMINDERS) ?? "null") as
    | { deadline: number; fired: number[] }
    | null;
  if (!state || state.deadline !== deadline) {
    // Deadline nueva/cambiada: los umbrales ya vencidos al fijarla no disparan.
    state = { deadline, fired: REMINDER_MS.filter((t) => deadline - now <= t) };
    setSetting(db, KEY_REMINDERS, JSON.stringify(state));
  }
  if (deadline <= now) return; // ya venció: de eso se encarga maybeNotifyUmpire

  const due = REMINDER_MS.filter((t) => !state!.fired.includes(t) && deadline - now <= t);
  if (due.length === 0) return;

  const deadIds = await computeDeadIds(client, config, listParticipants(db));
  const pending = pendingPlayers(db, current_turn, deadIds);
  const when = `<t:${Math.floor(deadline / 1000)}:R>`;
  for (const id of pending) {
    const channelId = getMailbox(db, id);
    const ch = channelId && (await client.channels.fetch(channelId).catch(() => null));
    if (ch && ch.isTextBased() && !ch.isDMBased()) {
      await ch.send(`⏰ <@${id}> Turn ${current_turn} deadline ${when} — submit your \`/action\`.`);
    }
  }
  state.fired.push(...due);
  setSetting(db, KEY_REMINDERS, JSON.stringify(state));
}

function statusRefreshDue(db: DB): boolean {
  const days = Number(getSetting(db, KEY.statusIntervalDays) ?? "0");
  if (days <= 0) return false;
  const last = Number(getSetting(db, KEY_LAST_REFRESH) ?? "0");
  return Date.now() - last >= days * 86_400_000;
}

export function startScheduler(client: Client, db: DB, config: Config): void {
  setInterval(async () => {
    try {
      await maybeNotifyUmpire(client, db, config);
      await checkDeadlineReminders(client, db, config);
      if (statusRefreshDue(db)) {
        await updateStatusMessage(client, db, config);
        setSetting(db, KEY_LAST_REFRESH, String(Date.now()));
      }
    } catch (e) {
      console.error("scheduler:", e);
    }
  }, TICK_MS);
}
