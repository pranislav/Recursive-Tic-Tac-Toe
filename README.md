# Recursive tic-tac-toe

Tic-tac-toe nested three levels deep (729 cells), in one static `index.html` with no build step.

## Rules

- Cells are numbered 1–9, left to right, top to bottom, at every level. A move is written (a₁,a₂,a₃): big-board cell a₁, middle-board cell a₂, small-board cell a₃.
- Three in a row wins a small board. Three won small boards in a row win a middle board. Three won middle boards in a row win the game. A board is closed once it is won or full.
- **Shift rule:** after the move (a₁,a₂,a₃), the opponent must play in small board (a₂,a₃).
- **Fallback (relax the coordinate where the closure happens):**
  - If middle board a₂ is closed, a₂ is relaxed: play in any open board (·,a₃).
  - If only small board (a₂,a₃) is closed, a₃ is relaxed: play anywhere in (a₂,·).
  - If no open board matches, play anywhere.

## Features

- Two players on one device, or against a simple computer player (O).
- The boards you can play in are highlighted. On desktop, hovering over a cell shows where that move would send your opponent.
- Undo, a move list that marks each fallback, and counts of boards won. The game is saved in the browser.
- On phones the full board becomes a map: tap it to choose a middle board, then play on the enlarged view.

## Run

Open `index.html` in a browser, or serve the folder with GitHub Pages (Settings → Pages → Deploy from branch → `main`, `/ (root)`).
