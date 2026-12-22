import assert from "node:assert/strict";
import test from "node:test";
import { BIRTH, examine } from "../scripts/body.mjs";

test("an endless loop is cut short", () => {
  const text = "  const rows = [];";
  const line = BIRTH.indexOf(text) + 1;
  const state = { status: "alive", day: 1, misses: 0, log: [{ type: "cut", day: 1, date: "2027-01-01", line, text }] };
  assert.equal(examine(state, { login: "ann", line, text: "  while (true); const rows = Array.from({ length: 0 });" }).verdict, "reject");
});
