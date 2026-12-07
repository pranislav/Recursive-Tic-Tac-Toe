import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMove } from '../js/rules.js';
import { fromGrid, toGrid } from '../js/view.js';

test('grid coordinates match the board layout', () => {
  assert.deepEqual(toGrid(parseMove(1, 1, 1)), { x: 0, y: 0 });
  assert.deepEqual(toGrid(parseMove(9, 9, 9)), { x: 26, y: 26 });
  assert.deepEqual(toGrid(parseMove(2, 1, 1)), { x: 9, y: 0 });
  assert.deepEqual(toGrid(parseMove(1, 4, 7)), { x: 0, y: 5 });
});

test('grid coordinates round-trip for every cell', () => {
  for (let move = 0; move < 729; move++) {
    const { x, y } = toGrid(move);
    assert.equal(fromGrid(x, y), move);
  }
});
