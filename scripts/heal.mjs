// Two steps, run by .github/workflows/heal.yml in two separate jobs.
//   examine  runs the new line. It holds no rights to change anything.
//   stitch   writes the result down. It never runs the new line.
// The pull request itself is never checked out: only one line of it is read.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply, compose, examine, load, readRepair, save, wounds } from "./body.mjs";

const { REPO, PR, SHA } = process.env;
const sh = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const api = (...args) => sh("gh", "api", ...args);

function look() {
  const pr = JSON.parse(api(`repos/${REPO}/pulls/${PR}`));
  if (pr.head.sha !== SHA) throw new Error("The pull request has changed. The newer run will look at it.");
  const files = JSON.parse(api(`repos/${REPO}/pulls/${PR}/files?per_page=5`));
  const brief = files.map(({ filename, status, patch }) => ({ filename, status, patch: patch?.slice(0, 5000) }));
  return { login: pr.user.login, id: pr.user.id, type: pr.user.type, files: brief };
}

function judge(person) {
  try {
    const repair = readRepair(person.files);
    return { ...repair, ...examine(load(), { ...repair, login: person.login, type: person.type }) };
  } catch (error) {
    return { verdict: "reject", reason: error.message };
  }
}

function stitch(result) {
  if (!/^\d+$/.test(PR) || !/^[0-9a-f]{40}$/.test(SHA)) throw new Error("Strange input.");
  if (result.verdict === "reject") return reply(rejection(result), false);
  const { login, id } = look();

  for (let attempt = 1; ; attempt++) {
    sh("git", "fetch", "-q", "origin", "main");
    sh("git", "reset", "-q", "--hard", "origin/main");
    const before = load();
    // Someone may have been faster while the line was being examined.
    const verdict = recheck(before, { ...result, login });
    if (verdict === "late") return reply("Someone was faster, and this wound is already closed. Thank you for coming.", true);
    const after = apply(before, { ...result, verdict, login, pr: Number(PR), date: new Date().toISOString().slice(0, 10) });
    save(after);
    // The log goes first. game.js follows with the merge, or right here if the merge fails.
    sh("git", "add", "state.json");
    sh("git", "commit", "-q", "-m", verdict === "heal" ? `Day ${after.day}: line ${result.line} healed by ${login}` : `Day ${after.day}: ${login} was on call`);
    try {
      sh("git", "push", "-q", "origin", "HEAD:main");
    } catch (error) {
      if (attempt >= 8) throw error;
      continue;
    }
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "changed=yes\n");
    if (verdict === "assist") return reply("Your line works, but someone closed this wound first. You are on today's list of doctors on call. Your own line is still yours to give.", true);

    let merged = true;
    try {
      api("-X", "PUT", `repos/${REPO}/pulls/${PR}/merge`, "-f", "merge_method=squash", "-f", `sha=${SHA}`,
        "-f", `commit_title=Day ${after.day}: line ${result.line} by ${login}`, "-f", "commit_message=");
    } catch {
      merged = false;
      writeBody(login, id, after.day, result.line);
    }
    const open = wounds(after).length;
    return reply(`Line ${result.line} is yours now. ${open ? `The snake still has ${open} open ${open === 1 ? "wound" : "wounds"}.` : "The snake has a pulse again."}`, !merged);
  }
}

// Fallback for a stale branch: write the healed game.js in the author's name.
function writeBody(login, id, day, line) {
  for (let attempt = 1; ; attempt++) {
    sh("git", "fetch", "-q", "origin", "main");
    sh("git", "reset", "-q", "--hard", "origin/main");
    writeFileSync("game.js", compose(load()));
    if (!sh("git", "status", "--porcelain", "game.js")) return;
    sh("git", "add", "game.js");
    sh("git", "commit", "-q", "--author", `${login} <${id}+${login}@users.noreply.github.com>`, "-m", `Day ${day}: line ${line} by ${login}`);
    try {
      return sh("git", "push", "-q", "origin", "HEAD:main");
    } catch (error) {
      if (attempt >= 8) throw error;
    }
  }
}

export function recheck(state, { verdict, line, login }) {
  const mine = (e) => e.by?.toLowerCase() === login.toLowerCase();
  if (state.status !== "alive") return "late";
  const open = wounds(state).includes(line);
  if (verdict === "heal" && open) return state.log.some((e) => e.type === "heal" && mine(e)) ? "late" : "heal";
  if (open || state.log.some((e) => e.line === line && mine(e))) return "late";
  return state.log.some((e) => e.type === "cut" && e.line === line && e.day === state.day) ? "assist" : "late";
}

function rejection({ reason, signs = [] }) {
  const list = signs.map((s) => `- **${s.id}**: \`${String(s.detail).replaceAll("`", "'")}\``).join("\n");
  return `${reason}${list ? `\n\n${list}` : ""}\n\nPush a new commit to try again.`;
}

function reply(text, close) {
  const file = join(mkdtempSync(join(tmpdir(), "reply-")), "text.md");
  writeFileSync(file, text);
  sh("gh", "pr", "comment", PR, "--repo", REPO, "--body-file", file);
  if (close) sh("gh", "pr", "close", PR, "--repo", REPO);
}

if (process.argv[2] === "look") writeFileSync("person.json", JSON.stringify(look()));
if (process.argv[2] === "examine") {
  const result = judge(JSON.parse(process.env.PERSON));
  console.log(result);
  appendFileSync(process.env.GITHUB_OUTPUT, `result=${JSON.stringify(result)}\n`);
}
if (process.argv[2] === "stitch") stitch(JSON.parse(process.env.RESULT));
