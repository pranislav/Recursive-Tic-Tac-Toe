/** Text in the side panel: whose turn, why there, tally, move log. */
import { Player, Reason, Status, formatCoordinates, formatMove, splitIndex } from './rules.js';
import { createMark } from './view.js';

export const NAME = { [Player.X]: 'X', [Player.O]: 'O' };

/** Moves shown in the log; older ones are summarized in one line. */
const LOG_LENGTH = 100;
/** Board patterns listed in a sentence before "and N more". */
const LIST_LENGTH = 6;

const SUBSCRIPT_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
const subscript = (n) => [...String(n)].map((d) => SUBSCRIPT_DIGITS[d]).join('');

/** "(a₁,a₂,a₃)" for coordinates first..last, 1-based. */
export function notation(first, last) {
  const names = [];
  for (let i = first; i <= last; i++) names.push(`a${subscript(i)}`);
  return `(${names.join(',')})`;
}

/**
 * The move coordinate a target position comes from: target (a₂,...,aₙ)
 * is the last move without its first coordinate.
 */
const coordinateName = (targetPosition) => `a${subscript(targetPosition + 2)}`;

/** "x", "x and y", "x, y and z", or "x, y, ... and N more". */
function formatList(items) {
  const shown = items.slice(0, LIST_LENGTH);
  if (items.length > LIST_LENGTH) shown.push(`${items.length - LIST_LENGTH} more`);
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown.join('');
}

const isAnywhere = (target) => target.every((c) => c === null);

/** Whether the player to move may choose among every open leaf board. */
const isEverywhere = (game, allowed) => allowed.boards.length === game.openLeafBoards().length;

/** Whether some allowed board fits the main target pattern, outside the exceptions. */
function fitsTarget(game, allowed) {
  return allowed.boards.some((board) => {
    const coordinates = splitIndex(board, game.depth - 1);
    return allowed.target.every((c, i) => c === null || c === coordinates[i]);
  });
}

/** Short description of where the player to move may play, e.g. "in board (3,7)". */
export function describeWhere(game, allowed) {
  if (game.depth === 0) return 'the only cell';
  if (game.depth === 1) return 'any empty cell';
  if (isAnywhere(allowed.target) || isEverywhere(game, allowed)) return 'anywhere open';
  const main = `board ${formatCoordinates(allowed.target)}`;
  if (!allowed.exceptions.length) return `in ${main}`;
  const extra = formatList(allowed.exceptions.map(formatCoordinates));
  return fitsTarget(game, allowed) ? `in ${main} or ${extra}` : `in ${extra}`;
}

/** Why the player to move is restricted the way they are. */
export function explainAllowed(game, allowed) {
  const { depth } = game;
  if (allowed.reason === Reason.GAME_OVER) {
    if (game.result === Status.DRAW) return 'Every board is closed and nobody has three in a row.';
    const winner = NAME[game.result];
    if (depth === 0) return `${winner} took the only cell.`;
    if (depth === 1) return `${winner} has three in a row.`;
    return `${winner} has three ${9 ** (depth - 1)}-cell boards in a row.`;
  }
  if (depth === 0) return 'A board of depth 0 is a single cell: whoever takes it wins.';
  if (depth === 1) return 'Classic tic-tac-toe: play in any empty cell.';
  if (allowed.reason === Reason.FIRST_MOVE) return 'Opening move: play anywhere.';

  const wanted = splitIndex(game.lastMove, depth).slice(1);
  const pointer = `Last move ${formatMove(game.lastMove, depth)} points to board ${formatCoordinates(wanted)}.`;
  if (allowed.reason === Reason.TARGET) return pointer;

  const position = allowed.relaxedAt;
  const closed = formatCoordinates(wanted.slice(0, position + 1));
  const candidates = isAnywhere(allowed.target) ? 'any open board' : `any open board ${formatCoordinates(allowed.target)}`;
  let text = `${pointer} Board ${closed} is closed, so ${coordinateName(position)} is relaxed: ${candidates}.`;
  if (allowed.exceptions.length) {
    text += !fitsTarget(game, allowed) && isEverywhere(game, allowed)
      ? ' Every such board is closed too, so any open board is allowed.'
      : ` Where such a board is closed too, the next coordinate is relaxed as well: ${formatList(allowed.exceptions.map(formatCoordinates))}.`;
  }
  return text;
}

/** What playing `move` does, given the game after it; empty when it says nothing new. */
export function describePreview(move, next) {
  if (next.depth <= 1) return '';
  const label = formatMove(move, next.depth);
  if (next.result === Status.DRAW) return `${label} ends the game in a draw`;
  if (next.isOver) return `${label} wins the game`;
  const where = describeWhere(next, next.allowedBoards());
  return `${label} sends ${NAME[next.turn]} ${where.startsWith('in ') ? `to ${where.slice(3)}` : where}`;
}

/** One-line summary of a depth, under the title. */
export function subtitle(depth) {
  if (depth === 0) return 'Depth 0: a single cell, the base case of the recursion.';
  if (depth === 1) return 'Depth 1: classic tic-tac-toe.';
  return `Depth ${depth}: ${(9 ** depth).toLocaleString('en')} cells. Move ${notation(1, depth)} sends your opponent to board ${notation(2, depth)}.`;
}

/** The rules for a depth, as paragraphs of [bold lead, text]. */
export function rulesText(depth) {
  const nesting = ['', 'A board of depth n is a 3×3 grid of boards of depth n−1, and a board of depth 0 is a single cell.'];
  if (depth === 0) {
    return [nesting, ['', 'So a game of depth 0 has one cell. X moves first, takes it and wins.']];
  }
  if (depth === 1) {
    return [nesting, ['', 'Depth 1 is classic tic-tac-toe: play in any empty cell, three in a row wins.']];
  }
  return [
    nesting,
    ['', `Depth ${depth} has ${(9 ** depth).toLocaleString('en')} cells. They are numbered 1–9, left to right, top to bottom, at every level, so a move is written ${notation(1, depth)}.`],
    ['Shift rule.', ` Your move ${notation(1, depth)} sends the opponent to the 3×3 board ${notation(2, depth)}.`],
    ['Closure fallback.', ' A board is closed once won or full. If a board on the way to the target is closed, the coordinate naming it is relaxed: every open board in its place is a candidate, and the same rule is applied inside each candidate.'],
    ['', 'Three in a row wins a board. Winning the whole board wins the game.'],
  ];
}

/** Log tag for the fallback a move triggered for the reply. */
function relaxedTag(allowed) {
  return allowed?.reason === Reason.RELAXED ? `${coordinateName(allowed.relaxedAt)} relaxed` : '';
}

export class Panel {
  constructor() {
    const byId = (id) => document.getElementById(id);
    this.turnMark = byId('turn-mark');
    this.turnName = byId('turn-name');
    this.turnWhere = byId('turn-where');
    this.explanation = byId('explanation');
    this.preview = byId('preview');
    this.log = byId('move-log');
    this.undoButton = byId('undo');
    this.focusTitle = byId('focus-title');
    this.focusHint = byId('focus-hint');
    this.hudTurn = byId('hud-turn');
    this.subtitle = byId('subtitle');
    this.rules = byId('rules-text');
    this.tally = byId('tally');
    this.counts = [];
  }

  /** Writes the parts of the panel that depend only on the depth. */
  setDepth(depth) {
    this.subtitle.textContent = subtitle(depth);
    this.rules.replaceChildren(...rulesText(depth).map(([lead, text]) => {
      const paragraph = document.createElement('p');
      if (lead) {
        const bold = document.createElement('b');
        bold.textContent = lead;
        paragraph.append(bold);
      }
      paragraph.append(text);
      return paragraph;
    }));
    this.buildTally(depth);
  }

  /** One row per board size between the cells and the whole board, plus moves. */
  buildTally(depth) {
    const span = (text, className = '') => {
      const element = document.createElement('span');
      element.className = className;
      element.textContent = text;
      return element;
    };
    const cells = [span('Boards won', 'head'), span('X', 'head ink-x'), span('O', 'head ink-o')];
    this.counts = [];
    for (let height = 1; height < depth; height++) {
      const level = depth - height;
      const x = span('0');
      const o = span('0');
      cells.push(span(`${(9 ** height).toLocaleString('en')}-cell boards (of ${(9 ** level).toLocaleString('en')})`), x, o);
      this.counts.push({ level, x, o });
    }
    this.movesX = span('0');
    this.movesO = span('0');
    cells.push(span('Moves'), this.movesX, this.movesO);
    this.tally.replaceChildren(...cells);
  }

  /**
   * @param {import('./rules.js').Game} game
   * @param {ReturnType<import('./rules.js').Game['allowedBoards']>} allowed
   * @param {{computerThinking: boolean, focusIndex: number}} state
   */
  render(game, allowed, { computerThinking, focusIndex }) {
    this.renderTurn(game, allowed, computerThinking);
    this.renderCounts(game);
    this.renderLog(game);
    this.renderFocusHeader(game, allowed, focusIndex);
    this.undoButton.disabled = game.moves.length === 0;
    this.showPreview('');
  }

  renderTurn(game, allowed, computerThinking) {
    // The card shows the player to move, or the winner once the game is over.
    const shown = game.isOver ? game.result : game.turn;
    if (this.turnMark.dataset.player !== String(shown)) {
      this.turnMark.dataset.player = shown;
      this.turnMark.replaceChildren(...(shown === Status.DRAW ? [] : [createMark(shown)]));
    }
    if (game.isOver) {
      this.turnName.textContent = game.result === Status.DRAW ? 'Draw' : `${NAME[game.result]} wins`;
      this.turnWhere.textContent = 'Press New game to play again';
    } else {
      this.turnName.textContent = computerThinking ? 'O (computer) thinking' : `${NAME[game.turn]} to play`;
      this.turnWhere.textContent = describeWhere(game, allowed);
    }
    this.explanation.textContent = explainAllowed(game, allowed);
    this.hudTurn.textContent = game.isOver ? this.turnName.textContent : `${this.turnName.textContent}, ${this.turnWhere.textContent}`;
  }

  renderCounts(game) {
    const count = (statuses, player) => statuses.filter((s) => s === player).length;
    for (const { level, x, o } of this.counts) {
      x.textContent = count(game.status[level], Status.X);
      o.textContent = count(game.status[level], Status.O);
    }
    this.movesX.textContent = Math.ceil(game.moves.length / 2);
    this.movesO.textContent = Math.floor(game.moves.length / 2);
  }

  /** Newest first; each row notes the fallback the move triggered for the reply. */
  renderLog(game) {
    const first = Math.max(0, game.moves.length - LOG_LENGTH);
    const rows = [];
    for (let i = first; i < game.moves.length; i++) {
      const player = i % 2 === 0 ? Player.X : Player.O;
      const row = document.createElement('li');
      const number = document.createElement('i');
      number.textContent = `${i + 1}.`;
      const who = document.createElement('span');
      who.className = player === Player.X ? 'ink-x' : 'ink-o';
      who.textContent = NAME[player];
      const where = document.createElement('span');
      where.textContent = formatMove(game.moves[i], game.depth);
      const tag = document.createElement('em');
      tag.textContent = relaxedTag(game.trail?.[i + 1]);
      row.append(number, who, where, tag);
      rows.push(row);
    }
    rows.reverse();
    if (first > 0) rows.push(this.logNote(`${first} earlier ${first === 1 ? 'move' : 'moves'} not shown`));
    if (!rows.length) rows.push(this.logNote('No moves yet.'));
    this.log.replaceChildren(...rows);
  }

  logNote(text) {
    const note = document.createElement('li');
    note.textContent = text;
    return note;
  }

  /** Header of the enlarged view, which shows the board at level depth - 2 numbered `index`. */
  renderFocusHeader(game, allowed, index) {
    if (game.depth < 2) return;
    const level = game.depth - 2;
    const status = game.status[level][index];
    const suffix = status === Status.DRAW ? ' (drawn)' : status === Status.OPEN ? '' : ` (won by ${NAME[status]})`;
    const name = level === 0 ? 'Whole board' : `Board ${formatCoordinates(splitIndex(index, level))}`;
    this.focusTitle.textContent = name + suffix;
    const playable = new Set(allowed.boards.map((leaf) => Math.floor(leaf / 9)));
    if (game.isOver) this.focusHint.textContent = '';
    else if (!playable.has(index)) this.focusHint.textContent = 'Not playable now. Tap the map to switch.';
    else if (playable.size > 1) this.focusHint.textContent = 'Tap the map to pick another board.';
    else this.focusHint.textContent = '';
  }

  showPreview(text) {
    this.preview.textContent = text;
  }
}
