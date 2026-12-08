import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DEPTH, parseMove } from '../js/rules.js';
import { fromGrid, toGrid } from '../js/view.js';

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
