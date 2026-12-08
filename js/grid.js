/**
 * Geometry of the board as a 3^depth by 3^depth grid of cells, and keyboard
 * navigation over the playable cells. Pure functions, no DOM.
 */
import { joinIndex, splitIndex } from './rules.js';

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

export const Direction = Object.freeze({ LEFT: 'left', RIGHT: 'right', UP: 'up', DOWN: 'down' });

/**
 * The playable cell an arrow key moves to from `move`.
 *
 * Left and right move along the row; past its last playable cell they go
 * on to the next row, like a text cursor, and from the last row they wrap to
 * the first. Up and down do the same with columns. Each direction therefore
 * visits every playable cell in one cycle, so none is ever out of reach.
 * (Moving only within the row and column, even with wrapping, would strand
 * playable areas that share no row or column, such as two opposite corners.)
 *
 * @param {Iterable<number>} playable the cells that may be chosen
 * @returns {number | null} null when nothing is playable
 */
export function stepCell(move, direction, playable, depth) {
  const side = 3 ** depth;
  const horizontal = direction === Direction.LEFT || direction === Direction.RIGHT;
  const forward = direction === Direction.RIGHT || direction === Direction.DOWN;
  const total = side * side;
  // Position of a cell in reading order along rows, or along columns.
  const rank = (cell) => {
    const { x, y } = toGrid(cell, depth);
    return horizontal ? y * side + x : x * side + y;
  };
  const from = rank(move);
  let best = null;
  let bestDistance = Infinity;
  for (const cell of playable) {
    if (cell === move) continue;
    const distance = (((forward ? rank(cell) - from : from - rank(cell)) % total) + total) % total;
    if (distance < bestDistance) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best ?? (new Set(playable).has(move) ? move : null);
}

/**
 * The playable cell nearest to the centre of cell `anchor` (ties go to the
 * lower move number), or null when nothing is playable.
 */
export function nearestCell(anchor, playable, depth) {
  const a = toGrid(anchor, depth);
  let best = null;
  let bestDistance = Infinity;
  for (const cell of playable) {
    const { x, y } = toGrid(cell, depth);
    const distance = (x - a.x) ** 2 + (y - a.y) ** 2;
    if (distance < bestDistance || (distance === bestDistance && cell < best)) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
}
