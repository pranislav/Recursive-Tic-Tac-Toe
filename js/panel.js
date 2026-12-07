/** Text in the side panel: whose turn, why there, tally, move log. */
import { Game, Player, Reason, Status, formatMove, middleBoardOf, splitMove } from './rules.js';

export const NAME = { [Player.X]: 'X', [Player.O]: 'O' };

const RELAXED_TAG = {
  [Reason.SMALL_CLOSED]: 'a₃ relaxed',
  [Reason.MIDDLE_CLOSED]: 'a₂ relaxed',
};

const formatCoordinate = (v) => (v === null ? '·' : String(v + 1));

/** "(5,3)", "(·,3)", "(5,·)" or "any open board". */
export function formatTarget({ middle, small }) {
  if (middle === null && small === null) return 'any open board';
  return `(${formatCoordinate(middle)},${formatCoordinate(small)})`;
}

/** "1", "1 and 4", "1, 4 and 7" (1-based). */
function formatList(indices) {
  const names = indices.map((i) => String(i + 1));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
}

/**
 * After a₂ is relaxed, the middle boards whose board (m,a₃) is closed and
 * which are therefore open as a whole.
 */
export function fullyOpenMiddles(allowed) {
  if (allowed.reason !== Reason.MIDDLE_CLOSED) return [];
  const { small } = allowed.target;
  return [...new Set(allowed.boards.filter((b) => b % 9 !== small).map(middleBoardOf))];
}

/** Short description of where the player to move may play. */
export function describeWhere(allowed) {
  const { target } = allowed;
  if (target.middle === null && target.small === null) return 'anywhere open';
  const whole = fullyOpenMiddles(allowed);
  if (!whole.length) return `in board ${formatTarget(target)}`;
  // No open (m,a3) left means every open middle board is open as a whole.
  if (!allowed.boards.some((b) => b % 9 === target.small)) return 'anywhere open';
  const label = whole.length > 1 ? 'middle boards' : 'middle board';
  return `in board ${formatTarget(target)} or ${label} ${formatList(whole)}`;
}

/** Why the player to move is restricted the way they are. */
export function explainAllowed(game, allowed) {
  if (allowed.reason === Reason.FIRST_MOVE) return 'Opening move: play anywhere.';
  if (allowed.reason === Reason.GAME_OVER) {
    return game.result === Status.DRAW
      ? 'Every middle board is closed and nobody has three in a row.'
      : `${NAME[game.result]} has three middle boards in a row. Last move ${formatMove(game.lastMove)}.`;
  }

  const { small: middle, cell: small } = splitMove(game.lastMove);
  const pointer = `Last move ${formatMove(game.lastMove)} points to board (${middle + 1},${small + 1}).`;
  switch (allowed.reason) {
    case Reason.SMALL_CLOSED:
      return `${pointer} That small board is closed, so a₃ is relaxed: anywhere in middle board ${middle + 1}.`;
    case Reason.MIDDLE_CLOSED: {
      const relaxedA2 = `${pointer} Middle board ${middle + 1} is closed, so a₂ is relaxed: any open board (·,${small + 1}).`;
      const whole = fullyOpenMiddles(allowed);
      if (!whole.length) return relaxedA2;
      if (!allowed.boards.some((b) => b % 9 === small)) {
        return `${pointer} Middle board ${middle + 1} and every board (·,${small + 1}) are closed, so a₂ and a₃ are relaxed: any open board.`;
      }
      const label = whole.length > 1 ? 'middle boards' : 'middle board';
      return `${relaxedA2} Where (·,${small + 1}) is closed, a₃ is relaxed too: anywhere in ${label} ${formatList(whole)}.`;
    }
    default:
      return pointer;
  }
}

/** What playing `move` does, given the game after it. */
export function describePreview(move, next) {
  const label = formatMove(move);
  if (next.result === Status.DRAW) return `${label} ends the game in a draw`;
  if (next.isOver) return `${label} wins the game`;
  const allowed = next.allowedBoards();
  const relaxed = allowed.reason === Reason.TARGET ? '' : ' (relaxed)';
  return `${label} sends ${NAME[next.turn]} to ${formatTarget(allowed.target)}${relaxed}`;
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
    this.exampleNote = byId('example-note');
    this.undoButton = byId('undo');
    this.focusTitle = byId('focus-title');
    this.focusHint = byId('focus-hint');
    this.counts = Object.fromEntries([...document.querySelectorAll('[data-count]')].map((el) => [el.dataset.count, el]));
  }

  /**
   * @param {Game} game
   * @param {ReturnType<Game['allowedBoards']>} allowed
   * @param {{computerThinking: boolean, isExample: boolean, focusMiddle: number}} state
   */
  render(game, allowed, { computerThinking, isExample, focusMiddle }) {
    this.renderTurn(game, allowed, computerThinking);
    this.renderCounts(game);
    this.renderLog(game);
    this.renderFocusHeader(game, allowed, focusMiddle);
    this.exampleNote.hidden = !isExample;
    this.undoButton.disabled = game.moves.length === 0;
    this.showPreview('');
  }

  renderTurn(game, allowed, computerThinking) {
    // The card shows the player to move, or the winner once the game is over.
    const shown = game.isOver ? game.result : game.turn;
    this.turnMark.hidden = shown === Status.DRAW;
    if (!this.turnMark.hidden) {
      const mark = shown === Player.X ? 'x' : 'o';
      this.turnMark.querySelector('use').setAttribute('href', `#mark-${mark}`);
      this.turnMark.style.color = `var(--${mark})`;
    }
    if (game.isOver) {
      this.turnName.textContent = game.result === Status.DRAW ? 'Draw' : `${NAME[game.result]} wins`;
      this.turnWhere.textContent = 'Press New game to play again';
    } else {
      this.turnName.textContent = computerThinking ? 'O (computer) thinking' : `${NAME[game.turn]} to play`;
      this.turnWhere.textContent = describeWhere(allowed);
    }
    this.explanation.textContent = explainAllowed(game, allowed);
  }

  renderCounts(game) {
    const count = (statuses, player) => statuses.filter((s) => s === player).length;
    this.counts['small-x'].textContent = count(game.small, Status.X);
    this.counts['small-o'].textContent = count(game.small, Status.O);
    this.counts['middle-x'].textContent = count(game.middle, Status.X);
    this.counts['middle-o'].textContent = count(game.middle, Status.O);
    this.counts['moves-x'].textContent = Math.ceil(game.moves.length / 2);
    this.counts['moves-o'].textContent = Math.floor(game.moves.length / 2);
  }

  /** Newest first; each row notes the fallback the move triggered for the reply. */
  renderLog(game) {
    const replay = new Game();
    const rows = game.moves.map((move, i) => {
      const player = replay.turn;
      replay.play(move);
      const row = document.createElement('li');
      const number = document.createElement('i');
      number.textContent = `${i + 1}.`;
      const who = document.createElement('span');
      who.className = player === Player.X ? 'ink-x' : 'ink-o';
      who.textContent = NAME[player];
      const where = document.createElement('span');
      where.textContent = formatMove(move);
      const tag = document.createElement('em');
      tag.textContent = RELAXED_TAG[replay.allowedBoards().reason] ?? '';
      row.append(number, who, where, tag);
      return row;
    });
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No moves yet.';
      rows.push(empty);
    }
    this.log.replaceChildren(...rows.reverse());
  }

  renderFocusHeader(game, allowed, middle) {
    const status = game.middle[middle];
    const suffix = status === Status.DRAW ? ' (drawn)' : status === Status.OPEN ? '' : ` (won by ${NAME[status]})`;
    this.focusTitle.textContent = `Middle board ${middle + 1}${suffix}`;
    const playable = new Set(allowed.boards.map(middleBoardOf));
    if (game.isOver) this.focusHint.textContent = '';
    else if (!playable.has(middle)) this.focusHint.textContent = 'Not playable now. Tap the map to switch.';
    else if (playable.size > 1) this.focusHint.textContent = 'Tap the map to pick another board.';
    else this.focusHint.textContent = '';
  }

  showPreview(text) {
    this.preview.textContent = text;
  }
}
