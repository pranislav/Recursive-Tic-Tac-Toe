/**
 * DOM rendering of the boards. Views hold references to their elements
 * instead of looking them up by generated ids, and never change game state.
 */
import { Player, Status, formatMove, joinIndex } from './rules.js';

const DEPTH = 3;
const smallBoardOf = (move) => Math.floor(move / 9);
const middleBoardOf = (smallBoard) => Math.floor(smallBoard / 9);

const SVG_NS = 'http://www.w3.org/2000/svg';
const SYMBOL = { [Player.X]: 'x', [Player.O]: 'o' };

function createElement(tag, className, attributes = {}) {
  const element = document.createElement(tag);
  element.className = className;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/**
 * Strokes of each mark, in the order a hand draws them. pathLength="1" lets
 * the CSS ink-in animation treat every stroke the same whatever its length.
 * The O starts at the top and runs counter-clockwise.
 */
const STROKES = {
  [Player.X]: ['M2.2 2.2L7.8 7.8', 'M7.8 2.2L2.2 7.8'],
  [Player.O]: ['M5 1.9A3.1 3.1 0 1 0 5 8.1A3.1 3.1 0 1 0 5 1.9'],
};

/** An X or O as inline SVG, one <path class="stroke"> per pen stroke. */
export function createMark(player) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 10 10');
  svg.setAttribute('class', `mark ${SYMBOL[player]}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of STROKES[player]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'stroke');
    path.setAttribute('d', d);
    path.setAttribute('pathLength', '1');
    svg.append(path);
  }
  return svg;
}

/** Shows a board's status as classes plus a large stamp for a winner. */
function renderBoardStatus(element, status) {
  if (element.dataset.status === String(status)) return;
  element.dataset.status = status;
  element.classList.toggle('won-x', status === Status.X);
  element.classList.toggle('won-o', status === Status.O);
  element.classList.toggle('drawn', status === Status.DRAW);
  const stamp = element.querySelector(':scope > .stamp');
  stamp.replaceChildren(...(status === Status.X || status === Status.O ? [createMark(status)] : []));
}

function renderCell(cell, move, game, activeBoards) {
  if (cell.dataset.move !== String(move)) {
    cell.dataset.move = move;
    cell.setAttribute('aria-label', formatMove(move, DEPTH));
  }
  const value = game.cells[move];
  if (cell.dataset.value !== String(value)) {
    cell.dataset.value = value;
    cell.replaceChildren(...(value === Status.OPEN ? [] : [createMark(value)]));
    cell.classList.toggle('x', value === Player.X);
    cell.classList.toggle('o', value === Player.O);
  }
  // The newest mark carries is-last; its ink-in animation runs once when it appears.
  cell.classList.toggle('is-last', move === game.lastMove);
  cell.tabIndex = value === Status.OPEN && activeBoards.has(smallBoardOf(move)) ? 0 : -1;
}

function createSmallBoard() {
  const board = createElement('div', 'small grid3');
  const cells = [];
  for (let i = 0; i < 9; i++) cells.push(createElement('button', 'cell', { type: 'button' }));
  board.append(...cells, createElement('div', 'stamp'));
  return { board, cells };
}

/** The whole 27x27 board; once the game is won, its winner is stamped across it. */
export class OverviewView {
  constructor(root) {
    this.root = root;
    this.middles = [];
    this.smalls = [];
    this.cells = [];
    for (let m = 0; m < 9; m++) {
      const middle = createElement('div', 'middle grid3');
      for (let s = 0; s < 9; s++) {
        const { board, cells } = createSmallBoard();
        cells.forEach((cell, c) => { this.cells[joinIndex([m, s, c])] = cell; });
        this.smalls.push(board);
        middle.append(board);
      }
      middle.append(createElement('div', 'stamp'));
      this.middles.push(middle);
      root.append(middle);
    }
    root.append(createElement('div', 'stamp'));
  }

  render(game, allowed) {
    const active = new Set(allowed.boards);
    this.cells.forEach((cell, move) => renderCell(cell, move, game, active));
    this.smalls.forEach((board, i) => {
      renderBoardStatus(board, game.status[2][i]);
      board.classList.toggle('is-active', active.has(i));
    });
    this.middles.forEach((middle, i) => renderBoardStatus(middle, game.status[1][i]));
    renderBoardStatus(this.root, game.result);
    this.root.classList.toggle('turn-o', game.turn === Player.O);
    this.clearTargets();
  }

  /** Outlines the boards a hovered move would send `player` to. */
  showTargets(boards, player) {
    this.clearTargets();
    this.root.style.setProperty('--target', `var(--${SYMBOL[player]})`);
    for (const b of boards) this.smalls[b].classList.add('is-target');
  }

  clearTargets() {
    for (const board of this.smalls) board.classList.remove('is-target');
  }

  /** Marks the middle board shown in the enlarged view; null for none. */
  setSelectedMiddle(index) {
    this.middles.forEach((middle, i) => middle.classList.toggle('is-selected', i === index));
  }

  /** Moves keyboard focus one cell in a 27x27 grid direction. */
  focusNeighbour(move, dx, dy) {
    const { x, y } = toGrid(move);
    const clamp = (v) => Math.max(0, Math.min(26, v));
    this.cells[fromGrid(clamp(x + dx), clamp(y + dy))].focus();
  }
}

/** One middle board drawn large, for phones. */
export class FocusView {
  constructor(root) {
    this.root = root;
    this.middle = 4;
    this.smalls = [];
    this.cells = [];
    for (let s = 0; s < 9; s++) {
      const { board, cells } = createSmallBoard();
      this.smalls.push(board);
      this.cells.push(...cells);
      root.append(board);
    }
    root.append(createElement('div', 'stamp'));
  }

  /**
   * Switches to the middle board where play is, unless the current one is
   * still playable. Once the game is over, shows where the last move was.
   */
  follow(allowedBoards, lastMove) {
    const middles = [...new Set(allowedBoards.map(middleBoardOf))];
    if (middles.length === 1 || (middles.length && !middles.includes(this.middle))) this.middle = middles[0];
    else if (!middles.length && lastMove !== null) this.middle = middleBoardOf(smallBoardOf(lastMove));
  }

  render(game, allowed) {
    const active = new Set(allowed.boards);
    this.cells.forEach((cell, i) => renderCell(cell, this.middle * 81 + i, game, active));
    this.smalls.forEach((board, s) => {
      const index = this.middle * 9 + s;
      renderBoardStatus(board, game.status[2][index]);
      board.classList.toggle('is-active', active.has(index));
    });
    renderBoardStatus(this.root, game.status[1][this.middle]);
    this.root.classList.toggle('turn-o', game.turn === Player.O);
  }
}

/** Column and row of a move on the 27x27 grid. */
export function toGrid(move) {
  const m = Math.floor(move / 81);
  const s = Math.floor(move / 9) % 9;
  const c = move % 9;
  return {
    x: (m % 3) * 9 + (s % 3) * 3 + (c % 3),
    y: Math.floor(m / 3) * 9 + Math.floor(s / 3) * 3 + Math.floor(c / 3),
  };
}

export function fromGrid(x, y) {
  const level = (v, size) => Math.floor((v % (size * 3)) / size);
  const index = (size) => level(y, size) * 3 + level(x, size);
  return joinIndex([index(9), index(3), index(1)]);
}
