/** Controller: owns the game state and wires the views to user input. */
import { Game, MAX_DEPTH, Player, joinIndex } from './rules.js';
import { chooseMove } from './ai.js';
import { OverviewView, FocusView } from './view.js';
import { Direction, nearestCell, stepCell } from './grid.js';
import { Panel, describePreview } from './panel.js';
import * as storage from './storage.js';
import { installMarkCursor } from './cursor.js';
import { Zoom } from './zoom.js';

const Mode = Object.freeze({ TWO_PLAYERS: 'two-players', COMPUTER: 'computer' });
/** At depth 4: map plus enlarged board, or the full board alone with zoom (and full screen). */
const View = Object.freeze({ SPLIT: 'split', FULL: 'full' });
const ZOOM_DEPTH = 4;
const COMPUTER_PLAYER = Player.O;
const COMPUTER_DELAY_MS = 420;
const DEFAULT_DEPTH = 3;

/**
 * Below this cell size the overview becomes a map: tapping it picks the
 * 81-cell board shown large in the enlarged view, where moves are made.
 */
const MIN_CELL_PX = 16;

const ARROWS = { ArrowLeft: Direction.LEFT, ArrowRight: Direction.RIGHT, ArrowUp: Direction.UP, ArrowDown: Direction.DOWN };

const page = document.querySelector('.page');
const boardArea = document.getElementById('board-area');
const overviewRoot = document.getElementById('overview');
const focusRoot = document.getElementById('focus');
const overview = new OverviewView(overviewRoot);
const focus = new FocusView(focusRoot);
const panel = new Panel();
const zoom = new Zoom(document.getElementById('viewport'), overviewRoot);
const modeButtons = {
  [Mode.TWO_PLAYERS]: document.getElementById('mode-two-players'),
  [Mode.COMPUTER]: document.getElementById('mode-computer'),
};
const depthButtons = [...document.querySelectorAll('[data-depth]')];
const viewButtons = [...document.querySelectorAll('[data-view]')];
const viewPicker = document.getElementById('view-picker');

/** @type {Game} */
let game = null;
let mode = Mode.TWO_PLAYERS;
let view = View.SPLIT;
let mapMode = false;
let computerTimer = null;
/** The keyboard cursor: the cell that is the board's tab stop and gets focus after a move. */
let cursor = null;
/** Whether the keyboard was used more recently than a pointer. */
let usingKeyboard = false;

const isComputerTurn = () => mode === Mode.COMPUTER && game.turn === COMPUTER_PLAYER && !game.isOver;

/**
 * Whether cells of the full board would be too small to play on, judged
 * from the window size (the layouts in style.css give the board about this
 * much room).
 */
function wantsMapMode(depth) {
  if (depth < 3 || usesZoom(depth)) return false;
  const width = window.innerWidth;
  const gutters = 2 * Math.max(0.03 * width, 16);
  const room = width > 860 ? Math.min(width - 340 - 32 - gutters, window.innerHeight - 110) : width - gutters;
  return room / 3 ** depth < MIN_CELL_PX;
}

const usesZoom = (depth) => depth === ZOOM_DEPTH && view === View.FULL;

/** Picks map mode and zoom for the depth, view and window; returns whether anything changed. */
function updateLayout() {
  const wantsMap = wantsMapMode(game.depth);
  const wantsZoom = usesZoom(game.depth);
  if (wantsMap === mapMode && wantsZoom === zoom.enabled) return false;
  mapMode = wantsMap;
  page.classList.toggle('map-mode', mapMode);
  zoom.setEnabled(wantsZoom, 3 ** game.depth);
  return true;
}

function enterFullscreen() {
  if (document.fullscreenElement || !boardArea.requestFullscreen) return;
  boardArea.requestFullscreen().catch(() => {
    // Refused (for example inside a sandboxed frame): the full board still works in the page.
  });
}

function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

function render({ followPlay = true } = {}) {
  const allowed = game.allowedBoards();
  const legal = new Set(game.legalMoves());
  if (followPlay) focus.follow(allowed.boards, game.lastMove);
  overview.render(game, allowed, legal);
  overview.setSelected(mapMode ? focus.index : null);
  focus.render(game, allowed, legal);
  panel.render(game, allowed, { computerThinking: isComputerTurn(), focusIndex: focus.index });
  for (const [value, button] of Object.entries(modeButtons)) button.setAttribute('aria-pressed', String(value === mode));
  for (const button of depthButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.depth) === game.depth));
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  viewPicker.hidden = game.depth !== ZOOM_DEPTH;
  updateCursor(legal);
}

/**
 * Where the keyboard cursor lands after a move: the centre of the board the
 * shift rule points to, or of the whole board before the first move.
 */
function anchorCell() {
  const { depth, lastMove } = game;
  if (depth === 0) return 0;
  if (lastMove === null) return joinIndex(Array(depth).fill(4));
  return (lastMove % 9 ** (depth - 1)) * 9 + 4;
}

/**
 * Keeps the cursor on a playable cell (on the board shown large, in map
 * mode, if that has any): when it is not, it moves to the playable cell
 * nearest the anchor. Once the game is over it rests on the last move.
 */
function updateCursor(legal) {
  const all = [...legal];
  const shown = mapMode ? all.filter((move) => focus.cellOf(move)) : [];
  const candidates = shown.length ? shown : all;
  if (!candidates.includes(cursor)) cursor = nearestCell(anchorCell(), candidates, game.depth) ?? game.lastMove;
  placeTabStop();
}

/** The board played on holds the cursor as its tab stop; in map mode the map has none. */
function placeTabStop() {
  overview.setTabStop(mapMode ? null : cursor);
  focus.setTabStop(mapMode ? cursor : null);
}

const cellHasFocus = () => document.activeElement?.classList.contains('cell') ?? false;

/** Focuses the cursor's cell; when zoomed, the zoom pans to it instead of the browser scrolling. */
function focusCursor() {
  const cell = (mapMode ? focus : overview).cellOf(cursor);
  cell?.focus({ preventScroll: zoom.enabled });
}

/** Arrow keys move the cursor over the playable cells (see stepCell), switching the board shown large if needed. */
function moveCursor(event) {
  const direction = ARROWS[event.key];
  const move = moveOf(event);
  if (!direction || move === null) return;
  event.preventDefault();
  const next = stepCell(move, direction, game.legalMoves(), game.depth);
  if (next === null) return;
  cursor = next;
  if (mapMode && !focus.cellOf(next)) showInFocus(Math.floor(next / 81));
  placeTabStop();
  focusCursor();
}

function saveSettings() {
  storage.saveSettings({ depth: game.depth, mode, view });
}

/** Call after every change of game or mode. */
function update() {
  render();
  // A keyboard player keeps playing from the keyboard: focus moves to where play goes on.
  if (usingKeyboard && cellHasFocus()) focusCursor();
  storage.saveGame(game);
  saveSettings();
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

/** Switches to `newGame`, rebuilding the boards if its depth differs. */
function startGame(newGame) {
  clearTimeout(computerTimer);
  const depthChanged = newGame.depth !== overview.depth;
  game = newGame;
  cursor = null; // a new position: the cursor starts again at the anchor
  if (depthChanged) {
    if (game.depth !== ZOOM_DEPTH) exitFullscreen();
    overview.build(game.depth);
    focus.build(game.depth);
    panel.setDepth(game.depth);
  }
  updateLayout();
  update();
}

function setDepth(depth) {
  if (depth === game.depth) return;
  storage.saveGame(game);
  startGame(storage.loadGame(depth) ?? new Game(depth));
}

function tryMove(move) {
  if (isComputerTurn() || !game.isLegal(move)) return;
  game.play(move);
  update();
}

function undo() {
  let moves = game.moves.slice(0, -1);
  // X moves first, so an odd count means it would be the computer's turn: undo its move too.
  if (mode === Mode.COMPUTER && moves.length % 2 === 1) moves = moves.slice(0, -1);
  startGame(Game.fromMoves(game.depth, moves));
}

/** Choosing the full board (again) also enters full screen; this runs in the click, as browsers require. */
function setView(newView) {
  view = newView;
  if (view === View.FULL) enterFullscreen();
  else exitFullscreen();
  updateLayout();
  render({ followPlay: false });
  saveSettings();
}

function setMode(newMode) {
  mode = newMode;
  update();
}

function showInFocus(index) {
  focus.index = index;
  render({ followPlay: false });
}

function previewMove(move) {
  if (game.isOver) return;
  if (!game.isLegal(move)) {
    clearPreview();
    return;
  }
  const next = game.clone().play(move);
  const targets = next.isOver ? [] : next.allowedBoards().boards;
  overview.showTargets(targets, next.turn);
  focus.showTargets(targets, next.turn);
  panel.showPreview(describePreview(move, next));
}

function clearPreview() {
  overview.clearTargets();
  focus.clearTargets();
  panel.showPreview('');
}

const moveOf = (event) => {
  const cell = event.target.closest('.cell');
  return cell ? Number(cell.dataset.move) : null;
};

/** Hover previews only make sense with a mouse; a tap would flash them. */
function previewOnHover(root, enabled) {
  root.addEventListener('pointerover', (event) => {
    const move = moveOf(event);
    if (move !== null && event.pointerType === 'mouse' && enabled()) previewMove(move);
  });
  root.addEventListener('pointerleave', clearPreview);
  // Keyboard users get the same preview for the focused cell.
  root.addEventListener('focusin', (event) => {
    const move = moveOf(event);
    if (move !== null && enabled()) previewMove(move);
  });
  root.addEventListener('focusout', clearPreview);
}

overviewRoot.addEventListener('click', (event) => {
  const move = moveOf(event);
  if (move === null) return;
  if (mapMode) showInFocus(Math.floor(move / 81));
  else tryMove(move);
});
overviewRoot.addEventListener('keydown', (event) => {
  if (!mapMode) moveCursor(event);
});
focusRoot.addEventListener('keydown', moveCursor);
document.addEventListener('keydown', () => { usingKeyboard = true; }, true);
document.addEventListener('pointerdown', () => { usingKeyboard = false; }, true);
previewOnHover(overviewRoot, () => !mapMode);

focusRoot.addEventListener('click', (event) => {
  const move = moveOf(event);
  if (move !== null) tryMove(move);
});
previewOnHover(focusRoot, () => mapMode);

document.getElementById('new-game').addEventListener('click', () => startGame(new Game(game.depth)));
document.getElementById('undo').addEventListener('click', undo);
for (const [value, button] of Object.entries(modeButtons)) button.addEventListener('click', () => setMode(value));
for (const button of depthButtons) button.addEventListener('click', () => setDepth(Number(button.dataset.depth)));
for (const button of viewButtons) button.addEventListener('click', () => setView(button.dataset.view));
document.getElementById('hud-undo').addEventListener('click', undo);
document.getElementById('hud-exit').addEventListener('click', exitFullscreen);
window.addEventListener('resize', () => {
  // The board's size changed, so a zoom no longer lines up.
  zoom.reset();
  if (updateLayout()) render({ followPlay: false });
});

installMarkCursor();

const settings = storage.loadSettings();
mode = Object.values(Mode).includes(settings.mode) ? settings.mode : Mode.TWO_PLAYERS;
view = Object.values(View).includes(settings.view) ? settings.view : View.SPLIT;
const depth = Number.isInteger(settings.depth) && settings.depth >= 0 && settings.depth <= MAX_DEPTH ? settings.depth : DEFAULT_DEPTH;
startGame(storage.loadGame(depth) ?? new Game(depth));
