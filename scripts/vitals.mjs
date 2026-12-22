// Ten vital signs. Each one plays the game and reports a symptom when it fails.
// Shared by the pull request check and by the page, so both see the same patient.

export const WIDTH = 16;
export const HEIGHT = 12;
export const API = ["start", "turn", "pause", "step", "delay", "draw"];

const must = (condition, message) => {
  if (!condition) throw new Error(message);
};
const at = (x, y) => ({ x, y });
const cell = (c) => (c ? `${c.x},${c.y}` : "nowhere");
const inside = (c) => !!c && Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.y >= 0 && c.x < WIDTH && c.y < HEIGHT;
const body = (g) => g.snake.map(cell).join(" ");

export function vitals(api) {
  const { start, turn, pause, step, delay, draw } = api;

  // Puts the next apple right in front of the snake and lets it eat.
  const feed = (g) => {
    const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[g.queue[0] ?? g.heading];
    g.apple = at(g.snake[0].x + dir[0], g.snake[0].y + dir[1]);
    step(g);
  };
  // Walks in a 2x2 circle, so the snake can live as long as a test needs.
  const circle = ["down", "left", "up", "right"];
  const walk = (g, i) => {
    turn(g, circle[i % 4]);
    step(g);
  };
  const far = (g) => (g.apple = at(15, 0));

  const checks = [
    ["heart", "It does not start.", () => {
      const g = start(7);
      must(g.mood === "playing" && g.score === 0 && g.eaten === 0, "A new game is not ready to play.");
      must(g.heading === "right" && g.queue.length === 0, "A new snake does not know where to go.");
      must(body(g) === "3,6 2,6 1,6", "The snake is born with the wrong body.");
      must(!g.gold, "Gold appears before it is earned.");
    }],
    ["legs", "It cannot move.", () => {
      const g = start(7);
      far(g);
      step(g);
      must(body(g) === "4,6 3,6 2,6", "The snake does not crawl to the right.");
      for (const [heading, where] of [["down", "4,7"], ["left", "3,7"], ["up", "3,6"], ["right", "4,6"]]) {
        g.snake = [g.snake[0]];
        turn(g, heading);
        step(g);
        must(g.mood === "playing" && cell(g.snake[0]) === where, `The snake cannot go ${heading}.`);
      }
    }],
    ["nerves", "It does not obey.", () => {
      let g = start(7);
      far(g);
      turn(g, "left");
      step(g);
      must(g.mood === "playing" && cell(g.snake[0]) === "4,6", "The snake turns back into its own neck.");
      g = start(7);
      far(g);
      for (const heading of ["up", "up", "up", "left", "down"]) turn(g, heading);
      must(g.queue.join() === "up,left", "Quick turns are forgotten or remembered twice.");
      step(g);
      must(cell(g.snake[0]) === "3,5" && g.queue.join() === "left", "Turns are not taken one at a time.");
      for (const [from, back] of [["up", "down"], ["down", "up"], ["left", "right"]]) {
        g = start(7);
        g.heading = from;
        turn(g, back);
        must(g.queue.length === 0, `The snake turns from ${from} straight to ${back}.`);
      }
    }],
    ["skin", "It feels no walls.", () => {
      for (const [x, y, heading] of [[15, 6, "right"], [0, 6, "left"], [5, 0, "up"], [5, 11, "down"]]) {
        const g = start(7);
        g.apple = at(8, 8);
        g.snake = [at(x, y)];
        g.heading = heading;
        step(g);
        must(g.mood === "crashed", `The snake leaves the world going ${heading}.`);
        must(g.snake.every(inside), "The snake ends up outside the world.");
        step(g);
        must(g.mood === "crashed", "A crashed snake gets up again.");
      }
    }],
    ["pain", "It does not notice biting itself.", () => {
      let g = start(7);
      g.apple = at(15, 0);
      g.snake = [at(5, 5), at(5, 6), at(6, 6), at(6, 5), at(6, 4), at(5, 4)];
      g.heading = "up";
      turn(g, "right");
      step(g);
      must(g.mood === "crashed", "The snake passes through its own body.");
      g = start(7);
      g.apple = at(15, 0);
      g.snake = [at(5, 5), at(5, 6), at(6, 6), at(6, 5)];
      g.heading = "up";
      turn(g, "right");
      step(g);
      must(g.mood === "playing", "The snake cannot follow its own tail.");
    }],
    ["stomach", "It cannot eat.", () => {
      const g = start(7);
      feed(g);
      must(body(g) === "4,6 3,6 2,6 1,6", "The snake does not grow after an apple.");
      must(g.score === 1 && g.eaten === 1, "An apple is not counted.");
      must(inside(g.apple) && cell(g.apple) !== "4,6", "No new apple appears.");
    }],
    ["garden", "Apples grow in the wrong places.", () => {
      const seen = new Set();
      for (let seed = 1; seed <= 150; seed++) {
        const g = start(seed * 7919);
        for (let i = 0; i < 3; i++) {
          must(inside(g.apple), "An apple grows outside the world.");
          must(!g.snake.some((p) => cell(p) === cell(g.apple)), "An apple grows inside the snake.");
          seen.add(cell(g.apple));
          feed(g);
        }
      }
      must(seen.size > 120, "Apples keep growing in the same places.");
      must([...seen].some((c) => c.startsWith("15,")) && [...seen].some((c) => c.endsWith(",11")), "Part of the world is barren.");
      const same = start(7);
      const apples = new Set();
      for (let i = 0; i < 20; i++) {
        same.snake = [at(3, 6)];
        same.gold = null;
        feed(same);
        apples.add(cell(same.apple));
      }
      must(apples.size > 10, "Every apple grows in the same place.");
      const g = start(7);
      g.snake = [];
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (x + y) g.snake.push(at(x, y));
      g.apple = at(0, 0);
      g.heading = "left";
      step(g);
      must(g.mood === "won", "Filling the whole world does not win the game.");
    }],
    ["gold", "It has lost the taste for gold.", () => {
      const fed = (seed) => {
        const g = start(seed);
        g.snake = [at(1, 6)];
        for (let i = 0; i < 5; i++) {
          must(!g.gold, "Gold appears too early.");
          feed(g);
        }
        must(inside(g.gold), "The fifth apple brings no gold.");
        must(cell(g.gold) !== cell(g.apple) && !g.snake.some((p) => cell(p) === cell(g.gold)), "Gold is buried under something.");
        return g;
      };
      for (let seed = 1; seed <= 400; seed++) fed(seed * 104729);
      let g = fed(7);
      g.apple = at(15, 0);
      g.gold = at(g.snake[0].x + 1, g.snake[0].y);
      step(g);
      must(g.score === 10 && !g.gold, "Gold is not worth five points.");
      g = fed(7);
      g.snake = [g.snake[0]];
      g.gold = at(0, 0);
      g.apple = at(15, 0);
      for (let i = 0; i < 29; i++) walk(g, i);
      must(g.gold, "Gold melts too soon.");
      walk(g, 29);
      must(!g.gold && g.mood === "playing", "Gold never melts.");
    }],
    ["breath", "Its rhythm is broken.", () => {
      const g = start(7);
      must(delay(g) === 200, "The snake starts at the wrong pace.");
      g.eaten = 4;
      must(delay(g) === 160, "The snake does not speed up.");
      g.eaten = 50;
      must(delay(g) === 80, "The snake has no top speed.");
      pause(g);
      must(g.mood === "paused", "The game cannot be paused.");
      const before = body(g);
      step(g);
      must(body(g) === before, "The snake crawls while paused.");
      pause(g);
      must(g.mood === "playing", "The game does not wake up after a pause.");
    }],
    ["eyes", "It cannot be seen.", () => {
      const g = start(7);
      g.apple = at(9, 2);
      g.gold = at(0, 0);
      const blank = ".".repeat(WIDTH);
      const want = Array(HEIGHT).fill(blank);
      want[0] = "$" + blank.slice(1);
      want[2] = blank.slice(0, 9) + "*" + blank.slice(10);
      want[6] = ".oo@" + blank.slice(4);
      must(draw(g).join("\n") === want.join("\n"), "The picture is wrong.");
      g.gold = null;
      g.apple = null;
      g.mood = "crashed";
      want[0] = want[2] = blank;
      want[6] = ".ooX" + blank.slice(4);
      must(draw(g).join("\n") === want.join("\n"), "The last picture is wrong.");
    }],
  ];

  return checks.map(([id, symptom, run]) => {
    try {
      run();
      return { id, ok: true };
    } catch (error) {
      const known = error instanceof Error && error.constructor === Error;
      return { id, ok: false, symptom, detail: String(error?.message ?? error).slice(0, 160), crash: !known };
    }
  });
}

export const IDS = ["heart", "legs", "nerves", "skin", "pain", "stomach", "garden", "gold", "breath", "eyes"];
