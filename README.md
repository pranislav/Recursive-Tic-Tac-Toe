# Recursive tic-tac-toe

Tic-tac-toe nested to any depth from 0 to 4: a board of depth n is a 3×3 grid of boards of depth n−1, and a board of depth 0 is a single cell. Plain HTML, CSS and JavaScript modules, with no build step and no dependencies.

Play online at https://pranislav.github.io/tic-tac-toe/

| Depth | Cells | Game |
| --- | ---: | --- |
| 0 | 1 | A single cell: X takes it and wins |
| 1 | 9 | Classic tic-tac-toe |
| 2 | 81 | Ultimate tic-tac-toe |
| 3 | 729 | Three levels |
| 4 | 6,561 | Four levels |

## Rules

- Cells are numbered 1–9, left to right, top to bottom, at every level. At depth n a move is written (a₁,…,aₙ): board a₁ of the whole board, board a₂ inside it, and so on down to cell aₙ.
- A board is closed once it is won or full. Three in a row wins a board, and winning the whole board wins the game.
- **Shift rule:** after the move (a₁,…,aₙ), the opponent must play in the 3×3 board (a₂,…,aₙ).
- **Fallback (relax the coordinate where the closure happens):** walking from the whole board down to the target, at the first closed board the coordinate naming it is relaxed. Every open board in its place becomes a candidate, and the same rule is applied inside each candidate. At depth 3 this means:
  - If small board (a₂,a₃) is closed, a₃ is relaxed: play anywhere in middle board a₂.
  - If middle board a₂ is closed, a₂ is relaxed: in every open middle board m, play in board (m,a₃) if it is open, otherwise anywhere in m.

  At depth 2 a closed target means play anywhere, as in ultimate tic-tac-toe.

## Features

- A depth selector; each depth keeps its own saved game.
- Two players on one device, or against a simple computer player (O).
- The boards you can play in are highlighted. Hovering over a cell shows where that move would send your opponent.
- Keyboard play: Tab enters the board, the arrow keys move between playable cells (past the end of a row → continues on the next row, and ↓ likewise by columns, so every playable cell can be reached), Enter or Space plays, and focus then jumps to where your opponent must play.
- Undo, a move list that marks each fallback, and counts of boards won at every level. Games are saved in the browser.
- When cells would be too small to tap (depth 4, or depth 3 on phones), the full board becomes a map: pick a board on it and play on the enlarged view. At depth 4 you can instead choose the full board: it opens in full screen, the mouse wheel zooms around the pointer, dragging moves around, and on touch screens you pinch to zoom.

## Code

| File | Responsibility |
| --- | --- |
| `js/rules.js` | Game rules for any depth: board state, legal moves, shift rule and fallback, wins. Pure logic, no DOM. |
| `js/ai.js` | Computer player: scores each legal move by what it wins, blocks and gives away on the reply. |
| `js/view.js` | Renders the full board and the enlarged 81-cell board, built for the chosen depth. |
| `js/panel.js` | Side panel text: turn, explanation of the fallback, tally, move log. |
| `js/storage.js` | Saves one game per depth and the settings in `localStorage`. |
| `js/main.js` | Controller: owns the game state, picks the layout, and connects input to the views. |
| `js/grid.js` | Board geometry and keyboard navigation over playable cells. |
| `js/zoom.js` | Zoom and pan for the full board: wheel, drag and pinch. |
| `js/cursor.js` | Shows the mark to be placed as the mouse cursor. |
| `css/style.css` | Styles, including the map layout and phones. |
| `test/` | Tests for the rules, the computer player, the panel text and the board geometry. |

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
