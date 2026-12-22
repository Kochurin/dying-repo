const WIDTH = 16;
const HEIGHT = 12;
const START_LENGTH = 3;
const START_DELAY = 200;
const FASTEST_DELAY = 80;
const GOLD_EVERY = 5;
const GOLD_LIFE = 30;

const EMPTY = ".";
const HEAD = "@";
const BODY = "o";
const APPLE = "*";
const GOLD = "$";
const CRASH = "X";

const MOVES = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function random(game, limit) {
  game.seed = (game.seed * 16807) % 2147483647;
  return game.seed % limit;
}

function same(a, b) {
  return a.x === b.x && a.y === b.y;
}

function hits(cells, cell) {
  return cells.some((part) => same(part, cell));
}

function freeCell(game) {
  const taken = [...game.snake, game.apple, game.gold].filter(Boolean);
  const free = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const cell = { x: x, y: y };
      if (!hits(taken, cell)) free.push(cell);
    }
  }
  return free[random(game, free.length)];
}

function start(seed) {
  const game = {};
  game.seed = seed;
  game.mood = "playing";
  game.heading = "right";
  game.queue = [];
  game.score = 0;
  game.eaten = 0;
  game.snake = [];
  for (let i = 0; i < START_LENGTH; i++) {
    game.snake.push({ x: START_LENGTH - i, y: HEIGHT / 2 });
  }
  game.apple = freeCell(game);
  return game;
}

function opposite(a, b) {
  return MOVES[a].x === -MOVES[b].x && MOVES[a].y === -MOVES[b].y;
}

function turn(game, heading) {
  const last = [game.heading, ...game.queue].pop();
  if (heading === last) return;
  if (opposite(heading, last)) return;
  if (game.queue.length < 2) game.queue.push(heading);
}

function pause(game) {
  const before = game.mood;
  if (before === "playing") game.mood = "paused";
  if (before === "paused") game.mood = "playing";
}

function nextHead(game) {
  const move = MOVES[game.heading];
  return { x: game.snake[0].x + move.x, y: game.snake[0].y + move.y };
}

function outside(cell) {
  return cell.x < 0 || cell.y < 0 || cell.x >= WIDTH || cell.y >= HEIGHT;
}

function dropGold(game) {
  game.gold = freeCell(game);
  game.goldLeft = GOLD_LIFE;
}

function ageGold(game) {
  if (game.gold) game.goldLeft -= 1;
  if (game.goldLeft === 0) game.gold = null;
}

function eatGold(game) {
  game.score += 5;
  game.gold = null;
}

function eatApple(game) {
  game.score += 1;
  game.eaten += 1;
  game.apple = freeCell(game);
  if (!game.apple) game.mood = "won";
  if (game.eaten % GOLD_EVERY === 0) dropGold(game);
}

function step(game) {
  if (game.mood !== "playing") return;
  if (game.queue.length) game.heading = game.queue.shift();
  const head = nextHead(game);
  const ate = same(head, game.apple);
  if (!ate) game.snake.pop();
  if (outside(head) || hits(game.snake, head)) return (game.mood = "crashed");
  game.snake.unshift(head);
  ageGold(game);
  if (game.gold && same(head, game.gold)) eatGold(game);
  if (ate) eatApple(game);
}

function delay(game) {
  return Math.max(FASTEST_DELAY, START_DELAY - game.eaten * 10);
}

function draw(game) {
  const rows = [];
  for (let y = 0; y < HEIGHT; y++) {
    rows.push(Array(WIDTH).fill(EMPTY));
  }
  const put = (cell, mark) => (rows[cell.y][cell.x] = mark);
  if (game.apple) put(game.apple, APPLE);
  if (game.gold) put(game.gold, GOLD);
  game.snake.forEach((part) => put(part, BODY));
  put(game.snake[0], game.mood === "crashed" ? CRASH : HEAD);
  return rows.map((row) => row.join(""));
}
