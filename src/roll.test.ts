import { test } from "node:test";
import assert from "node:assert/strict";
import { rollDice } from "./commands/roll.js";

test("parser de dados: válidos e inválidos", () => {
  const r = rollDice("2d6+3")!;
  assert.equal(r.rolls.length, 2);
  assert.ok(r.rolls.every((x) => x >= 1 && x <= 6));
  assert.equal(r.total, r.rolls[0]! + r.rolls[1]! + 3);

  assert.equal(rollDice("d20")!.rolls.length, 1);
  assert.equal(rollDice("abc"), null);
  assert.equal(rollDice("0d6"), null, "0 dados no vale");
  assert.equal(rollDice("1d1"), null, "caras < 2 no vale");
});
