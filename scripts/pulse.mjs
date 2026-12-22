// Takes the pulse of a game. The game runs in a separate process with a time
// limit and with no access to files, network or child processes.
// Usage: node scripts/pulse.mjs [file]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { API, IDS, vitals } from "./vitals.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export function pulse(code) {
  const run = spawnSync(process.execPath, ["--permission", "--disallow-code-generation-from-strings", `--allow-fs-read=${here}`, "--max-old-space-size=128", join(here, "pulse.mjs"), "--inside"], {
    input: code, encoding: "utf8", timeout: 5000, maxBuffer: 1e6, env: {}, killSignal: "SIGKILL",
  });
  let signs;
  try {
    signs = JSON.parse(run.stdout);
  } catch {
    const detail = run.error?.code === "ETIMEDOUT" ? "The game never stops thinking." : "The game does not wake up.";
    signs = IDS.map((id) => ({ id, ok: false, symptom: "No response.", detail }));
  }
  return { alive: signs.every((s) => s.ok), signs };
}

function inside() {
  const code = readFileSync(0, "utf8");
  let api;
  try {
    // An empty context: no process, no network, and no way to turn text into code.
    api = runInNewContext(`"use strict";\n(() => {\n${code}\nreturn { ${API.join(", ")} };\n})()`, {}, { contextCodeGeneration: { strings: false, wasm: false } });
  } catch (error) {
    const detail = String(error?.message ?? error).slice(0, 160);
    return IDS.map((id) => ({ id, ok: false, symptom: "Coma.", detail }));
  }
  return vitals(api);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--inside") {
    process.stdout.write(JSON.stringify(inside()));
  } else {
    const { alive, signs } = pulse(readFileSync(process.argv[2] ?? join(here, "..", "game.js"), "utf8"));
    for (const s of signs) console.log(`${s.ok ? "ok  " : "FAIL"} ${s.id}${s.ok ? "" : `: ${s.symptom} ${s.detail}`}`);
    console.log(alive ? "\nIt has a pulse." : "\nNo pulse.");
    process.exitCode = alive ? 0 : 1;
  }
}
