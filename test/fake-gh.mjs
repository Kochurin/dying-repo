// Replaces `gh` with a small imitation, so heal.mjs can be tested without GitHub.
import cp from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const real = cp.execFileSync;
const world = JSON.parse(readFileSync(process.env.FAKE_WORLD, "utf8"));
cp.execFileSync = (cmd, args, options) => {
  if (cmd !== "gh") return real(cmd, args, options);
  const line = args.join(" ");
  const note = (text) => appendFileSync(process.env.FAKE_LOG, text + "\n");
  if (line.includes("/files")) return JSON.stringify(world.files);
  if (line.includes("/merge")) {
    note("merge " + args.find((a) => a.startsWith("commit_title")));
    if (world.conflict) throw new Error("409");
    return "{}";
  }
  if (line.startsWith("api")) return JSON.stringify({ head: { sha: world.sha }, user: world.user });
  if (args[1] === "comment") note("comment " + readFileSync(args.at(-1), "utf8"));
  if (args[1] === "close") note("close");
  return "";
};
syncBuiltinESMExports();
