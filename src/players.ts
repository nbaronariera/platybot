// Estado "muerto"/eliminado: es un rol de Discord en vivo (config.deadRoleId). El árbitro
// lo asigna/quita a mano; el bot solo lo lee. Reversible al instante quitando el rol.

import type { Client, GuildMember } from "discord.js";
import type { Config } from "./config.js";

export function memberIsDead(member: GuildMember, deadRoleId: string): boolean {
  return !!deadRoleId && member.roles.cache.has(deadRoleId);
}

// Resuelve, entre unos ids dados, cuáles tienen el rol de muerto. Hace fetch por miembro
// (para un kriegspiel el nº de jugadores es pequeño). Vacío si no hay rol configurado.
export async function computeDeadIds(client: Client, config: Config, ids: string[]): Promise<Set<string>> {
  const dead = new Set<string>();
  if (!config.deadRoleId || ids.length === 0) return dead;
  const guild = await client.guilds.fetch(config.guildId).catch(() => null);
  if (!guild) return dead;
  for (const id of ids) {
    const m = await guild.members.fetch(id).catch(() => null);
    if (m && m.roles.cache.has(config.deadRoleId)) dead.add(id);
  }
  return dead;
}
