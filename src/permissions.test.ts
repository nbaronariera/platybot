import { test } from "node:test";
import assert from "node:assert/strict";
import type { GuildMember } from "discord.js";

// config.ts exige estas variables al importarse; las fijamos antes del import dinámico.
process.env.DISCORD_TOKEN = "x";
process.env.GUILD_ID = "g";
process.env.ADMIN_ROLE_ID = "A";
process.env.MANAGER_ROLE_ID = "M";

const { isAdmin, isManager } = await import("./permissions.js");

function member(...roleIds: string[]): GuildMember {
  return { roles: { cache: { has: (id: string) => roleIds.includes(id) } } } as unknown as GuildMember;
}

test("admin implica manager (jerárquico)", () => {
  assert.equal(isAdmin(member("A")), true);
  assert.equal(isManager(member("A")), true, "un admin también es manager");
  assert.equal(isManager(member("M")), true);
  assert.equal(isAdmin(member("M")), false, "un manager no es admin");
  assert.equal(isManager(member()), false, "sin rol, nada");
});
