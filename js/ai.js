/**
 * Computer player: a one-ply greedy search. Every legal move is scored by
 * what it wins, what it blocks, and the best win it hands the opponent on
 * the reply; the highest score is played.
 *
 * To stay fast at depth 4 (up to 6561 candidate moves), the opponent's best
 * reply is looked up per leaf board in a cache, and a move is only played
 * out on a copy of the game when it changes a board's status.
 */
import { Reason, opponent } from './rules.js';

/** Value of winning one leaf board; each level up is worth LEVEL_FACTOR times more. */
const LEAF_WIN_VALUE = 20;
const LEVEL_FACTOR = 11;
/** Value of a win that ends the game (kept finite so scores stay comparable). */
const GAME_WIN_VALUE = 1e6;
/** Taking a cell the opponent needs, relative to winning it yourself. */
const BLOCK_WEIGHT = 0.8;
/** How much the opponent's best immediate win on the reply costs. */
const THREAT_WEIGHT = 0.9;
/** Cost of a move that relaxes the opponent's target, which widens their choice... */
const RELAXED_PENALTY = 4;
/** ...plus this much times the share of all leaf boards they may then choose from. */
const RELAXED_SPREAD_PENALTY = 6;
const CENTER_BONUS = 1.5;
const CORNER_BONUS = 0.6;
/** Random tie-breaking, so the computer does not always play the same game. */
const NOISE = 1;

const CORNERS = new Set([0, 2, 6, 8]);

/** Value of winning `levels` boards at once in a game of `depth`. */
export function winValue(levels, depth) {
  if (levels === 0) return 0;
  if (levels >= depth) return GAME_WIN_VALUE;
  return LEAF_WIN_VALUE * LEVEL_FACTOR ** (levels - 1);
}

/**
 * @param {import('./rules.js').Game} game
 * @param {() => number} random source of noise in [0, 1)
 * @returns {number | null} the chosen move, or null if there is none
 */
export function chooseMove(game, random = Math.random) {
  const threats = new Map();
  let best = null;
  let bestScore = -Infinity;
  for (const move of game.legalMoves()) {
    const score = scoreMove(game, move, threats) + random() * NOISE;
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

/**
 * @param {Map<number, number>} threats cache of the opponent's best win per
 *   leaf board in the current position, shared between calls for one position
 */
export function scoreMove(game, move, threats = new Map()) {
  const { depth } = game;
  const me = game.turn;
  const them = opponent(me);
  const gain = game.winLevel(move, me);
  if (depth === 0 || gain >= depth) return Infinity;

  let score = winValue(gain, depth) + BLOCK_WEIGHT * winValue(game.winLevel(move, them), depth);

  // Where the opponent goes next, and the most they can win there at once.
  const ownLeaf = Math.floor(move / 9);
  let allowed = game.allowedAfter(move);
  let threat;
  if (gain > 0 || game.closesLeaf(move, me) || allowed.boards.includes(ownLeaf)) {
    const next = game.clone().play(move);
    allowed = next.allowedBoards();
    threat = bestImmediateWin(next, allowed.boards);
  } else {
    threat = 0;
    for (const leaf of allowed.boards) threat = Math.max(threat, leafThreat(game, leaf, them, threats));
  }
  score -= THREAT_WEIGHT * threat;

  if (allowed.reason === Reason.RELAXED) {
    score -= RELAXED_PENALTY + RELAXED_SPREAD_PENALTY * (allowed.boards.length / 9 ** (depth - 1));
  }

  const cell = move % 9;
  if (cell === 4) score += CENTER_BONUS;
  else if (CORNERS.has(cell)) score += CORNER_BONUS;
  return score;
}

/** Value of the biggest win the player to move can make in the given leaf boards. */
function bestImmediateWin(game, leaves) {
  let best = 0;
  for (const leaf of leaves) best = Math.max(best, leafWin(game, leaf, game.turn));
  return best;
}

function leafThreat(game, leaf, player, cache) {
  if (!cache.has(leaf)) cache.set(leaf, leafWin(game, leaf, player));
  return cache.get(leaf);
}

/** Value of the biggest win `player` can make with one move in `leaf`. */
function leafWin(game, leaf, player) {
  let best = 0;
  for (let cell = 0; cell < 9; cell++) {
    best = Math.max(best, winValue(game.winLevel(leaf * 9 + cell, player), game.depth));
  }
  return best;
}
