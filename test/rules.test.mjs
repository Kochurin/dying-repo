import assert from "node:assert/strict";
import test from "node:test";
import { apply, BIRTH, compose, examine, MORTAL, readLine, readRepair, tick, wounds } from "../scripts/body.mjs";
import { pulse } from "../scripts/pulse.mjs";

const unborn = { status: "unborn", day: 0, misses: 0, log: [] };
const date = (n) => new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10);
const lineOf = (text) => BIRTH.indexOf(text) + 1;
const cutLine = (state, line, n = 1) => ({ ...state, status: "alive", day: n, log: [...state.log, { type: "cut", day: n, date: date(n), line, text: BIRTH[line - 1] }] });

test("the game is born alive with 100 mortal lines", () => {
  assert.equal(MORTAL.length, 100);
  assert.ok(pulse(BIRTH.join("\n")).alive);
});

test("one line dies per day, and only once per date", () => {
  const one = tick(unborn, date(1));
  assert.equal(one.day, 1);
  assert.equal(wounds(one).length, 1);
  assert.match(compose(one), /^\/\/ † line \d+, day 1(, never again: .+)?$/m);
  assert.deepEqual(tick(one, date(1)), one);
});

test("seven days without a pulse are the end", () => {
  let state = unborn;
  for (let n = 1; n <= 7; n++) state = tick(state, date(n));
  assert.equal(state.status, "alive");
  assert.equal(wounds(state).length, 7);
  state = tick(state, date(8));
  assert.equal(state.status, "dead");
  assert.deepEqual(tick(state, date(9)), state);
  assert.equal(examine(state, { login: "late", line: 1, text: "let WIDTH = 16;" }).verdict, "reject");
});

test("pause stops the clock", () => {
  const state = { ...unborn, paused: true };
  assert.equal(tick(state, date(1)), state);
});

test("a repair must be new, right, and from a new person", () => {
  const line = lineOf("  return a.x === b.x && a.y === b.y;");
  const state = cutLine(unborn, line);
  const say = (text, login = "ann") => examine(state, { login, line, text });
  assert.match(say("  return a.x === b.x && a.y === b.y;").reason, /died/);
  assert.match(say("return ((a.x === b.x) && (a.y===b.y))").reason, /died/);
  assert.match(say("  return !(a.x - b.x);").reason, /recover/);
  assert.equal(say("  return !(a.x - b.x || a.y - b.y);").verdict, "heal");
  assert.match(examine(state, { login: "robo", type: "Bot", line, text: "  return !(a.x - b.x || a.y - b.y);" }).reason, /people/);

  const healed = apply(state, { verdict: "heal", login: "ann", pr: 1, line, text: "  return !(a.x - b.x || a.y - b.y);", date: date(1) });
  assert.ok(pulse(compose(healed)).alive);
  assert.equal(examine(healed, { login: "bob", line, text: "  return !(b.x - a.x || b.y - a.y);" }).verdict, "assist");
  const second = cutLine(healed, 1, 2);
  assert.match(examine(second, { login: "Ann", line: 1, text: "const WIDTH = 8 + 8;" }).reason, /once/);
});

test("a swap of const and let is not a repair", () => {
  for (const [died, text] of [["const WIDTH = 16;", "let WIDTH = 16;"], ["    for (let x = 0; x < WIDTH; x++) {", "for (const x = 0; x < WIDTH; x++) {"]]) {
    const line = lineOf(died);
    assert.match(examine(cutLine(unborn, line), { login: "ann", line, text }).reason, /died/);
  }
  assert.equal(examine(cutLine(unborn, 1), { login: "ann", line: 1, text: "const WIDTH = 8 + 8;" }).verdict, "heal");
});

test("letters cannot be assembled into new code", () => {
  const sneaky = `const api = () => 1; const k = "constructor"; api[k]("return 1")();`;
  assert.ok(!pulse(BIRTH.join("\n") + "\n" + sneaky).alive);
});

test("words that died with a line stay dead", () => {
  const line = lineOf("  if (!ate) game.snake.pop();");
  const state = cutLine(unborn, line);
  assert.match(compose(state), /^\/\/ † line \d+, day 1, never again: ! pop$/m);
  assert.match(examine(state, { login: "ann", line, text: "if (ate === false) game.snake.pop();" }).reason, /pop/);
  assert.deepEqual(readRepair([{ filename: "game.js", status: "modified", patch: "@@\n-// † line 118, day 1, never again: ! pop\n+x = 1;" }]).line, 118);
});

test("each wound can be healed on its own", () => {
  const state = cutLine(cutLine(unborn, 1), 2, 2);
  assert.equal(examine(state, { login: "ann", line: 2, text: "const HEIGHT = 6 + 6;" }).verdict, "heal");
});

test("harmful lines are refused before they run", () => {
  for (const text of [
    "fetch('https://example.com')", 'fetch("https://example.com");', "eval(1)", "import(1)", "globalThis.x = 1;", "process.exit(0)",
    '[]["constructor"]', '[]["constr" + "uctor"]', "a.constructor", "game.__proto__", "`${1}`", "x = 1; // hello", "/* hi */ x", "/a/.test(x)",
    "\\u0065val(1)", "const rude = 1;", 'const HEAD = "rude";', "self.postMessage(1)", "document.title", "new Array(9)", "this.x", "а = 1;", "x </script>", "x = 0x41;", "a".repeat(101),
  ]) assert.throws(() => readLine(text), undefined, text);
});

test("only one tombstone in game.js may change", () => {
  const file = (patch, more = {}) => [{ filename: "game.js", status: "modified", patch, ...more }];
  const good = "@@ -1,3 +1,3 @@\n-// † line 1, day 1\n+let WIDTH = 16;\n const HEIGHT = 12;";
  assert.deepEqual(readRepair(file(good)), { line: 1, text: "let WIDTH = 16;" });
  assert.throws(() => readRepair([...file(good), { filename: ".github/workflows/day.yml", status: "modified", patch: "" }]));
  assert.throws(() => readRepair(file(good, { filename: "scripts/body.mjs" })));
  assert.throws(() => readRepair(file(good + "\n+const x = 1;")));
  assert.throws(() => readRepair(file("@@ -2 +2 @@\n-const HEIGHT = 12;\n+const HEIGHT = 13;")));
  assert.throws(() => readRepair(file(undefined)));
});
