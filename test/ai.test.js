import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, Player, Status, parseMove } from '../js/rules.js';
import { chooseMove } from '../js/ai.js';

const noNoise = () => 0;

/** X to move in small board (1,1), after O's move (9,1,1). */
function xToMoveInFirstBoard({ x = [], o = [] }) {
  const game = new Game();
  for (const m of x) game.cells[m] = Status.X;
  for (const m of o) game.cells[m] = Status.O;
  const last = parseMove(9, 1, 1);
  game.cells[last] = Status.O;
  game.moves = [last];
  game.turn = Player.X;
  return game;
}

test('takes a small board it can win', () => {
  const game = xToMoveInFirstBoard({ x: [parseMove(1, 1, 1), parseMove(1, 1, 2)] });
  assert.equal(chooseMove(game, noNoise), parseMove(1, 1, 3));
});

test('blocks the opponent from winning a small board', () => {
  const game = xToMoveInFirstBoard({ o: [parseMove(1, 1, 4), parseMove(1, 1, 7)] });
  assert.equal(chooseMove(game, noNoise), parseMove(1, 1, 1));
});

test('does not send the opponent to a board they can win', () => {
  // O has two in a row in small board (1,5); playing the centre (1,1,5) would send O there.
  const game = xToMoveInFirstBoard({ o: [parseMove(1, 5, 1), parseMove(1, 5, 2)] });
  assert.notEqual(chooseMove(game, noNoise), parseMove(1, 1, 5));
});

test('always plays a legal move until the game ends', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let g = 0; g < 5; g++) {
    const game = new Game();
    while (!game.isOver) {
      const move = chooseMove(game, random);
      assert.ok(game.isLegal(move));
      game.play(move);
    }
  }
});

test('returns null when there is no move', () => {
  const game = new Game();
  game.result = Status.DRAW;
  assert.equal(chooseMove(game), null);
});
