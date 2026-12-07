/**
 * Rules of three-level recursive tic-tac-toe. Pure logic, no DOM.
 *
 * Levels, from the outside in:
 *   game board   - a 3x3 grid of middle boards (level 1)
 *   middle board - a 3x3 grid of small boards  (level 2)
 *   small board  - a 3x3 grid of cells         (level 3)
 *
 * A move is written (a1, a2, a3), each 1-9 counted left to right, top to
 * bottom: middle board a1, small board a2 inside it, cell a3 inside that.
 * Internally everything is 0-based and a move is the flat index
 * a1 * 81 + a2 * 9 + a3 (0..728). A small board has the global index
 * a1 * 9 + a2 (0..80).
 *
 * Shift rule: after (a1, a2, a3) the opponent must play in small board
 * (a2, a3). When that board is closed (won or full), the coordinate where the
 * closure happens is relaxed, recursively; see Game#allowedBoards.
 */

export const Player = Object.freeze({ X: 1, O: 2 });

/** Contents of a cell, or the state of a board. OPEN also means an empty cell. */
export const Status = Object.freeze({ OPEN: 0, X: 1, O: 2, DRAW: 3 });

/** The highest level a single move wins. */
export const WinLevel = Object.freeze({ NONE: 0, SMALL: 1, MIDDLE: 2, GAME: 3 });

/** Why the player to move may play where they may. */
export const Reason = Object.freeze({
  FIRST_MOVE: 'first-move',
  TARGET: 'target', // shift rule applies unchanged
  SMALL_CLOSED: 'small-closed', // target small board closed: a3 relaxed
  MIDDLE_CLOSED: 'middle-closed', // target middle board closed: a2 relaxed
  GAME_OVER: 'game-over',
});

export const CELL_COUNT = 729;
export const SMALL_BOARD_COUNT = 81;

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

/** 0-based coordinates of a move. */
export function splitMove(move) {
  return { middle: Math.floor(move / 81), small: Math.floor(move / 9) % 9, cell: move % 9 };
}

export const joinMove = (middle, small, cell) => middle * 81 + small * 9 + cell;

/** Move index from the 1-based notation (a1, a2, a3). */
export const parseMove = (a1, a2, a3) => joinMove(a1 - 1, a2 - 1, a3 - 1);

/** The 1-based notation "(a1,a2,a3)". */
export function formatMove(move) {
  const { middle, small, cell } = splitMove(move);
  return `(${middle + 1},${small + 1},${cell + 1})`;
}

export const smallBoardOf = (move) => Math.floor(move / 9);
export const middleBoardOf = (smallBoard) => Math.floor(smallBoard / 9);

export class Game {
  constructor() {
    this.cells = new Array(CELL_COUNT).fill(Status.OPEN);
    this.small = new Array(SMALL_BOARD_COUNT).fill(Status.OPEN);
    this.middle = new Array(9).fill(Status.OPEN);
    this.result = Status.OPEN;
    this.turn = Player.X;
    this.moves = [];
  }

  /** Replays a move list; throws if any move is illegal. */
  static fromMoves(moves) {
    const game = new Game();
    for (const move of moves) game.play(move);
    return game;
  }

  get lastMove() {
    return this.moves.length ? this.moves[this.moves.length - 1] : null;
  }

  get isOver() {
    return this.result !== Status.OPEN;
  }

  clone() {
    const copy = new Game();
    copy.cells = this.cells.slice();
    copy.small = this.small.slice();
    copy.middle = this.middle.slice();
    copy.result = this.result;
    copy.turn = this.turn;
    copy.moves = this.moves.slice();
    return copy;
  }

  /** A small board can take moves while neither it nor its middle board is closed. */
  isSmallBoardOpen(smallBoard) {
    return this.small[smallBoard] === Status.OPEN && this.middle[middleBoardOf(smallBoard)] === Status.OPEN;
  }

  /**
   * Small boards the player to move may play in.
   *
   * The last move (a1, a2, a3) targets small board (a2, a3). Fallback, which
   * relaxes the coordinate where the closure happens:
   *  - only small board (a2, a3) closed: relax a3, i.e. any open board
   *    (a2, *). There always is one, since an open middle board holds an
   *    open small board.
   *  - middle board a2 closed: relax a2, so every open middle board m becomes
   *    a candidate target (m, a3), resolved by the same rule: board (m, a3)
   *    if it is open, otherwise any open board in m. If every (m, a3) is
   *    closed this allows every open board, so no further case is needed.
   *
   * @returns {{boards: number[], target: {middle: ?number, small: ?number} | null, reason: string}}
   *   target is the board pattern after relaxing; null marks a relaxed coordinate.
   */
  allowedBoards() {
    if (this.isOver) return { boards: [], target: null, reason: Reason.GAME_OVER };

    const open = [];
    for (let b = 0; b < SMALL_BOARD_COUNT; b++) if (this.isSmallBoardOpen(b)) open.push(b);
    const anywhere = { middle: null, small: null };

    if (this.lastMove === null) return { boards: open, target: anywhere, reason: Reason.FIRST_MOVE };

    const { small: middle, cell: small } = splitMove(this.lastMove);

    if (this.middle[middle] !== Status.OPEN) {
      const boards = open.filter((b) => {
        const candidateOpen = this.small[middleBoardOf(b) * 9 + small] === Status.OPEN;
        return candidateOpen ? b % 9 === small : true;
      });
      return { boards, target: { middle: null, small }, reason: Reason.MIDDLE_CLOSED };
    }
    if (this.small[middle * 9 + small] !== Status.OPEN) {
      const boards = open.filter((b) => middleBoardOf(b) === middle);
      return { boards, target: { middle, small: null }, reason: Reason.SMALL_CLOSED };
    }
    return { boards: [middle * 9 + small], target: { middle, small }, reason: Reason.TARGET };
  }

  isLegal(move) {
    return Number.isInteger(move) && move >= 0 && move < CELL_COUNT
      && this.cells[move] === Status.OPEN
      && this.allowedBoards().boards.includes(smallBoardOf(move));
  }

  legalMoves() {
    const moves = [];
    for (const board of this.allowedBoards().boards) {
      for (let cell = 0; cell < 9; cell++) {
        const move = board * 9 + cell;
        if (this.cells[move] === Status.OPEN) moves.push(move);
      }
    }
    return moves;
  }

  /** Plays a move for the player to move; returns this for chaining. */
  play(move) {
    if (!this.isLegal(move)) throw new RangeError(`Illegal move ${move}`);
    const smallBoard = smallBoardOf(move);
    const middleBoard = middleBoardOf(smallBoard);

    this.cells[move] = this.turn;
    this.small[smallBoard] = evaluateBoard(this.cells.slice(smallBoard * 9, smallBoard * 9 + 9));
    if (this.small[smallBoard] !== Status.OPEN) {
      this.middle[middleBoard] = evaluateBoard(this.small.slice(middleBoard * 9, middleBoard * 9 + 9));
      if (this.middle[middleBoard] !== Status.OPEN) this.result = evaluateBoard(this.middle);
    }
    this.moves.push(move);
    this.turn = opponent(this.turn);
    return this;
  }

  /** The highest level `player` would win by taking `move` (whoever is to move). */
  winLevel(move, player) {
    if (this.cells[move] !== Status.OPEN) return WinLevel.NONE;
    const { middle, small, cell } = splitMove(move);
    const smallBoard = middle * 9 + small;

    const cells = this.cells.slice(smallBoard * 9, smallBoard * 9 + 9);
    cells[cell] = player;
    if (evaluateBoard(cells) !== player) return WinLevel.NONE;

    const smalls = this.small.slice(middle * 9, middle * 9 + 9);
    smalls[small] = player;
    if (evaluateBoard(smalls) !== player) return WinLevel.SMALL;

    const middles = this.middle.slice();
    middles[middle] = player;
    return evaluateBoard(middles) === player ? WinLevel.GAME : WinLevel.MIDDLE;
  }
}
