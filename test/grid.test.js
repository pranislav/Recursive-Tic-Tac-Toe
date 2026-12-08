import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DEPTH, parseMove } from '../js/rules.js';
import { Direction, fromGrid, nearestCell, stepCell, toGrid } from '../js/grid.js';

test('grid coordinates match the board layout', () => {
  assert.deepEqual(toGrid(parseMove(1, 1, 1), 3), { x: 0, y: 0 });
  assert.deepEqual(toGrid(parseMove(9, 9, 9), 3), { x: 26, y: 26 });
  assert.deepEqual(toGrid(parseMove(2, 1, 1), 3), { x: 9, y: 0 });
  assert.deepEqual(toGrid(parseMove(1, 4, 7), 3), { x: 0, y: 5 });
  assert.deepEqual(toGrid(parseMove(6), 1), { x: 2, y: 1 });
  assert.deepEqual(toGrid(parseMove(9, 9, 9, 9), 4), { x: 80, y: 80 });
});

test('grid coordinates round-trip for every cell at every depth', () => {
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    for (let move = 0; move < 9 ** depth; move++) {
      const { x, y } = toGrid(move, depth);
      assert.equal(fromGrid(x, y, depth), move);
    }
  }
});

const cellAt = (x, y, depth) => fromGrid(x, y, depth);

test('arrows move to the next playable cell along the row or column, wrapping', () => {
  // Depth 1, playable: 0 1 2 / 3 . 5 / . . 8
  const playable = [0, 1, 2, 3, 5, 8];
  assert.equal(stepCell(0, Direction.RIGHT, playable, 1), 1);
  assert.equal(stepCell(3, Direction.RIGHT, playable, 1), 5); // skips the taken centre
  assert.equal(stepCell(2, Direction.RIGHT, playable, 1), 3); // on to the next row
  assert.equal(stepCell(8, Direction.RIGHT, playable, 1), 0); // from the end back to the start
  assert.equal(stepCell(0, Direction.LEFT, playable, 1), 8);
  assert.equal(stepCell(1, Direction.DOWN, playable, 1), 2); // column 1 has nothing below: next column
  assert.equal(stepCell(0, Direction.UP, playable, 1), 8);
  assert.equal(stepCell(4, Direction.RIGHT, [4], 1), 4);
  assert.equal(stepCell(4, Direction.RIGHT, [], 1), null);
});

test('arrows keep their direction across boards at depth 2', () => {
  const all = Array.from({ length: 81 }, (_, move) => move);
  assert.equal(stepCell(cellAt(2, 0, 2), Direction.RIGHT, all, 2), cellAt(3, 0, 2));
  assert.equal(stepCell(cellAt(4, 2, 2), Direction.DOWN, all, 2), cellAt(4, 3, 2));
});

/** All cells reachable from `start` with the four arrows. */
function reachable(start, playable, depth) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const move = queue.pop();
    for (const direction of Object.values(Direction)) {
      const next = stepCell(move, direction, playable, depth);
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

test('no playable cell is out of reach, even in areas sharing no row or column', () => {
  // Two opposite corners of a small board.
  assert.equal(stepCell(0, Direction.RIGHT, [0, 8], 1), 8);
  assert.equal(stepCell(0, Direction.DOWN, [0, 8], 1), 8);
  // Top-left and bottom-right boards of depth 2.
  const corners = Array.from({ length: 9 }, (_, c) => [c, 72 + c]).flat();
  assert.equal(reachable(0, corners, 2).size, 18);
  // Random sets.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let trial = 0; trial < 50; trial++) {
    const playable = Array.from({ length: 81 }, (_, m) => m).filter(() => random() < 0.15);
    if (!playable.length) continue;
    assert.equal(reachable(playable[0], playable, 2).size, playable.length);
  }
});

test('the nearest playable cell to an anchor', () => {
  assert.equal(nearestCell(4, [0, 4, 8], 1), 4);
  assert.equal(nearestCell(4, [0, 5, 8], 1), 5);
  assert.equal(nearestCell(4, [0, 2, 6, 8], 1), 0); // a tie goes to the lower move
  assert.equal(nearestCell(4, [], 1), null);
});
