# Recursive tic-tac-toe

Tic-tac-toe nested three levels deep (729 cells). Plain HTML, CSS and JavaScript modules, with no build step and no dependencies.

Play online at https://pranislav.github.io/tic-tac-toe/

## Rules

- Cells are numbered 1–9, left to right, top to bottom, at every level. A move is written (a₁,a₂,a₃): middle board a₁, small board a₂ inside it, cell a₃ inside that.
- Three in a row wins a small board. Three won small boards in a row win a middle board. Three won middle boards in a row win the game. A board is closed once it is won or full.
- **Shift rule:** after the move (a₁,a₂,a₃), the opponent must play in small board (a₂,a₃).
- **Fallback (relax the coordinate where the closure happens):**
  - If small board (a₂,a₃) is closed, a₃ is relaxed: play anywhere in middle board a₂.
  - If middle board a₂ is closed, a₂ is relaxed and the rule is applied again inside every open middle board m: play in board (m,a₃) if it is open, otherwise anywhere in m.

## Features

- Two players on one device, or against a simple computer player (O).
- The boards you can play in are highlighted. On desktop, hovering over a cell shows where that move would send your opponent.
- Undo, a move list that marks each fallback, and counts of boards won. The game is saved in the browser.
- On phones the full board becomes a map: tap it to choose a middle board, then play on the enlarged view.

## Code

| File | Responsibility |
| --- | --- |
| `js/rules.js` | Game rules: board state, legal moves, shift rule and fallback, wins. Pure logic, no DOM. |
| `js/ai.js` | Computer player: scores each legal move by what it wins, blocks and gives away on the reply. |
| `js/view.js` | Renders the full board and the enlarged middle board. |
| `js/panel.js` | Side panel text: turn, explanation of the fallback, tally, move log. |
| `js/storage.js` | Saves the current game in `localStorage`. |
| `js/main.js` | Controller: owns the game state and connects input to the views. |
| `css/style.css` | Styles, including the phone layout. |
| `test/` | Tests for the rules, the computer player and the board geometry. |

## Run locally

Browsers do not load JavaScript modules from `file://`, so serve the folder:

```sh
npm start        # or: python3 -m http.server 8000
```

Then open http://localhost:8000.

## Test

Requires Node.js 18 or newer:

```sh
npm test
```
