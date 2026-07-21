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
import { listParticipants } from "./mailboxes.js";
import { computeDeadIds } from "./players.js";
import { KEY, postToActionChannel, updateStatusMessage } from "./status.js";

const TICK_MS = 60_000;
const KEY_LAST_REFRESH = "last_status_refresh";

// Avisa al umpire una sola vez por turno cuando todos han enviado o venció la deadline.
export async function maybeNotifyUmpire(client: Client, db: DB, config: Config): Promise<void> {
  const { current_turn, deadline } = getTurnState(db);
  const deadIds = await computeDeadIds(client, config, listParticipants(db));
  const complete = allSubmitted(db, current_turn, deadIds);
  const expired = deadline != null && Date.now() >= deadline;
  if (!complete && !expired) return;
  if (!claimUmpireNotice(db)) return; // ya avisado este turno

  const reason = complete ? "all actions received" : "deadline reached";
  const pending = pendingPlayers(db, current_turn, deadIds);
  const tail = pending.length ? `\nMissing: ${pending.map((p) => `<@${p}>`).join(", ")}` : "";
  await postToActionChannel(client, db, `🔔 Turn ${current_turn}: ${reason}.${tail}`);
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
      if (statusRefreshDue(db)) {
        await updateStatusMessage(client, db, config);
        setSetting(db, KEY_LAST_REFRESH, String(Date.now()));
      }
    } catch (e) {
      console.error("scheduler:", e);
    }
  }, TICK_MS);
}
