/**
 * DOM rendering of the boards, for any depth. Views hold references to
 * their elements instead of looking them up by generated ids, and never
 * change game state.
 *
 * Every board element gets the class `board` and `h<k>`, its height above
 * the cells (h1 boards hold cells). Boards whose children are cells also
 * get `leaf`. The root of the overview is the whole board.
 */
import { Player, Status, formatMove, joinIndex, splitIndex } from './rules.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SYMBOL = { [Player.X]: 'x', [Player.O]: 'o' };

/**
 * Strokes of each mark, in the order a hand draws them. pathLength="1" lets
 * the CSS ink-in animation treat every stroke the same whatever its length.
 * The O starts at the top and runs counter-clockwise.
 */
const STROKES = {
  [Player.X]: ['M2.2 2.2L7.8 7.8', 'M7.8 2.2L2.2 7.8'],
  [Player.O]: ['M5 1.9A3.1 3.1 0 1 0 5 8.1A3.1 3.1 0 1 0 5 1.9'],
};

function createElement(tag, className, attributes = {}) {
  const element = document.createElement(tag);
  element.className = className;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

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
  stamp?.replaceChildren(...(status === Status.X || status === Status.O ? [createMark(status)] : []));
}

function renderCell(cell, move, game, legal) {
  if (cell.dataset.move !== String(move)) {
    cell.dataset.move = move;
    cell.setAttribute('aria-label', formatMove(move, game.depth));
  }
  const value = game.cells[move];
  if (cell.dataset.value !== String(value)) {
    cell.dataset.value = value;
    cell.replaceChildren(...(value === Status.OPEN ? [] : [createMark(value)]));
  }
  // The newest mark carries is-last; its ink-in animation runs once when it appears.
  cell.classList.toggle('is-last', move === game.lastMove);
  const playable = legal.has(move);
  cell.classList.toggle('is-playable', playable);
  cell.tabIndex = playable ? 0 : -1;
}

/**
 * Builds the board `height` levels above the cells into `element`, recording
 * boards by level in `boards` and cells in `cells`.
 */
function buildBoard(element, height, level, index, boards, cells) {
  boards[level][index] = element;
  if (height === 1) element.classList.add('leaf');
  for (let c = 0; c < 9; c++) {
    if (height === 1) {
      const cell = createElement('button', 'cell', { type: 'button' });
      cells.push(cell);
      element.append(cell);
    } else {
      const board = createElement('div', `board grid3 h${height - 1}`);
      buildBoard(board, height - 1, level + 1, index * 9 + c, boards, cells);
      element.append(board);
    }
  }
  element.append(createElement('div', 'stamp'));
}

/** The whole board. Once the game is won, its winner is stamped across it. */
export class OverviewView {
  constructor(root) {
    this.root = root;
  }

  build(depth) {
    this.depth = depth;
    this.boards = Array.from({ length: Math.max(depth, 1) }, () => []);
    this.cells = [];
    this.root.replaceChildren();
    this.root.className = `overview grid3 depth-${depth}`;
    if (depth === 0) {
      // A single cell: the cell is the whole board, so there is nothing to stamp.
      const cell = createElement('button', 'cell', { type: 'button' });
      this.cells.push(cell);
      this.boards[0][0] = this.root;
      this.root.classList.add('leaf');
      this.root.append(cell);
    } else {
      buildBoard(this.root, depth, 0, 0, this.boards, this.cells);
    }
  }

  render(game, allowed, legal) {
    this.cells.forEach((cell, move) => renderCell(cell, move, game, legal));
    if (this.depth > 0) {
      for (let level = 0; level < this.depth; level++) {
        this.boards[level].forEach((board, i) => renderBoardStatus(board, game.status[level][i]));
      }
    }
    const active = new Set(allowed.boards);
    this.leaves().forEach((leaf, i) => leaf.classList.toggle('is-active', this.depth === 0 ? !game.isOver : active.has(i)));
    this.root.classList.toggle('turn-o', game.turn === Player.O);
    this.clearTargets();
  }

  leaves() {
    return this.boards[Math.max(this.depth - 1, 0)];
  }

  /** Fills the leaf boards a hovered move would send `player` to. */
  showTargets(leaves, player) {
    this.clearTargets();
    if (this.depth < 2) return; // the opponent may play anywhere anyway
    this.root.style.setProperty('--target', `var(--${SYMBOL[player]})`);
    for (const leaf of leaves) this.leaves()[leaf].classList.add('is-target');
  }

  clearTargets() {
    for (const leaf of this.leaves()) leaf.classList.remove('is-target');
  }

  /** Marks the board shown in the enlarged view (level depth - 2); null for none. */
  setSelected(index) {
    if (this.depth < 2) return;
    this.boards[this.depth - 2].forEach((board, i) => board.classList.toggle('is-selected', i === index));
  }

  /** Moves keyboard focus one cell in a grid direction. */
  focusNeighbour(move, dx, dy) {
    const side = 3 ** this.depth;
    const { x, y } = toGrid(move, this.depth);
    const clamp = (v) => Math.max(0, Math.min(side - 1, v));
    this.cells[fromGrid(clamp(x + dx), clamp(y + dy), this.depth)].focus();
  }
}

/** A board of 81 cells (level depth - 2) drawn large, used when cells are too small to tap. */
export class FocusView {
  constructor(root) {
    this.root = root;
    this.index = 0;
    this.depth = 0;
    this.leaves = [];
    this.cells = [];
  }

  build(depth) {
    this.depth = depth;
    this.index = depth >= 2 ? Math.floor(9 ** (depth - 2) / 2) : 0; // start in the middle
    this.root.replaceChildren();
    this.root.className = 'focus board grid3 h2';
    this.leaves = [];
    this.cells = [];
    if (depth < 2) return;
    const boards = [[], []];
    buildBoard(this.root, 2, 0, 0, boards, this.cells);
    this.leaves = boards[1];
  }

  /**
   * Switches to the board where play is, unless the current one is still
   * playable. Once the game is over, shows where the last move was.
   */
  follow(allowedLeaves, lastMove) {
    if (this.depth < 2) return;
    const parents = [...new Set(allowedLeaves.map((leaf) => Math.floor(leaf / 9)))];
    if (parents.length === 1 || (parents.length && !parents.includes(this.index))) this.index = parents[0];
    else if (!parents.length && lastMove !== null) this.index = Math.floor(lastMove / 81);
  }

  render(game, allowed, legal) {
    if (this.depth < 2) return;
    const active = new Set(allowed.boards);
    this.cells.forEach((cell, i) => renderCell(cell, this.index * 81 + i, game, legal));
    this.leaves.forEach((leaf, s) => {
      const global = this.index * 9 + s;
      renderBoardStatus(leaf, game.status[this.depth - 1][global]);
      leaf.classList.toggle('is-active', active.has(global));
    });
    renderBoardStatus(this.root, game.status[this.depth - 2][this.index]);
    this.root.classList.toggle('turn-o', game.turn === Player.O);
    this.clearTargets();
  }

  showTargets(leaves, player) {
    this.clearTargets();
    if (this.depth < 2) return;
    this.root.style.setProperty('--target', `var(--${SYMBOL[player]})`);
    const shown = new Set(leaves);
    this.leaves.forEach((leaf, s) => leaf.classList.toggle('is-target', shown.has(this.index * 9 + s)));
  }

  clearTargets() {
    for (const leaf of this.leaves) leaf.classList.remove('is-target');
  }
}

/** Column and row of a move on the 3^depth by 3^depth grid of cells. */
export function toGrid(move, depth) {
  let x = 0;
  let y = 0;
  for (const digit of splitIndex(move, depth)) {
    x = x * 3 + (digit % 3);
    y = y * 3 + Math.floor(digit / 3);
  }
  return { x, y };
}

export function fromGrid(x, y, depth) {
  const digits = [];
  for (let i = depth - 1; i >= 0; i--) {
    const scale = 3 ** i;
    digits.push((Math.floor(y / scale) % 3) * 3 + (Math.floor(x / scale) % 3));
  }
  return joinIndex(digits);
}
