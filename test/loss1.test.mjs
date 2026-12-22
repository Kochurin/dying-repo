import assert from "node:assert/strict";
import test from "node:test";
import { BIRTH, MORTAL } from "../scripts/body.mjs";
import { pulse } from "../scripts/pulse.mjs";

test("the loss of any line is felt, part 1", () => {
  for (const line of MORTAL.filter((_, i) => i % 2 === 0)) assert.ok(!pulse(BIRTH.with(line - 1, "").join("\n")).alive, BIRTH[line - 1]);
});
