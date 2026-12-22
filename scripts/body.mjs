// The rules of life and death. No network, no git: only text in, text out.
import { randomInt } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pulse } from "./pulse.mjs";
import { TABOO } from "./taboo.mjs";

export const DAYS_WITHOUT_PULSE = 7;
export const MAX_LENGTH = 100;

const root = new URL("../", import.meta.url);
export const BIRTH = readFileSync(new URL("birth/game.js", root), "utf8").trimEnd().split("\n");

// Lines made only of brackets are bones. Bones do not die.
export const mortal = (text) => /[A-Za-z0-9]/.test(text);
export const MORTAL = BIRTH.flatMap((text, i) => (mortal(text) ? [i + 1] : []));

export const load = (file = new URL("state.json", root)) => JSON.parse(readFileSync(file, "utf8"));
export function save(state) {
  writeFileSync(new URL("state.json", root), JSON.stringify(state, null, 2) + "\n");
  writeFileSync(new URL("game.js", root), compose(state));
}

export const tombstone = (cut) => `// † line ${cut.line}, day ${cut.day}${TABOO[cut.line] ? `, never again: ${TABOO[cut.line].join(" ")}` : ""}`;

// game.js is always derived from the birth text and the log.
export function compose(state) {
  const lines = [...BIRTH];
  for (const e of state.log) {
    if (e.type === "cut") lines[e.line - 1] = tombstone(e);
    if (e.type === "heal") lines[e.line - 1] = e.text;
  }
  return lines.join("\n") + "\n";
}

// The same body with every wound closed by the text that died there.
function healthy(state) {
  const lines = compose(state).trimEnd().split("\n");
  for (const line of wounds(state)) lines[line - 1] = BIRTH[line - 1];
  return lines;
}

export function wounds(state) {
  const open = new Set();
  for (const e of state.log) {
    if (e.type === "cut") open.add(e.line);
    if (e.type === "heal") open.delete(e.line);
  }
  return [...open];
}

export function originals(state) {
  const cut = new Set(state.log.filter((e) => e.type === "cut").map((e) => e.line));
  return MORTAL.filter((line) => !cut.has(line));
}

// One tick of the clock: count the silence, then take one more original line.
export function tick(state, date, pick = randomInt) {
  if (state.paused || state.status === "dead" || state.status === "immortal") return state;
  if (state.log.some((e) => e.type === "cut" && e.date === date)) return state;
  const next = structuredClone(state);
  if (next.status === "unborn") {
    next.status = "alive";
    next.born = date;
  }
  next.misses = wounds(next).length ? next.misses + 1 : 0;
  if (next.misses >= DAYS_WITHOUT_PULSE) {
    next.status = "dead";
    next.ended = date;
    return next;
  }
  const left = originals(next);
  if (!left.length) {
    if (!wounds(next).length) {
      next.status = "immortal";
      next.ended = date;
    }
    return next;
  }
  next.day += 1;
  const body = healthy(next);
  // Prefer a line whose loss is felt. Look at them in random order.
  const order = [...left];
  for (let i = order.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const fatal = order.find((line) => !pulse(body.with(line - 1, "").join("\n")).alive);
  const line = fatal ?? order[0];
  next.log.push({ type: "cut", day: next.day, date, line, text: compose(next).split("\n")[line - 1] });
  return next;
}

// --- Reading a repair -------------------------------------------------------

const KEYWORDS = new Set("const let if else return for of while function true false null undefined".split(" "));
const EXTRA = "Math min max abs floor sign Array from length push pop shift unshift concat slice at map filter every some includes find findIndex reduce forEach keys entries splice indexOf reverse flat flatMap i j k n a b c x y value result next item index row column acc sum".split(" ");
const LEXEME = /\s+|([A-Za-z_$][\w$]*)|(\d+(?:\.\d+)?)|("[^"\\]*")|(\.\.\.|=>|[=!]==?|[<>]=|&&=|\|\|=|\?\?=|&&|\|\||\?\?|\?\.|\+\+|--|\*\*|[-+*/%]=|[-+*/%<>=!?:.,;(){}[\]])/y;

export function lex(text) {
  const tokens = [];
  LEXEME.lastIndex = 0;
  while (LEXEME.lastIndex < text.length) {
    const from = LEXEME.lastIndex;
    const m = LEXEME.exec(text);
    if (!m) throw new Error(`This part is not allowed: \`${text.slice(from, from + 12).replaceAll("`", "'")}\``);
    if (m[1]) tokens.push({ kind: "word", text: m[1] });
    else if (m[2]) tokens.push({ kind: "number", text: m[2] });
    else if (m[3]) tokens.push({ kind: "string", text: m[3] });
    else if (m[4]) tokens.push({ kind: "sign", text: m[4] });
  }
  return tokens;
}

const BIRTH_TOKENS = BIRTH.flatMap(lex);
export const WORDS = new Set([...KEYWORDS, ...EXTRA, ...BIRTH_TOKENS.filter((t) => t.kind === "word").map((t) => t.text)]);
export const STRINGS = new Set(BIRTH_TOKENS.filter((t) => t.kind === "string").map((t) => t.text));

// Spaces, brackets, semicolons and a swap of const and let do not make a line new.
const essence = (text) => lex(text).map((t) => (t.text === "let" ? "const" : t.text)).filter((t) => !"();,".includes(t)).join(" ");

export function readLine(text) {
  if (text.length > MAX_LENGTH) throw new Error(`A line may have up to ${MAX_LENGTH} characters.`);
  if (/[^\x20-\x7e]/.test(text)) throw new Error("Only plain ASCII characters are allowed.");
  if (/\/\/|\/\*|<\/|<!--|-->/.test(text)) throw new Error("Comments are not allowed.");
  const tokens = lex(text);
  if (!tokens.length) throw new Error("The new line is empty.");
  for (const t of tokens) {
    if (t.kind === "word" && !WORDS.has(t.text)) throw new Error(`The snake does not know the word \`${t.text}\`. Use names that are already in the game.`);
    if (t.kind === "string" && !STRINGS.has(t.text)) throw new Error("New strings are not allowed. Use strings that are already in the game.");
  }
}

// Finds the one line a pull request puts in place of a tombstone.
// `files` is the answer of GitHub's "list pull request files".
export function readRepair(files) {
  if (files.length !== 1 || files[0].filename !== "game.js" || files[0].status !== "modified") throw new Error("A repair may change only `game.js`.");
  const patch = (files[0].patch ?? "").split("\n").filter((l) => !l.startsWith("\\"));
  const removed = patch.filter((l) => l.startsWith("-")).map((l) => l.slice(1).replace(/\r$/, ""));
  const added = patch.filter((l) => l.startsWith("+")).map((l) => l.slice(1).replace(/\r$/, ""));
  const grave = removed.length === 1 && /^\/\/ † line (\d+), day (\d+)(, never again: .*)?$/.exec(removed[0]);
  if (!grave || added.length !== 1) throw new Error("A repair replaces one tombstone (a line that starts with `// †`) with one line of code. Everything else must stay as it is.");
  readLine(added[0]);
  return { line: Number(grave[1]), text: added[0].trimEnd() };
}

// Decides what a repair is worth: "heal", "assist" (right, but someone was
// faster) or "reject".
export function examine(state, { login, type = "User", line, text }) {
  const reject = (reason) => ({ verdict: "reject", reason });
  if (type !== "User") return reject("Only people can save the snake.");
  if (state.status === "unborn") return reject("The snake is not wounded yet. The countdown has not started.");
  if (state.status !== "alive") return reject("The story is over. This repository no longer accepts repairs.");
  const cut = state.log.find((e) => e.type === "cut" && e.line === line);
  if (!cut) return reject("There is no wound on this line.");
  try {
    readLine(text);
  } catch (error) {
    return reject(error.message);
  }
  if (essence(text) === essence(cut.text)) return reject("This is the line that died. The dead do not come back: write it in a different way. Swapping `const` and `let`, or moving brackets and spaces, is not enough.");

  const used = new Set(lex(text).map((t) => t.text));
  const taboo = (TABOO[line] ?? []).filter((t) => used.has(t));
  if (taboo.length) return reject(`${taboo.map((t) => `\`${t}\``).join(" and ")} died with this line. Write it without ${taboo.length > 1 ? "them" : "it"}.`);

  const mine = (e) => e.by?.toLowerCase() === login.toLowerCase();
  const open = wounds(state).includes(line);
  if (open && state.log.some((e) => e.type === "heal" && mine(e))) return reject("You have already given the snake your line. Each person can do it once. Bring a friend.");
  if (!open && cut.day !== state.day) return reject("This wound has already healed.");
  if (!open && state.log.some((e) => e.type === "assist" && e.line === line && mine(e))) return reject("You are already on the list of doctors for this day.");

  const { alive, signs } = pulse(healthy(state).with(line - 1, text).join("\n"));
  if (!alive) return { verdict: "reject", reason: "The snake does not recover with this line.", signs: signs.filter((s) => !s.ok) };
  return { verdict: open ? "heal" : "assist" };
}

export function apply(state, { verdict, login, pr, line, text, date }) {
  const next = structuredClone(state);
  next.log.push({ type: verdict, day: next.day, date, line, text, by: login, pr });
  if (!wounds(next).length) next.misses = 0;
  return next;
}
