import assert from "node:assert/strict";
import test from "node:test";
import { apply, compose, examine, originals, tick } from "../scripts/body.mjs";
import { another } from "./another.mjs";
import { pulse } from "../scripts/pulse.mjs";

const unborn = { status: "unborn", day: 0, misses: 0, log: [] };
const date = (n) => new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10);

test("a whole life: 100 days, 100 people, not one original line left", () => {
  let state = unborn;
  for (let n = 1; n <= 100; n++) {
    state = tick(state, date(n));
    const cut = state.log.at(-1);
    const text = another(cut.text);
    const verdict = examine(state, { login: `user${n}`, line: cut.line, text });
    assert.equal(verdict.verdict, "heal", `${cut.text} -> ${text}: ${JSON.stringify(verdict)}`);
    state = apply(state, { verdict: "heal", login: `user${n}`, pr: n, line: cut.line, text, date: date(n) });
  }
  assert.equal(originals(state).length, 0);
  assert.ok(pulse(compose(state)).alive);
  state = tick(state, date(101));
  assert.equal(state.status, "immortal");
});
