/**
 * Keeps one game per depth plus the chosen depth and opponent in
 * localStorage, which may be unavailable.
 */
import { Game } from './rules.js';

const PREFIX = 'recursive-tic-tac-toe';
const SETTINGS_KEY = `${PREFIX}:settings`;
const gameKey = (depth) => `${PREFIX}:depth-${depth}`;
/** Before depths existed, the one depth-3 game and the opponent were kept here. */
const LEGACY_KEY = PREFIX;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is a convenience; the game works without it.
  }
}

/** @returns {{depth?: number, mode?: string, view?: string}} */
export function loadSettings() {
  const settings = read(SETTINGS_KEY);
  if (settings) return settings;
  const legacy = read(LEGACY_KEY);
  return legacy ? { depth: 3, mode: legacy.mode } : {};
}

export function saveSettings(settings) {
  write(SETTINGS_KEY, settings);
}

/** The saved game of `depth`, or null if there is none or it is invalid. */
export function loadGame(depth) {
  const moves = read(gameKey(depth)) ?? (depth === 3 ? read(LEGACY_KEY)?.moves : null);
  if (!Array.isArray(moves)) return null;
  try {
    return Game.fromMoves(depth, moves);
  } catch {
    return null; // an illegal move list
  }
}

export function saveGame(game) {
  write(gameKey(game.depth), game.moves);
}
