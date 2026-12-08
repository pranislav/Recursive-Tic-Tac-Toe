/**
 * Rules of recursive tic-tac-toe of any depth from 0 to MAX_DEPTH.
 * Pure logic, no DOM.
 *
 * A board of depth 0 is a single cell; a board of depth n is a 3x3 grid of
 * boards of depth n - 1. A game of depth n has 9^n cells.
 *
 * Levels count from the top: level 0 is the whole board, level n the cells.
 * A board at level L has an index 0..9^L - 1; its children at level L + 1
 * are index * 9 + c for c = 0..8. The boards at level n - 1, whose children
 * are cells, are called leaf boards.
 *
 * A move is written (a1, ..., an), each 1-9 counted left to right, top to
 * bottom at every level. Internally coordinates are 0-based and a move is
 * the base-9 number a1 a2 ... an, which is also the cell's index.
 *
 * Shift rule: after (a1, ..., an) the opponent must play in the leaf board
 * (a2, ..., an). When a board on the way to it is closed (won or full), the
 * coordinate naming that board is relaxed, recursively; see Game#allowedBoards.
 */

export const MAX_DEPTH = 4;

export const Player = Object.freeze({ X: 1, O: 2 });

/** Contents of a cell, or the state of a board. OPEN also means an empty cell. */
export const Status = Object.freeze({ OPEN: 0, X: 1, O: 2, DRAW: 3 });

/** Why the player to move may play where they may. */
export const Reason = Object.freeze({
  FIRST_MOVE: 'first-move',
  TARGET: 'target', // shift rule applies unchanged
  RELAXED: 'relaxed', // a board on the way to the target is closed
  GAME_OVER: 'game-over',
});

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/**
 * Status of a 3x3 board given the statuses of its nine squares.
 * A draw square counts for nobody, but it does fill the board.
 */
export function evaluateBoard(squares) {
  for (const [a, b, c] of LINES) {
    const owner = squares[a];
    if ((owner === Status.X || owner === Status.O) && owner === squares[b] && owner === squares[c]) {
      return owner;
    }
  }
  return squares.every((s) => s !== Status.OPEN) ? Status.DRAW : Status.OPEN;
}

export const opponent = (player) => (player === Player.X ? Player.O : Player.X);

/** The `count` 0-based base-9 digits of an index, most significant first. */
export function splitIndex(index, count) {
  const digits = new Array(count);
  for (let i = count - 1; i >= 0; i--) {
    digits[i] = index % 9;
    index = Math.floor(index / 9);
  }
  return digits;
}

/** Index from 0-based base-9 digits, most significant first. */
export const joinIndex = (digits) => digits.reduce((index, d) => index * 9 + d, 0);

/** Move index from the 1-based notation, e.g. parseMove(5, 3, 7). */
export const parseMove = (...coordinates) => joinIndex(coordinates.map((c) => c - 1));

/** "(5,3,7)" from 0-based coordinates; null prints as "·". */
export function formatCoordinates(coordinates) {
  return `(${coordinates.map((c) => (c === null ? '·' : c + 1)).join(',')})`;
}

export const formatMove = (move, depth) => formatCoordinates(splitIndex(move, depth));

export class Game {
  /** @param {number} depth 0..MAX_DEPTH */
  constructor(depth = 3) {
    if (!Number.isInteger(depth) || depth < 0 || depth > MAX_DEPTH) throw new RangeError(`Bad depth ${depth}`);
    this.depth = depth;
    /** status[level][index] for every board, level 0 (whole board) to depth (cells). */
    this.status = Array.from({ length: depth + 1 }, (_, level) => new Array(9 ** level).fill(Status.OPEN));
    this.turn = Player.X;
    this.moves = [];
    /** trail[k]: allowedBoards() after k moves, kept for the move log; null in clones. */
    this.trail = [];
    this.cache = null;
  }

  /** Replays a move list; throws if any move is illegal. */
  static fromMoves(depth, moves) {
    const game = new Game(depth);
    game.allowedBoards();
    for (const move of moves) {
      game.play(move);
      game.allowedBoards();
    }
    return game;
  }

  get cells() {
    return this.status[this.depth];
  }

  get result() {
    return this.status[0][0];
  }

  get isOver() {
    return this.result !== Status.OPEN;
  }

  get lastMove() {
    return this.moves.length ? this.moves[this.moves.length - 1] : null;
  }

  /** A copy for looking ahead; it does not keep a trail. */
  clone() {
    const copy = Object.create(Game.prototype);
    copy.depth = this.depth;
    copy.status = this.status.map((level) => level.slice());
    copy.turn = this.turn;
    copy.moves = this.moves.slice();
    copy.trail = null;
    copy.cache = null;
    return copy;
  }

  /** Index of the board at `level` that contains `move`. */
  boardOf(move, level) {
    return Math.floor(move / 9 ** (this.depth - level));
  }

  /** Children statuses of the board at `level`, `index`. */
  childrenOf(level, index) {
    return this.status[level + 1].slice(index * 9, index * 9 + 9);
  }

  /** Every open leaf board. */
  openLeafBoards() {
    const boards = [];
    if (this.depth > 0 && !this.isOver) this.collectOpenLeaves(0, 0, boards);
    return boards;
  }

  collectOpenLeaves(level, index, boards) {
    if (level === this.depth - 1) {
      boards.push(index);
      return;
    }
    for (let c = 0; c < 9; c++) {
      const child = index * 9 + c;
      if (this.status[level + 1][child] === Status.OPEN) this.collectOpenLeaves(level + 1, child, boards);
    }
  }

  /**
   * Leaf boards the player to move may play in.
   *
   * The last move (a1, ..., an) targets leaf board (a2, ..., an). Walking
   * down from the whole board towards it, at the first closed board the
   * coordinate naming it is relaxed: each open board in its place becomes a
   * candidate, and the walk continues inside every candidate by the same
   * rule. With depth 3 that means: small board (a2, a3) closed gives any
   * open board (a2, *); middle board a2 closed gives board (m, a3) in every
   * open middle board m, or all of m where (m, a3) is closed.
   *
   * @returns {{
   *   boards: number[],          leaf board indices
   *   reason: string,            a Reason
   *   target: (number|null)[],   the target coordinates, null where relaxed first
   *   relaxedAt: number | null,  position in target of the first relaxation
   *   exceptions: (number|null)[][], branches relaxed further, null where relaxed
   * }}
   */
  allowedBoards() {
    if (this.cache?.at === this.moves.length) return this.cache.value;
    const value = this.isOver || this.lastMove === null ? this.allowedAtStartOrEnd() : this.allowedAfter(this.lastMove);
    this.cache = { at: this.moves.length, value };
    if (this.trail) this.trail[this.moves.length] = value;
    return value;
  }

  allowedAtStartOrEnd() {
    const target = new Array(Math.max(this.depth - 1, 0)).fill(null);
    if (this.isOver) return { boards: [], reason: Reason.GAME_OVER, target, relaxedAt: null, exceptions: [] };
    return { boards: this.openLeafBoards(), reason: Reason.FIRST_MOVE, target, relaxedAt: null, exceptions: [] };
  }

  /**
   * Where the opponent could play after `move`, judged on the current board
   * statuses. Equals allowedBoards() after playing `move` whenever the move
   * closes no board.
   */
  allowedAfter(move) {
    const wanted = splitIndex(move, this.depth).slice(1);
    const found = { boards: [], exceptions: new Map(), relaxedAt: null };
    if (this.depth > 0) this.resolve(0, 0, wanted, [], found, false, false);
    const target = wanted.map((c, i) => (i === found.relaxedAt ? null : c));
    return {
      boards: found.boards,
      reason: found.relaxedAt === null ? Reason.TARGET : Reason.RELAXED,
      target,
      relaxedAt: found.relaxedAt,
      exceptions: [...found.exceptions.values()],
    };
  }

  /** Walks from the open board (level, index) towards wanted[branch.length...]. */
  resolve(level, index, wanted, branch, found, relaxed, relaxedAgain) {
    const position = branch.length;
    if (position === wanted.length) {
      found.boards.push(index);
      if (relaxedAgain) found.exceptions.set(branch.join(), branch);
      return;
    }
    const child = index * 9 + wanted[position];
    if (this.status[level + 1][child] === Status.OPEN) {
      this.resolve(level + 1, child, wanted, [...branch, wanted[position]], found, relaxed, relaxedAgain);
      return;
    }
    if (!relaxed) found.relaxedAt = position;
    for (let c = 0; c < 9; c++) {
      const candidate = index * 9 + c;
      if (this.status[level + 1][candidate] !== Status.OPEN) continue;
      // The first relaxation names each branch; deeper ones show as "·".
      const step = relaxed ? null : c;
      this.resolve(level + 1, candidate, wanted, [...branch, step], found, true, relaxed);
    }
  }

  legalMoves() {
    if (this.isOver) return [];
    if (this.depth === 0) return [0];
    const moves = [];
    for (const board of this.allowedBoards().boards) {
      for (let cell = 0; cell < 9; cell++) {
        const move = board * 9 + cell;
        if (this.cells[move] === Status.OPEN) moves.push(move);
      }
    }
    return moves;
  }

  isLegal(move) {
    if (!Number.isInteger(move) || move < 0 || move >= this.cells.length) return false;
    if (this.isOver || this.cells[move] !== Status.OPEN) return false;
    return this.depth === 0 || this.allowedBoards().boards.includes(Math.floor(move / 9));
  }

  /** Plays a move for the player to move; returns this for chaining. */
  play(move) {
    if (!this.isLegal(move)) throw new RangeError(`Illegal move ${move}`);
    this.cells[move] = this.turn;
    // Close boards upwards for as long as they change.
    for (let level = this.depth - 1; level >= 0; level--) {
      const board = this.boardOf(move, level);
      const status = evaluateBoard(this.childrenOf(level, board));
      if (status === Status.OPEN) break;
      this.status[level][board] = status;
    }
    this.moves.push(move);
    this.turn = opponent(this.turn);
    return this;
  }

  /**
   * How many boards `player` would win by taking `move`, whoever is to move:
   * 0 for none, up to depth when the move wins the game.
   */
  winLevel(move, player) {
    if (this.cells[move] !== Status.OPEN) return 0;
    let child = move;
    let won = 0;
    for (let level = this.depth - 1; level >= 0; level--) {
      const board = this.boardOf(move, level);
      const squares = this.childrenOf(level, board);
      squares[child % 9] = player;
      if (evaluateBoard(squares) !== player) return won;
      won++;
      child = board;
    }
    return won;
  }

  /** Whether taking `move` would close its leaf board, by a win or by filling it. */
  closesLeaf(move, player) {
    if (this.depth === 0) return true;
    const leaf = Math.floor(move / 9);
    const squares = this.childrenOf(this.depth - 1, leaf);
    squares[move % 9] = player;
    return evaluateBoard(squares) !== Status.OPEN;
  }
}
