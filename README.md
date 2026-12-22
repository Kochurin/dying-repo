# The Dying Repository

There is a snake game in this repository. It was born with 100 lines of code. Every day a script deletes one of those lines at random, and the game breaks.

It stays alive only while people keep writing new lines for it.

**[Play it, or visit any day of its life](https://kochurin.github.io/dying-repo/)**

## Save it

1. Open [`game.js`](game.js) and find a line that starts with `// †`. A line of code used to be there.
2. Replace it with one line that does the same job **in different words**. The dead line itself is not accepted, even with other spaces or brackets, or with `const` and `let` swapped.
   The gravestone may also say `never again: pop !`. Those words died with the line, and your replacement may not use them.
3. Open a pull request. A robot examines the snake and answers in a minute or two.

The original text is in [`birth/game.js`](birth/game.js), so you can always see what the lost line did. To take the pulse at home, run `npm run pulse` with Node 24 or newer. There is nothing to install.

## Rules

- One original line dies every day. Lines made only of brackets are bones, and bones do not die.
- One person can give the snake one line, once.
- Some words die with their line. Every line still has at least one answer.
- The first line that works is merged. If yours also works but comes later that day, you join the doctors on call and keep your own line for another day.
- Use only names and strings that are already in the game. No comments, up to 100 characters.
- After seven days in a row without a pulse the snake is dead. The repository is closed and does not come back.
- If all 100 original lines die and the snake is still alive, it is free. By then every one of them will have been replaced by someone who came to help.

## How it works

| File | What it is |
|---|---|
| `game.js` | The snake today |
| `birth/game.js` | The snake on the day it was born |
| `state.json` | Everything that has happened to it |
| `scripts/vitals.mjs` | Ten vital signs that decide whether it has a pulse |
| `scripts/body.mjs` | The rules of life and death |

The robot never checks out a pull request. It reads one line of it as text and compares every word with a short list. Only then does it run the game, in a separate process and in a job that cannot write to the repository.

If you find a way around that, please report it privately through the Security tab.
