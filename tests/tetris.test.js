import { describe, expect, it } from 'vitest';
const {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GARBAGE,
  PIECES,
  addGarbageLines,
  canPlace,
  clearLines,
  createBoard,
  createPiece,
  dropDistance,
  getKicks,
  getSpectrum,
  lockPiece,
  movePiece,
  pieceCells,
  rotateMatrix,
  rotatePiece,
  scoreForLines,
  spawnPosition
} = require('../src/shared/tetris.js');

const deepFreeze = board => Object.freeze(board.map(row => Object.freeze(row)));
const shape = piece => pieceCells(piece).map(({ x, y }) => `${x},${y}`).sort();

describe('pure Tetris rules', () => {
  it('creates a 10 x 20 empty field', () => {
    const board = createBoard();
    expect(board).toHaveLength(BOARD_HEIGHT);
    expect(board.every(row => row.length === BOARD_WIDTH && row.every(cell => cell === null))).toBe(true);
    expect(board[0]).not.toBe(board[1]);
  });

  it('defines the seven original tetriminos with four cells each', () => {
    expect(Object.keys(PIECES).sort()).toEqual(['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
    Object.keys(PIECES).forEach(type => {
      expect(pieceCells(createPiece(type))).toHaveLength(4);
    });
  });

  it('spawns every piece centred in the top visible row', () => {
    Object.keys(PIECES).forEach(type => {
      const cells = pieceCells(createPiece(type));
      expect(Math.min(...cells.map(cell => cell.y))).toBe(0);
      const xs = cells.map(cell => cell.x);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(3);
      expect(Math.max(...xs)).toBeLessThanOrEqual(6);
    });
    expect(spawnPosition('I')).toEqual({ x: 3, y: -1 });
  });

  it('rotates matrices both ways and back', () => {
    const t = PIECES.T;
    expect(rotateMatrix(t)).toEqual([[0, 1, 0], [0, 1, 1], [0, 1, 0]]);
    expect(rotateMatrix(t, -1)).toEqual([[0, 1, 0], [1, 1, 0], [0, 1, 0]]);
    expect(rotateMatrix(rotateMatrix(t), -1)).toEqual(t);
    const four = [t, 1, 2, 3].reduce(matrix => rotateMatrix(matrix));
    expect(rotateMatrix(four)).toEqual(t);
  });

  it('rotates pieces around their centre, following the four rotation states', () => {
    const board = createBoard();
    const start = { ...createPiece('I'), y: 5 };
    const states = [1, 2, 3, 4].reduce(
      (list) => [...list, rotatePiece(board, list[list.length - 1])],
      [start]
    );
    expect(states.map(piece => piece.rotation)).toEqual([0, 1, 2, 3, 0]);
    expect(shape(states[1])).toEqual(['5,5', '5,6', '5,7', '5,8']);
    expect(shape(states[4])).toEqual(shape(start));
    const o = createPiece('O');
    expect(rotatePiece(board, o)).toBe(o);
    const t = { ...createPiece('T'), y: 5 };
    expect(rotatePiece(board, rotatePiece(board, t), -1)).toMatchObject({ rotation: 0, x: t.x, y: t.y });
  });

  it('uses wall kicks near walls and refuses impossible rotations', () => {
    const board = createBoard();
    const vertical = rotatePiece(board, { ...createPiece('I'), y: 5 });
    const atLeftWall = { ...vertical, x: -2 };
    expect(canPlace(board, atLeftWall)).toBe(true);
    const kicked = rotatePiece(board, atLeftWall);
    expect(kicked.rotation).toBe(2);
    expect(canPlace(board, kicked)).toBe(true);
    const trapped = createPiece('T');
    const own = shape(trapped);
    const full = createBoard().map((row, y) => row.map((_, x) => (own.includes(`${x},${y}`) ? null : 'Z')));
    expect(canPlace(full, trapped)).toBe(true);
    expect(rotatePiece(full, trapped)).toBe(trapped);
    expect(getKicks('T', 1, 0, -1)).toEqual([[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]]);
  });

  it('moves pieces only to valid positions', () => {
    const board = createBoard();
    const piece = createPiece('O');
    expect(movePiece(board, piece, 1, 0)).toMatchObject({ x: 5, y: 0 });
    expect(movePiece(board, { ...piece, x: 0 }, -1, 0).x).toBe(0);
    expect(movePiece(board, { ...piece, x: 8 }, 1, 0).x).toBe(8);
    const blocked = createBoard();
    blocked[2][4] = 'T';
    expect(movePiece(blocked, piece, 0, 1)).toBe(piece);
    expect(canPlace(board, { ...piece, y: 19 })).toBe(false);
    expect(canPlace(board, { ...piece, y: -1 })).toBe(true);
  });

  it('computes drop distance and locks pieces without mutating the board', () => {
    const board = deepFreeze(createBoard());
    const piece = createPiece('O');
    expect(dropDistance(board, piece)).toBe(18);
    const locked = lockPiece(board, { ...piece, y: 18 });
    expect(locked.topOut).toBe(false);
    expect(locked.board[19][4]).toBe('O');
    expect(board[19][4]).toBeNull();
    expect(lockPiece(board, { ...piece, y: -1 }).topOut).toBe(true);
  });

  it('clears full lines but never the indestructible penalty lines', () => {
    const board = createBoard();
    board[19] = Array(BOARD_WIDTH).fill(GARBAGE);
    board[18] = Array(BOARD_WIDTH).fill('T');
    board[17] = Array(BOARD_WIDTH).fill('J');
    board[17][0] = null;
    const result = clearLines(deepFreeze(board));
    expect(result.linesCleared).toBe(1);
    expect(result.board[19].every(cell => cell === GARBAGE)).toBe(true);
    expect(result.board[18][0]).toBeNull();
    expect(result.board[0].every(cell => cell === null)).toBe(true);
  });

  it('adds full penalty lines at the bottom and detects overflow', () => {
    const board = createBoard();
    board[19][0] = 'T';
    const result = addGarbageLines(deepFreeze(board), 2);
    expect(result.overflow).toBe(false);
    expect(result.board[18].every(cell => cell === GARBAGE)).toBe(true);
    expect(result.board[19].every(cell => cell === GARBAGE)).toBe(true);
    expect(result.board[17][0]).toBe('T');
    expect(result.board).toHaveLength(BOARD_HEIGHT);
    const tall = createBoard();
    tall[0][3] = 'I';
    expect(addGarbageLines(tall, 1).overflow).toBe(true);
    expect(addGarbageLines(createBoard(), 0).board).toEqual(createBoard());
  });

  it('builds a spectrum from the highest block of each column', () => {
    const board = createBoard();
    board[19][0] = 'T';
    board[10][3] = 'I';
    board[15][3] = 'I';
    expect(getSpectrum(board)).toEqual([1, 0, 0, 10, 0, 0, 0, 0, 0, 0]);
  });

  it('scores line clears', () => {
    expect([0, 1, 2, 3, 4, 5].map(scoreForLines)).toEqual([0, 100, 300, 500, 800, 0]);
  });
});
