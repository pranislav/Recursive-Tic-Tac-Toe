/** Keeps the current game in localStorage, which may be unavailable. */
import { Game } from './rules.js';

const KEY = 'recursive-tic-tac-toe';

/** @returns {{game: Game, mode: string} | null} null if nothing valid is saved */
export function loadSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (!data || !Array.isArray(data.moves)) return null;
    return { game: Game.fromMoves(3, data.moves), mode: data.mode };
  } catch {
    return null; // storage blocked, bad JSON or an illegal move list
  }
}

export function save(game, mode) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ moves: game.moves, mode }));
  } catch {
    // Storage is a convenience; the game works without it.
  }
}
