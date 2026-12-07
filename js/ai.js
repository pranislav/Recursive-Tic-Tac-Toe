/**
 * Computer player: a one-ply greedy search. Every legal move is scored by
 * what it wins, what it blocks, and the best win it hands the opponent on
 * the reply; the highest score is played.
 */
import { Reason, WinLevel, opponent, splitMove } from './rules.js';

/** Value of winning at each level, indexed by WinLevel. */
const WIN_VALUE = [0, 20, 220, 1e6];
/** Taking a cell the opponent needs, relative to winning it yourself. */
const BLOCK_WEIGHT = 0.8;
/** How much the opponent's best immediate win on the reply costs. */
const THREAT_WEIGHT = 0.9;
/** Cost of sending the opponent to a closed board, which widens their choice. */
const FREE_MOVE_PENALTY = 4;
const PER_EXTRA_BOARD_PENALTY = 1 / 12;
const CENTER_BONUS = 1.5;
const CORNER_BONUS = 0.6;
/** Random tie-breaking, so the computer does not always play the same game. */
const NOISE = 1;

const CORNERS = new Set([0, 2, 6, 8]);
const RELAXED = new Set([Reason.SMALL_CLOSED, Reason.MIDDLE_CLOSED, Reason.ALL_CLOSED]);

/**
 * @param {import('./rules.js').Game} game a game that is not over
 * @param {() => number} random source of noise in [0, 1)
 * @returns {number | null} the chosen move, or null if there is none
 */
export function chooseMove(game, random = Math.random) {
  let best = null;
  let bestScore = -Infinity;
  for (const move of game.legalMoves()) {
    const score = scoreMove(game, move) + random() * NOISE;
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

export function scoreMove(game, move) {
  const me = game.turn;
  const gain = game.winLevel(move, me);
  if (gain === WinLevel.GAME) return Infinity;

  let score = WIN_VALUE[gain] + BLOCK_WEIGHT * WIN_VALUE[game.winLevel(move, opponent(me))];

  const next = game.clone().play(move);
  score -= THREAT_WEIGHT * bestImmediateWin(next);

  const { reason, boards } = next.allowedBoards();
  if (RELAXED.has(reason)) score -= FREE_MOVE_PENALTY + boards.length * PER_EXTRA_BOARD_PENALTY;

  const { cell } = splitMove(move);
  if (cell === 4) score += CENTER_BONUS;
  else if (CORNERS.has(cell)) score += CORNER_BONUS;
  return score;
}

/** Value of the biggest win the player to move can make right now. */
function bestImmediateWin(game) {
  let best = 0;
  for (const move of game.legalMoves()) {
    best = Math.max(best, WIN_VALUE[game.winLevel(move, game.turn)]);
  }
  return best;
}
