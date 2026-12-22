// Runs once a day. Running it twice on the same day changes nothing.
import { load, save, tick } from "./body.mjs";

const state = load();
const next = tick(state, new Date().toISOString().slice(0, 10));
if (JSON.stringify(next) === JSON.stringify(state)) {
  console.log("Nothing to do.");
} else {
  save(next);
  const last = next.log.at(-1);
  const cut = next.day !== state.day;
  console.log(cut ? `Day ${next.day}: line ${last.line} died` : next.status === "alive" ? `Day ${next.day}: no pulse for ${next.misses}` : `Day ${next.day}: ${next.status}`);
}
