import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Game, Player, Reason, Status, WinLevel,
  evaluateBoard, formatMove, parseMove, splitMove,
} from '../js/rules.js';

const { OPEN: E, X, O, DRAW } = Status;

/**
 * A position where `lastMove` was just played by O and X is to move,
 * with extra marks placed directly. Lets tests reach states that would
 * take long legal sequences.
 */
function position({ lastMove, x = [], o = [] }) {
  const game = new Game();
  for (const m of x) game.cells[m] = X;
  for (const m of o) game.cells[m] = O;
  game.cells[lastMove] = O;
  game.moves = [lastMove];
  game.turn = Player.X;
  return game;
}

test('evaluateBoard finds rows, diagonals and draws', () => {
  assert.equal(evaluateBoard([X, X, X, E, E, E, E, E, E]), X);
  assert.equal(evaluateBoard([O, E, E, E, O, E, E, E, O]), O);
  assert.equal(evaluateBoard([X, O, X, X, O, O, O, X, X]), DRAW);
  assert.equal(evaluateBoard([X, O, E, E, E, E, E, E, E]), E);
  assert.equal(evaluateBoard([DRAW, DRAW, DRAW, X, X, O, O, O, X]), DRAW, 'drawn squares win for nobody');
});

test('move notation round-trips', () => {
  const move = parseMove(5, 3, 7);
  assert.deepEqual(splitMove(move), { middle: 4, small: 2, cell: 6 });
  assert.equal(formatMove(move), '(5,3,7)');
});

test('the first move may go anywhere', () => {
  const allowed = new Game().allowedBoards();
  assert.equal(allowed.reason, Reason.FIRST_MOVE);
  assert.equal(allowed.boards.length, 81);
});

test('shift rule: (a1,a2,a3) sends the opponent to board (a2,a3)', () => {
  const game = new Game().play(parseMove(5, 3, 7));
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.TARGET);
  assert.deepEqual(allowed.target, { middle: 2, small: 6 });
  assert.deepEqual(allowed.boards, [2 * 9 + 6]);
  assert.ok(game.isLegal(parseMove(3, 7, 1)));
  assert.ok(!game.isLegal(parseMove(3, 6, 1)));
  assert.throws(() => game.play(parseMove(1, 1, 1)), RangeError);
});

test('occupied cells and invalid values are illegal', () => {
  const game = new Game().play(parseMove(1, 1, 1)); // O must now play in (1,1)
  assert.ok(game.isLegal(parseMove(1, 1, 2)));
  assert.ok(!game.isLegal(parseMove(1, 1, 1)), 'occupied');
  for (const bad of [-1, 729, 10.5, NaN, '10']) assert.ok(!game.isLegal(bad), `rejects ${bad}`);
});

test('closed small board relaxes a3: anywhere in middle board a2', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.small[4 * 9 + 2] = X;
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.SMALL_CLOSED);
  assert.deepEqual(allowed.target, { middle: 4, small: null });
  assert.deepEqual(allowed.boards, [36, 37, 39, 40, 41, 42, 43, 44]);
});

test('closed middle board relaxes a2: board (m,a3) in every open middle board m', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.middle[4] = O;
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.MIDDLE_CLOSED);
  assert.deepEqual(allowed.target, { middle: null, small: 2 });
  assert.deepEqual(allowed.boards, [2, 11, 20, 29, 47, 56, 65, 74]);
});

test('after relaxing a2, a closed (m,a3) relaxes a3 inside m', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.middle[4] = O; // a2 relaxed
  game.small[0 * 9 + 2] = X; // (1,3) closed: all of middle board 1 opens
  game.small[0 * 9 + 5] = O; // ...except its closed boards
  game.middle[6] = X; // closed middle boards stay closed
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.MIDDLE_CLOSED);
  assert.deepEqual(allowed.boards, [0, 1, 3, 4, 6, 7, 8, 11, 20, 29, 47, 65, 74]);
});

test('when every (m,a3) is closed, every open board is allowed', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.middle[4] = O;
  for (let m = 0; m < 9; m++) game.small[m * 9 + 2] = X;
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.MIDDLE_CLOSED);
  assert.equal(allowed.boards.length, 81 - 9 - 8);
});

test('wins propagate from small boards to middle boards to the game', () => {
  // X has two cells of small board (1,3); O just sent X there.
  const game = position({ lastMove: parseMove(9, 1, 3), x: [parseMove(1, 3, 1), parseMove(1, 3, 2)] });
  const winning = parseMove(1, 3, 3);
  assert.equal(game.winLevel(winning, X), WinLevel.SMALL);

  game.small[0] = X;
  game.small[1] = X;
  assert.equal(game.winLevel(winning, X), WinLevel.MIDDLE);

  game.middle[1] = X;
  game.middle[5] = X;
  assert.equal(game.winLevel(winning, X), WinLevel.MIDDLE, 'middle boards 2 and 6 do not line up with 1');
  game.middle[1] = E;
  game.middle[5] = E;
  game.middle[3] = X;
  game.middle[6] = X;
  assert.equal(game.winLevel(winning, X), WinLevel.GAME);
  assert.equal(game.winLevel(winning, O), WinLevel.NONE);

  game.play(winning);
  assert.equal(game.small[2], X);
  assert.equal(game.middle[0], X);
  assert.equal(game.result, X);
  assert.ok(game.isOver);
  assert.equal(game.allowedBoards().reason, Reason.GAME_OVER);
  assert.deepEqual(game.legalMoves(), []);
});

test('random games always end, and every move obeys the rules', () => {
  let seed = 42;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let g = 0; g < 100; g++) {
    const game = new Game();
    while (!game.isOver) {
      const allowed = game.allowedBoards();
      const moves = game.legalMoves();
      assert.ok(moves.length > 0, 'a game that is not over has a legal move');
      const move = moves[Math.floor(random() * moves.length)];
      if (allowed.reason === Reason.TARGET) {
        const last = splitMove(game.lastMove);
        const { middle, small } = splitMove(move);
        assert.deepEqual([middle, small], [last.small, last.cell]);
      }
      game.play(move);
    }
    assert.deepEqual(Game.fromMoves(game.moves).cells, game.cells, 'replaying gives the same position');
  }
});

test('clone is independent of the original', () => {
  const game = new Game().play(parseMove(5, 5, 5));
  const copy = game.clone().play(parseMove(5, 5, 1));
  assert.equal(game.moves.length, 1);
  assert.equal(game.cells[parseMove(5, 5, 1)], Status.OPEN);
  assert.equal(copy.moves.length, 2);
});
