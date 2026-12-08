import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, Player, Status, parseMove } from '../js/rules.js';
import { describePreview, describeWhere, explainAllowed, notation } from '../js/panel.js';

/** O just played (1,5,3), pointing X to board (5,3) whose middle board 5 is closed. */
function middleFiveClosed() {
  const game = new Game(3);
  const last = parseMove(1, 5, 3);
  game.cells[last] = Status.O;
  game.moves = [last];
  game.turn = Player.X;
  game.status[1][4] = Status.O;
  return game;
}

test('describes the plain shift rule target', () => {
  const game = new Game(3).play(parseMove(5, 3, 7));
  assert.equal(describeWhere(game, game.allowedBoards()), 'in board (3,7)');
  assert.equal(explainAllowed(game, game.allowedBoards()), 'Last move (5,3,7) points to board (3,7).');
});

test('names the boards relaxed further after relaxing a2', () => {
  const game = middleFiveClosed();
  game.status[2][0 * 9 + 2] = Status.X;
  game.status[2][6 * 9 + 2] = Status.X;
  const allowed = game.allowedBoards();
  assert.equal(describeWhere(game, allowed), 'in board (·,3) or (1,·) and (7,·)');
  assert.equal(
    explainAllowed(game, allowed),
    'Last move (1,5,3) points to board (5,3). Board (5) is closed, so a₂ is relaxed: any open board (·,3).'
      + ' Where such a board is closed too, the next coordinate is relaxed as well: (1,·) and (7,·).',
  );
});

test('says anywhere when every (m,a3) is closed', () => {
  const game = middleFiveClosed();
  for (let m = 0; m < 9; m++) game.status[2][m * 9 + 2] = Status.X;
  const allowed = game.allowedBoards();
  assert.equal(describeWhere(game, allowed), 'anywhere open');
  assert.match(explainAllowed(game, allowed), /Every such board is closed too, so any open board is allowed\.$/);
});

test('ultimate tic-tac-toe: a closed target relaxes a2 to anywhere', () => {
  const game = new Game(2);
  game.cells[parseMove(1, 5)] = Status.O;
  game.moves = [parseMove(1, 5)];
  game.turn = Player.X;
  game.status[1][4] = Status.O;
  const allowed = game.allowedBoards();
  assert.equal(describeWhere(game, allowed), 'anywhere open');
  assert.equal(explainAllowed(game, allowed), 'Last move (1,5) points to board (5). Board (5) is closed, so a₂ is relaxed: any open board.');
});

test('texts for the smallest depths and for a win', () => {
  const single = new Game(0);
  assert.equal(describeWhere(single, single.allowedBoards()), 'the only cell');
  single.play(0);
  assert.equal(explainAllowed(single, single.allowedBoards()), 'X took the only cell.');

  const classic = Game.fromMoves(1, [0, 3, 1, 4, 2]);
  assert.equal(explainAllowed(classic, classic.allowedBoards()), 'X has three in a row.');
  assert.equal(describePreview(5, Game.fromMoves(1, [5])), '', 'no preview where every cell is open anyway');
});

test('the preview says where a move sends the opponent', () => {
  const game = new Game(4);
  const next = game.clone().play(parseMove(9, 1, 2, 8));
  assert.equal(describePreview(parseMove(9, 1, 2, 8), next), '(9,1,2,8) sends O to board (1,2,8)');
});

test('coordinate notation', () => {
  assert.equal(notation(1, 4), '(a₁,a₂,a₃,a₄)');
  assert.equal(notation(2, 3), '(a₂,a₃)');
});
