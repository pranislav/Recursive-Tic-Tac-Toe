import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Game, MAX_DEPTH, Player, Reason, Status,
  evaluateBoard, formatCoordinates, formatMove, parseMove, splitIndex,
} from '../js/rules.js';

const { OPEN: E, X, O, DRAW } = Status;

/**
 * A position where O just played `lastMove` and X is to move, with extra
 * marks placed directly. Lets tests reach states that would take long legal
 * sequences.
 */
function position({ depth = 3, lastMove, x = [], o = [] }) {
  const game = new Game(depth);
  for (const m of x) game.cells[m] = X;
  for (const m of o) game.cells[m] = O;
  game.cells[lastMove] = O;
  game.moves = [lastMove];
  game.turn = Player.X;
  return game;
}

/** A seeded random number generator, so random playouts are repeatable. */
function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test('evaluateBoard finds rows, diagonals and draws', () => {
  assert.equal(evaluateBoard([X, X, X, E, E, E, E, E, E]), X);
  assert.equal(evaluateBoard([O, E, E, E, O, E, E, E, O]), O);
  assert.equal(evaluateBoard([X, O, X, X, O, O, O, X, X]), DRAW);
  assert.equal(evaluateBoard([X, O, E, E, E, E, E, E, E]), E);
  assert.equal(evaluateBoard([DRAW, DRAW, DRAW, X, X, O, O, O, X]), DRAW, 'drawn squares win for nobody');
});

test('move notation round-trips at every depth', () => {
  assert.equal(parseMove(5, 3, 7), 4 * 81 + 2 * 9 + 6);
  assert.deepEqual(splitIndex(parseMove(5, 3, 7), 3), [4, 2, 6]);
  assert.equal(formatMove(parseMove(5, 3, 7), 3), '(5,3,7)');
  assert.equal(formatMove(parseMove(9, 1, 2, 8), 4), '(9,1,2,8)');
  assert.equal(formatMove(0, 0), '()');
  assert.equal(formatCoordinates([null, 3]), '(·,4)');
});

test('boards of every depth have 9^depth cells; other depths are refused', () => {
  for (let depth = 0; depth <= MAX_DEPTH; depth++) assert.equal(new Game(depth).cells.length, 9 ** depth);
  assert.throws(() => new Game(MAX_DEPTH + 1), RangeError);
  assert.throws(() => new Game(-1), RangeError);
});

test('depth 0 is a single cell that X takes to win', () => {
  const game = new Game(0);
  assert.deepEqual(game.legalMoves(), [0]);
  game.play(0);
  assert.equal(game.result, X);
  assert.deepEqual(game.legalMoves(), []);
});

test('depth 1 is classic tic-tac-toe', () => {
  const game = Game.fromMoves(1, [4, 0, 2, 6]);
  assert.equal(game.allowedBoards().reason, Reason.TARGET);
  assert.deepEqual(game.legalMoves(), [1, 3, 5, 7, 8]);
  game.play(3).play(8).play(5);
  assert.equal(game.result, X, 'X completes the middle row');
});

test('depth 2: a closed target board means play anywhere', () => {
  const game = position({ depth: 2, lastMove: parseMove(1, 5) });
  assert.deepEqual(game.allowedBoards().boards, [4]);
  const closed = position({ depth: 2, lastMove: parseMove(1, 5) });
  closed.status[1][4] = O;
  const allowed = closed.allowedBoards();
  assert.equal(allowed.reason, Reason.RELAXED);
  assert.equal(allowed.relaxedAt, 0);
  assert.deepEqual(allowed.boards, [0, 1, 2, 3, 5, 6, 7, 8]);
});

test('the first move may go anywhere', () => {
  const allowed = new Game(3).allowedBoards();
  assert.equal(allowed.reason, Reason.FIRST_MOVE);
  assert.equal(allowed.boards.length, 81);
});

test('shift rule: (a1,a2,a3) sends the opponent to board (a2,a3)', () => {
  const game = new Game(3).play(parseMove(5, 3, 7));
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.TARGET);
  assert.deepEqual(allowed.target, [2, 6]);
  assert.deepEqual(allowed.boards, [2 * 9 + 6]);
  assert.ok(game.isLegal(parseMove(3, 7, 1)));
  assert.ok(!game.isLegal(parseMove(3, 6, 1)));
  assert.throws(() => game.play(parseMove(1, 1, 1)), RangeError);
});

test('shift rule at depth 4', () => {
  const game = new Game(4).play(parseMove(9, 1, 2, 8));
  assert.deepEqual(game.allowedBoards().boards, [parseMove(1, 2, 8)]);
});

test('occupied cells and invalid values are illegal', () => {
  const game = new Game(3).play(parseMove(1, 1, 1)); // O must now play in (1,1)
  assert.ok(game.isLegal(parseMove(1, 1, 2)));
  assert.ok(!game.isLegal(parseMove(1, 1, 1)), 'occupied');
  for (const bad of [-1, 729, 10.5, NaN, '10']) assert.ok(!game.isLegal(bad), `rejects ${bad}`);
});

test('closed small board relaxes a3: anywhere in middle board a2', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.status[2][4 * 9 + 2] = X;
  const allowed = game.allowedBoards();
  assert.equal(allowed.reason, Reason.RELAXED);
  assert.equal(allowed.relaxedAt, 1);
  assert.deepEqual(allowed.target, [4, null]);
  assert.deepEqual(allowed.boards, [36, 37, 39, 40, 41, 42, 43, 44]);
  assert.deepEqual(allowed.exceptions, []);
});

test('closed middle board relaxes a2: board (m,a3) in every open middle board m', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.status[1][4] = O;
  const allowed = game.allowedBoards();
  assert.equal(allowed.relaxedAt, 0);
  assert.deepEqual(allowed.target, [null, 2]);
  assert.deepEqual(allowed.boards, [2, 11, 20, 29, 47, 56, 65, 74]);
});

test('after relaxing a2, a closed (m,a3) relaxes a3 inside m', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.status[1][4] = O; // a2 relaxed
  game.status[2][0 * 9 + 2] = X; // (1,3) closed: all of middle board 1 opens
  game.status[2][0 * 9 + 5] = O; // ...except its closed boards
  game.status[1][6] = X; // closed middle boards stay closed
  const allowed = game.allowedBoards();
  assert.deepEqual(allowed.boards, [0, 1, 3, 4, 6, 7, 8, 11, 20, 29, 47, 65, 74]);
  assert.deepEqual(allowed.exceptions, [[0, null]]);
});

test('when every (m,a3) is closed, every open board is allowed', () => {
  const game = position({ lastMove: parseMove(1, 5, 3) });
  game.status[1][4] = O;
  for (let m = 0; m < 9; m++) game.status[2][m * 9 + 2] = X;
  const allowed = game.allowedBoards();
  assert.equal(allowed.boards.length, 81 - 9 - 8);
  assert.equal(allowed.boards.length, game.openLeafBoards().length);
});

test('relaxation at depth 4 keeps the deeper coordinates', () => {
  // (1,5,3,7) targets leaf board (5,3,7); close board (5) at level 1.
  const game = position({ depth: 4, lastMove: parseMove(1, 5, 3, 7) });
  game.status[1][4] = O;
  const allowed = game.allowedBoards();
  assert.deepEqual(allowed.target, [null, 2, 6]);
  assert.deepEqual(allowed.boards, [0, 1, 2, 3, 5, 6, 7, 8].map((m) => parseMove(m + 1, 3, 7)));
});

test('wins propagate up through every level to the game', () => {
  // X has two cells of small board (1,3); O just sent X there.
  const game = position({ lastMove: parseMove(9, 1, 3), x: [parseMove(1, 3, 1), parseMove(1, 3, 2)] });
  const winning = parseMove(1, 3, 3);
  assert.equal(game.winLevel(winning, X), 1);

  game.status[2][0] = X;
  game.status[2][1] = X;
  assert.equal(game.winLevel(winning, X), 2);

  game.status[1][1] = X;
  game.status[1][5] = X;
  assert.equal(game.winLevel(winning, X), 2, 'middle boards 2 and 6 do not line up with 1');
  game.status[1][1] = E;
  game.status[1][5] = E;
  game.status[1][3] = X;
  game.status[1][6] = X;
  assert.equal(game.winLevel(winning, X), 3);
  assert.equal(game.winLevel(winning, O), 0);

  game.play(winning);
  assert.equal(game.status[2][2], X);
  assert.equal(game.status[1][0], X);
  assert.equal(game.result, X);
  assert.ok(game.isOver);
  assert.equal(game.allowedBoards().reason, Reason.GAME_OVER);
  assert.deepEqual(game.legalMoves(), []);
});

test('random games at every depth end, and every move obeys the shift rule', () => {
  const random = seeded(42);
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    const games = depth === MAX_DEPTH ? 3 : 30;
    for (let g = 0; g < games; g++) {
      const game = new Game(depth);
      while (!game.isOver) {
        const allowed = game.allowedBoards();
        const moves = game.legalMoves();
        assert.ok(moves.length > 0, 'a game that is not over has a legal move');
        const move = moves[Math.floor(random() * moves.length)];
        if (allowed.reason === Reason.TARGET && depth > 1) {
          const last = splitIndex(game.lastMove, depth);
          assert.deepEqual(splitIndex(move, depth).slice(0, -1), last.slice(1));
        }
        game.play(move);
      }
      const replay = Game.fromMoves(depth, game.moves);
      assert.deepEqual(replay.status, game.status, 'replaying gives the same position');
      assert.equal(replay.trail.length, game.moves.length + 1, 'the trail covers every move');
    }
  }
});

test('clone is independent of the original', () => {
  const game = new Game(3).play(parseMove(5, 5, 5));
  const copy = game.clone().play(parseMove(5, 5, 1));
  assert.equal(game.moves.length, 1);
  assert.equal(game.cells[parseMove(5, 5, 1)], E);
  assert.equal(copy.moves.length, 2);
  assert.equal(copy.trail, null);
});
