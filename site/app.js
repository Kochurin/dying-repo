const $ = (id) => document.getElementById(id);
const el = (tag, text = "", className = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
};
const link = (text, href) => Object.assign(el("a", text), { href });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const [{ birth, taboo, state, repo }, vitalsSource] = await Promise.all([
  fetch("data.json").then((r) => r.json()),
  fetch("vitals.js").then((r) => r.text()),
]);
const github = `https://github.com/${repo}`;
const profile = (login) => link(`@${login}`, `https://github.com/${encodeURIComponent(login)}`);

// --- The body on any day ----------------------------------------------------

function bodyOn(day) {
  const lines = birth.map((text, i) => ({ n: i + 1, text, kind: "original" }));
  for (const e of state.log) {
    if (e.day > day) continue;
    if (e.type === "cut") lines[e.line - 1] = { n: e.line, text: `// † line ${e.line}, day ${e.day}${taboo[e.line] ? `, never again: ${taboo[e.line].join(" ")}` : ""}`, kind: "hole", day: e.day, was: e.text };
    if (e.type === "heal") lines[e.line - 1] = { n: e.line, text: e.text, kind: "healed", day: e.day, by: e.by, pr: e.pr };
  }
  return lines;
}

// --- The game lives in a worker: a broken game must not break the page ------

const wrap = (code, host) => URL.createObjectURL(new Blob([
  `"use strict";\nconst api = (() => {\n${code}\nreturn { start, turn, pause, step, delay, draw };\n})();\n${host}`,
], { type: "text/javascript" }));

const GAME_HOST = `(() => {
  let game, timer;
  const show = () => postMessage({ rows: api.draw(game), mood: game.mood, score: game.score });
  const loop = () => {
    api.step(game);
    show();
    if (game.mood === "playing") timer = setTimeout(loop, Math.max(40, Number(api.delay(game)) || 200));
  };
  onmessage = ({ data }) => {
    if (data.turn) return api.turn(game, data.turn);
    clearTimeout(timer);
    if (data.pause) api.pause(game);
    else game = api.start(data.seed);
    show();
    if (game.mood === "playing") timer = setTimeout(loop, 200);
  };
})();`;

function spawn(code, host, { onmessage, onfail, limit }) {
  const url = wrap(code, host);
  const worker = new Worker(url);
  let watch;
  const stop = () => {
    clearTimeout(watch);
    worker.terminate();
    URL.revokeObjectURL(url);
  };
  const fail = (text) => { stop(); onfail(text); };
  const wait = () => {
    clearTimeout(watch);
    watch = setTimeout(() => fail("It never stops thinking."), limit);
  };
  worker.onmessage = ({ data }) => { clearTimeout(watch); onmessage(data, wait); };
  worker.onerror = (e) => { e.preventDefault(); fail(e.message || "It does not wake up."); };
  wait();
  return { worker, stop };
}

const LOOK = { ".": "dot", o: "o", "@": "head", "*": "apple", $: "gold", X: "crash" };
const cells = Array.from({ length: 16 * 12 }, () => $("screen").appendChild(el("i")));
function paint(rows) {
  const text = Array.isArray(rows) ? rows : [];
  cells.forEach((node, i) => {
    node.className = LOOK[String(text[Math.floor(i / 16)] ?? "")[i % 16]] ?? "";
  });
}

let run = null;
let mood = "";
let code = "";

function cover(message, button) {
  $("cover").hidden = !message && !button;
  $("message").textContent = message;
  $("play").hidden = !button;
  $("play").textContent = button || "Play";
}

function halt() {
  run?.stop();
  run = null;
  mood = "";
  $("pause").disabled = true;
  $("pause").textContent = "Pause";
}

function play() {
  halt();
  cover("", "");
  $("score").textContent = "Score 0";
  run = spawn(code, GAME_HOST, {
    limit: 2500,
    onmessage(frame, wait) {
      paint(frame.rows);
      $("score").textContent = `Score ${frame.score}`;
      mood = frame.mood;
      if (mood === "playing") wait();
      $("pause").disabled = mood !== "playing" && mood !== "paused";
      $("pause").textContent = mood === "paused" ? "Resume" : "Pause";
      if (mood === "crashed") cover(`Crashed with ${frame.score}.`, "Play again");
      if (mood === "won") cover("You filled the whole world.", "Play again");
    },
    onfail(text) {
      halt();
      cover(text, "Try again");
    },
  });
  run.worker.postMessage({ seed: 1 + Math.floor(Math.random() * 2147483000) });
  $("screen").focus({ preventScroll: true });
}

const turn = (heading) => { if (run && mood === "playing") run.worker.postMessage({ turn: heading }); };
const togglePause = () => { if (run && (mood === "playing" || mood === "paused")) run.worker.postMessage({ pause: true }); };

const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" };
addEventListener("keydown", (e) => {
  if (!run || e.target === $("slider") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYS[e.code]) { e.preventDefault(); turn(KEYS[e.code]); }
  if (e.code === "Space" && e.target.tagName !== "BUTTON") { e.preventDefault(); togglePause(); }
});
document.querySelectorAll("[data-turn]").forEach((b) => b.addEventListener("pointerdown", () => turn(b.dataset.turn)));
$("play").onclick = play;
$("pause").onclick = togglePause;
document.addEventListener("visibilitychange", () => { if (document.hidden && mood === "playing") togglePause(); });

// --- Vital signs ------------------------------------------------------------

const VITALS_HOST = `${vitalsSource.replace(/^export /gm, "")}\npostMessage(vitals(api));`;
const NAMES = ["heart", "legs", "nerves", "skin", "pain", "stomach", "garden", "gold", "breath", "eyes"];
let exam = null;

function listen(source, done) {
  exam?.stop();
  const show = (signs) => {
    $("signs").replaceChildren(...signs.map((s) => el("li", s.ok ? s.id : `${s.id}: ${s.detail}`, s.ok ? "" : "bad")));
    done(signs.every((s) => s.ok));
  };
  exam = spawn(source, VITALS_HOST, {
    limit: 6000,
    onmessage(signs) { exam.stop(); show(signs); },
    onfail(text) {
      $("signs").replaceChildren(el("li", `Coma. ${text}`, "bad"), ...NAMES.map((n) => el("li", n, "off")));
      done(false);
    },
  });
}

// --- The page ---------------------------------------------------------------

const last = state.day;
const alive = state.status === "alive";

function view(day) {
  const lines = bodyOn(day);
  const holes = lines.filter((l) => l.kind === "hole");
  const healed = lines.filter((l) => l.kind === "healed");
  code = lines.map((l) => l.text).join("\n");

  $("day").textContent = `Day ${day}`;
  $("when").textContent = day === last ? "Today" : day === 0 ? "At birth" : `Back on day ${day}`;
  $("today").hidden = day === last;
  $("slider").setAttribute("aria-valuetext", `Day ${day}`);

  const status = $("state");
  status.className = holes.length ? "state bad" : "state";
  if (day < last) status.textContent = holes.length ? `That day ended with ${plural(holes.length, "open wound")}.` : "That day ended well.";
  else if (state.status === "dead") status.textContent = `It died on ${state.ended}, after ${plural(last, "day")}. This is its last body.`;
  else if (state.status === "immortal") status.textContent = "Not one original line is left, and it is still alive. It is free.";
  else if (state.status === "unborn") status.textContent = "It is healthy. Nobody has touched it yet.";
  else if (holes.length) status.textContent = `No pulse. ${plural(7 - state.misses, "day")} left to save it.`;
  else status.textContent = "It has a pulse.";

  $("count").textContent = `${100 - holes.length - healed.length} original lines, ${healed.length} written by strangers, ${plural(holes.length, "hole")}`;
  $("code").replaceChildren(...lines.map((l) => {
    const li = el("li", "", l.kind === "original" ? "" : l.kind);
    li.append(el("span", String(l.n)), el("code", l.text || " "));
    if (l.by) li.append(profile(l.by));
    if (l.day === day) li.classList.add("fresh");
    return li;
  }));

  halt();
  paint([]);
  $("score").textContent = "Score 0";
  cover("", "Play");
  listen(code, (ok) => {
    if (!run && !ok) cover(day === last ? "It is hurt. You can still try." : "It was hurt that day. You can still try.", "Try to play");
  });
}

function help() {
  const box = $("help");
  const holes = bodyOn(last).filter((l) => l.kind === "hole");
  if (!alive || !holes.length) {
    box.append(el("h2", alive || state.status === "unborn" ? "Nothing to heal right now" : "The story is over"));
    box.append(el("p", state.paused ? "The countdown has not started yet." : alive || state.status === "unborn" ? "The next line dies tomorrow, some time after 15:17 UTC." : "This repository no longer accepts repairs. You can still visit any day of its life."));
    return;
  }
  box.className = "help open";
  box.append(el("h2", holes.length === 1 ? "Line " + holes[0].n + " needs you" : `${holes.length} lines need you. Pick one`));
  for (const h of holes) {
    const p = el("p", `Line ${h.n} was `);
    p.append(el("code", h.was.trim()));
    if (taboo[h.n]) p.append(". Write it without ", ...taboo[h.n].flatMap((t, i) => (i ? [" and ", el("code", t)] : [el("code", t)])), ".");
    box.append(p);
  }
  const steps = el("ol");
  const first = el("li");
  first.append(link("Open game.js on GitHub", `${github}/edit/main/game.js#L${holes[0].n}`), " and find the line that starts with ", el("code", "// †"), ".");
  steps.append(first, el("li", "Replace it with one line that does the same job in different words."), el("li", "Open a pull request. A robot answers in a minute or two."));
  box.append(steps, el("p", "Use only names that are already in the game, and add no comments. Swapping const and let is not enough. You can do this once, so make it yours."));
}

function lists() {
  const heals = state.log.filter((e) => e.type === "heal").reverse();
  $("people").replaceChildren(...heals.map((e) => {
    const li = el("li");
    li.append(el("span", `day ${e.day}`), profile(e.by));
    return li;
  }));
  if (!heals.length) $("people").append(el("li", "Nobody yet."));
  const doctors = [...new Set(state.log.filter((e) => e.type === "assist").map((e) => e.by))];
  if (doctors.length) {
    $("oncall").append("Doctors on call: ");
    doctors.forEach((d, i) => $("oncall").append(i ? ", " : "", profile(d)));
  }
  const cuts = state.log.filter((e) => e.type === "cut").reverse();
  $("graves").replaceChildren(...cuts.map((e) => {
    const li = el("li");
    li.append(el("span", `day ${e.day}`), el("code", e.text.trim()));
    return li;
  }));
  if (!cuts.length) $("graves").append(el("li", "None yet."));
}

$("source").href = github;
$("slider").max = last;
$("slider").value = last;
$("slider").disabled = !last;
$("slider").oninput = (e) => view(Number(e.target.value));
$("today").onclick = () => { $("slider").value = last; view(last); };
help();
lists();
view(last);
