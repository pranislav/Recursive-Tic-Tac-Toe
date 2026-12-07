import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, Player, Status, parseMove } from '../js/rules.js';
import { describeWhere, explainAllowed, fullyOpenMiddles } from '../js/panel.js';

/** O just played (1,5,3), pointing X to the closed middle board 5. */
function middleFiveClosed() {
  const game = new Game();
  const last = parseMove(1, 5, 3);
  game.cells[last] = Status.O;
  game.moves = [last];
  game.turn = Player.X;
  game.middle[4] = Status.O;
  return game;
}

test('describes the plain shift rule target', () => {
  const game = new Game().play(parseMove(5, 3, 7));
  assert.equal(describeWhere(game.allowedBoards()), 'in board (3,7)');
});

test('names middle boards opened as a whole after relaxing a2', () => {
  const game = middleFiveClosed();
  game.small[0 * 9 + 2] = Status.X;
  game.small[6 * 9 + 2] = Status.X;
  const allowed = game.allowedBoards();
  assert.deepEqual(fullyOpenMiddles(allowed), [0, 6]);
  assert.equal(describeWhere(allowed), 'in board (·,3) or middle boards 1 and 7');
  assert.match(explainAllowed(game, allowed), /a₃ is relaxed too: anywhere in middle boards 1 and 7\./);
});

test('says anywhere when every (m,a3) is closed', () => {
  const game = middleFiveClosed();
  for (let m = 0; m < 9; m++) game.small[m * 9 + 2] = Status.X;
  const allowed = game.allowedBoards();
  assert.equal(describeWhere(allowed), 'anywhere open');
  assert.match(explainAllowed(game, allowed), /any open board\.$/);
});
