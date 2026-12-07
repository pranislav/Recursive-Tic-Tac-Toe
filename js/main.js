/** Controller: owns the game state and wires the views to user input. */
import { Game, Player, parseMove, smallBoardOf, middleBoardOf } from './rules.js';
import { chooseMove } from './ai.js';
import { OverviewView, FocusView } from './view.js';
import { Panel, describePreview } from './panel.js';
import * as storage from './storage.js';
import { installMarkCursor } from './cursor.js';

const Mode = Object.freeze({ TWO_PLAYERS: 'two-players', COMPUTER: 'computer' });
const COMPUTER_PLAYER = Player.O;
const COMPUTER_DELAY_MS = 420;
const EXAMPLE_OPENING = [
  [5, 5, 5], [5, 5, 1], [5, 1, 5], [1, 5, 9],
  [5, 9, 5], [9, 5, 5], [5, 5, 9], [5, 9, 1],
].map((coords) => parseMove(...coords));

/** On phones the overview is a map for choosing the middle board shown large. */
const phoneLayout = window.matchMedia('(max-width: 600px)');

const overview = new OverviewView(document.getElementById('overview'));
const focus = new FocusView(document.getElementById('focus'));
const panel = new Panel();
const modeButtons = {
  [Mode.TWO_PLAYERS]: document.getElementById('mode-two-players'),
  [Mode.COMPUTER]: document.getElementById('mode-computer'),
};

let game = new Game();
let mode = Mode.TWO_PLAYERS;
let isExample = false;
let computerTimer = null;

const isComputerTurn = () => mode === Mode.COMPUTER && game.turn === COMPUTER_PLAYER && !game.isOver;

function render({ followPlay = true } = {}) {
  const allowed = game.allowedBoards();
  if (followPlay) focus.follow(allowed.boards, game.lastMove);
  overview.render(game, allowed);
  overview.setSelectedMiddle(phoneLayout.matches ? focus.middle : null);
  focus.render(game, allowed);
  panel.render(game, allowed, { computerThinking: isComputerTurn(), isExample, focusMiddle: focus.middle });
  for (const [value, button] of Object.entries(modeButtons)) button.setAttribute('aria-pressed', String(value === mode));
}

/** Call after every change of game or mode. */
function update() {
  render();
  storage.save(game, mode);
  scheduleComputer();
}

function scheduleComputer() {
  clearTimeout(computerTimer);
  if (!isComputerTurn()) return;
  computerTimer = setTimeout(() => {
    game.play(chooseMove(game));
    update();
  }, COMPUTER_DELAY_MS);
}

function startGame(newGame, example = false) {
  clearTimeout(computerTimer);
  game = newGame;
  isExample = example;
  update();
}

function tryMove(move) {
  if (isComputerTurn() || !game.isLegal(move)) return;
  game.play(move);
  isExample = false;
  update();
}

function undo() {
  let moves = game.moves.slice(0, -1);
  // X moves first, so an odd count means it would be the computer's turn: undo its move too.
  if (mode === Mode.COMPUTER && moves.length % 2 === 1) moves = moves.slice(0, -1);
  startGame(Game.fromMoves(moves));
}

function setMode(newMode) {
  mode = newMode;
  update();
}

function showMiddle(index) {
  focus.middle = index;
  render({ followPlay: false });
}

function previewMove(move) {
  if (game.isOver) return;
  if (!game.isLegal(move)) {
    clearPreview();
    return;
  }
  const next = game.clone().play(move);
  if (next.isOver) overview.clearTargets();
  else overview.showTargets(next.allowedBoards().boards, next.turn);
  panel.showPreview(describePreview(move, next));
}

const moveOf = (event) => {
  const cell = event.target.closest('.cell');
  return cell ? Number(cell.dataset.move) : null;
};

const overviewRoot = document.getElementById('overview');
overviewRoot.addEventListener('click', (event) => {
  const move = moveOf(event);
  if (move === null) return;
  if (phoneLayout.matches) showMiddle(middleBoardOf(smallBoardOf(move)));
  else tryMove(move);
});
overviewRoot.addEventListener('pointerover', (event) => {
  const move = moveOf(event);
  if (move !== null && !phoneLayout.matches) previewMove(move);
});
function clearPreview() {
  overview.clearTargets();
  panel.showPreview('');
}
overviewRoot.addEventListener('pointerleave', clearPreview);
// Keyboard users get the same preview for the focused cell.
overviewRoot.addEventListener('focusin', (event) => {
  const move = moveOf(event);
  if (move !== null && !phoneLayout.matches) previewMove(move);
});
overviewRoot.addEventListener('focusout', clearPreview);
overviewRoot.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  const move = moveOf(event);
  if (!step || move === null) return;
  event.preventDefault();
  overview.focusNeighbour(move, ...step);
});

document.getElementById('focus').addEventListener('click', (event) => {
  const move = moveOf(event);
  if (move !== null) tryMove(move);
});

document.getElementById('new-game').addEventListener('click', () => startGame(new Game()));
document.getElementById('undo').addEventListener('click', undo);
for (const [value, button] of Object.entries(modeButtons)) button.addEventListener('click', () => setMode(value));
phoneLayout.addEventListener('change', () => render({ followPlay: false }));

installMarkCursor();

const saved = storage.loadSaved();
if (saved) {
  mode = Object.values(Mode).includes(saved.mode) ? saved.mode : Mode.TWO_PLAYERS;
  startGame(saved.game);
} else {
  startGame(Game.fromMoves(EXAMPLE_OPENING), true);
}
