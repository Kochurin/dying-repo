import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BIRTH, tombstone } from "../scripts/body.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const fake = pathToFileURL(join(root, "test/fake-gh.mjs")).href;
const SHA = "a".repeat(40);

// A bare repository plays GitHub, a clone plays the machine that runs the job.
function hospital(state) {
  const dir = mkdtempSync(join(tmpdir(), "dying-"));
  const work = join(dir, "work");
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git(dir, "init", "-q", "--bare", "-b", "main", "hub.git");
  git(dir, "init", "-q", "-b", "main", "work");
  for (const part of ["birth", "scripts", "package.json"]) cpSync(join(root, part), join(work, part), { recursive: true });
  const write = (s) => {
    writeFileSync(join(work, "state.json"), JSON.stringify(s, null, 2) + "\n");
    const lines = [...BIRTH];
    for (const e of s.log) lines[e.line - 1] = e.type === "cut" ? tombstone(e) : e.text;
    writeFileSync(join(work, "game.js"), lines.join("\n") + "\n");
  };
  write(state);
  git(work, "config", "user.name", "nurse");
  git(work, "config", "user.email", "nurse@example.com");
  git(work, "config", "core.autocrlf", "false");
  git(work, "remote", "add", "origin", "../hub.git");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "birth");
  git(work, "push", "-q", "origin", "main");
  const run = (step, env) => execFileSync(process.execPath, ["--import", fake, "scripts/heal.mjs", step], {
    cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, REPO: "x/y", PR: "5", SHA, FAKE_WORLD: join(dir, "world.json"), FAKE_LOG: join(dir, "log"), GITHUB_OUTPUT: join(dir, "out"), ...env },
  });
  return {
    arrive(login, patch, more = {}) {
      const world = JSON.stringify({ sha: SHA, user: { login, id: 9, type: "User" }, files: [{ filename: "game.js", status: "modified", patch }], ...more });
      writeFileSync(join(dir, "world.json"), world);
      writeFileSync(join(dir, "log"), "");
      writeFileSync(join(dir, "out"), "");
      run("look");
      run("examine", { PERSON: readFileSync(join(work, "person.json"), "utf8") });
      const RESULT = /^result=(.*)$/m.exec(readFileSync(join(dir, "out"), "utf8"))[1];
      return () => {
        writeFileSync(join(dir, "world.json"), world);
        writeFileSync(join(dir, "log"), "");
        run("stitch", { RESULT });
        return readFileSync(join(dir, "log"), "utf8");
      };
    },
    hub: (file) => git(work, "--git-dir=../hub.git", "show", `main:${file}`),
    author: () => git(work, "--git-dir=../hub.git", "log", "-1", "--format=%an <%ae>", "main").trim(),
    end: () => rmSync(dir, { recursive: true, force: true }),
  };
}

const wounded = () => ({ status: "alive", born: "2027-01-01", day: 1, misses: 0, log: [{ type: "cut", day: 1, date: "2027-01-01", line: 1, text: BIRTH[0] }] });
const patch = (text) => `@@ -1 +1 @@\n-// † line 1, day 1\n+${text}`;

test("a good line is written down and merged, a wrong one is refused", () => {
  const h = hospital(wounded());
  let log = h.arrive("ann", patch("let WIDTH = 15;"))();
  assert.match(log, /does not recover/);
  assert.equal(JSON.parse(h.hub("state.json")).log.length, 1);
  log = h.arrive("ann", patch("const WIDTH = 4 * 4;"))();
  assert.match(log, /merge commit_title=Day 1: line 1 by ann/);
  assert.match(log, /has a pulse again/);
  assert.doesNotMatch(log, /close/);
  assert.equal(JSON.parse(h.hub("state.json")).log[1].by, "ann");
  h.end();
});

test("a stale branch is healed by hand in the author's name", () => {
  const h = hospital(wounded());
  const log = h.arrive("ann", patch("const WIDTH = 4 * 4;"), { conflict: true })();
  assert.match(log, /close/);
  assert.match(h.hub("game.js"), /^const WIDTH = 4 \* 4;/);
  assert.equal(h.author(), "ann <9+ann@users.noreply.github.com>");
  h.end();
});

test("two people at once: one heals, the other is on call", () => {
  const h = hospital(wounded());
  const ann = h.arrive("ann", patch("const WIDTH = 4 * 4;"));
  const bob = h.arrive("bob", patch("let WIDTH = 8 + 8;"));
  assert.match(bob(), /merge/);
  // Ann was examined while the wound was still open.
  assert.match(ann(), /doctors on call/);
  const types = JSON.parse(h.hub("state.json")).log.map((e) => `${e.type} ${e.by ?? ""}`.trim());
  assert.deepEqual(types, ["cut", "heal bob", "assist ann"]);
  h.end();
});

test("a file outside the game is refused", () => {
  const h = hospital(wounded());
  const log = h.arrive("eve", "", { files: [{ filename: ".github/workflows/day.yml", status: "modified", patch: "@@\n+x" }] })();
  assert.match(log, /only `game.js`/);
  h.end();
});
