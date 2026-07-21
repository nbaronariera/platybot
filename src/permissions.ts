// Comprobación de roles jerárquica: admin ⊇ manager. Un único punto de verdad.

import type { GuildMember, Interaction } from "discord.js";
import { config } from "./config.js";

export function isAdmin(member: GuildMember): boolean {
  return member.roles.cache.has(config.adminRoleId);
}

// manager incluye a los admin (jerárquico).
export function isManager(member: GuildMember): boolean {
  return isAdmin(member) || member.roles.cache.has(config.managerRoleId);
}

export type Level = "user" | "manager" | "admin";

// Guard usado al inicio de cada handler. Devuelve true si pasa; si no, responde
// un efímero "sin permiso" y devuelve false.
export async function requireLevel(
  interaction: Interaction & { reply: Function },
  level: Level,
): Promise<boolean> {
  if (level === "user") return true;
  const member = interaction.member as GuildMember | null;
  const ok = member && (level === "admin" ? isAdmin(member) : isManager(member));
  if (!ok) {
    await interaction.reply({ content: "⛔ You don't have permission to use this command." });
    return false;
  }
  return true;
}
