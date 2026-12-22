// Usage: node scripts/build-site.mjs [state.json] [output folder]
import { cpSync, writeFileSync } from "node:fs";
import { BIRTH, load } from "./body.mjs";
import { TABOO } from "./taboo.mjs";

const [, , stateFile, out = "_site"] = process.argv;
const repo = process.env.GITHUB_REPOSITORY ?? "Kochurin/dying-repo";
const [owner, name] = repo.split("/");
const home = `https://${owner.toLowerCase()}.github.io/${name}/`;
const state = load(stateFile);

cpSync("site", out, { recursive: true });
cpSync("scripts/vitals.mjs", `${out}/vitals.js`);
writeFileSync(`${out}/data.json`, JSON.stringify({ birth: BIRTH, taboo: TABOO, state, repo }));

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const items = state.log.filter((e) => e.type !== "assist").slice(-40).reverse().map((e) => {
  const title = e.type === "cut" ? `Day ${e.day}: line ${e.line} died` : `Day ${e.day}: line ${e.line} healed by ${e.by}`;
  return `<item><title>${xml(title)}</title><description>${xml(e.text.trim())}</description><link>${home}</link><guid isPermaLink="false">${e.type}-${e.line}</guid><pubDate>${new Date(e.date).toUTCString()}</pubDate></item>`;
});
writeFileSync(`${out}/feed.xml`, `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>The Dying Repository</title><link>${home}</link><description>One line dies every day.</description>${items.join("")}</channel></rss>\n`);
