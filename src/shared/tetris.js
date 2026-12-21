// Pure Tetris rules shared by the server and the client.
// Every function here returns new values and never mutates its arguments.

const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;
const GARBAGE = 'garbage';

// Tetrimino shapes in their spawn orientation, inside their rotation box
// (4x4 for I, 2x2 for O, 3x3 for the others), following the standard
// rotation system so every piece turns around its original centre.
const PIECES = Object.freeze({
  I: Object.freeze([[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]]),
  O: Object.freeze([[1, 1], [1, 1]]),
  T: Object.freeze([[0, 1, 0], [1, 1, 1], [0, 0, 0]]),
  S: Object.freeze([[0, 1, 1], [1, 1, 0], [0, 0, 0]]),
  Z: Object.freeze([[1, 1, 0], [0, 1, 1], [0, 0, 0]]),
  J: Object.freeze([[1, 0, 0], [1, 1, 1], [0, 0, 0]]),
  L: Object.freeze([[0, 0, 1], [1, 1, 1], [0, 0, 0]])
});

const PIECE_COLORS = Object.freeze({
  I: '#57d8e8',
  O: '#f5cb56',
  T: '#b584fa',
  S: '#70dc91',
  Z: '#fa7181',
  J: '#709aff',
  L: '#ffa65c',
  [GARBAGE]: '#777783'
});

// Spawn coordinates: every piece appears centred in the top row.
const SPAWN = Object.freeze({
  I: Object.freeze({ x: 3, y: -1 }),
  O: Object.freeze({ x: 4, y: 0 }),
  T: Object.freeze({ x: 3, y: 0 }),
  S: Object.freeze({ x: 3, y: 0 }),
  Z: Object.freeze({ x: 3, y: 0 }),
  J: Object.freeze({ x: 3, y: 0 }),
  L: Object.freeze({ x: 3, y: 0 })
});

// Wall kick offsets for clockwise rotations ({ from > to }), with y pointing
// down. Counter-clockwise kicks are the negation of the reverse transition.
const KICKS_JLSTZ = Object.freeze({
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]
});

const KICKS_I = Object.freeze({
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]]
});

const createBoard = () =>
  Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(null));

const spawnPosition = type => SPAWN[type];

const createPiece = type => ({
  type,
  ...SPAWN[type],
  rotation: 0,
  matrix: PIECES[type].map(row => row.slice())
});

const rotateMatrix = (matrix, direction = 1) =>
  direction >= 0
    ? matrix[0].map((_, column) => matrix.map(row => row[column]).reverse())
    : matrix[0].map((_, column) => matrix.map(row => row[column])).reverse();

const getKicks = (type, from, to, direction) => {
  const table = type === 'I' ? KICKS_I : KICKS_JLSTZ;
  return direction >= 0
    ? table[`${from}>${to}`]
    : table[`${to}>${from}`].map(([x, y]) => [0 - x, 0 - y]);
};

const pieceCells = piece =>
  (piece.matrix || PIECES[piece.type]).flatMap((row, y) =>
    row.flatMap((value, x) => (value ? [{ x: piece.x + x, y: piece.y + y }] : []))
  );

const canPlace = (board, piece) =>
  pieceCells(piece).every(({ x, y }) =>
    x >= 0 &&
    x < BOARD_WIDTH &&
    y < BOARD_HEIGHT &&
    (y < 0 || board[y][x] === null)
  );

const movePiece = (board, piece, dx, dy) => {
  const moved = { ...piece, x: piece.x + dx, y: piece.y + dy };
  return canPlace(board, moved) ? moved : piece;
};

const rotatePiece = (board, piece, direction = 1) => {
  if (piece.type === 'O') return piece;
  const from = piece.rotation || 0;
  const to = (from + (direction >= 0 ? 1 : 3)) % 4;
  const matrix = rotateMatrix(piece.matrix || PIECES[piece.type], direction);
  const candidate = getKicks(piece.type, from, to, direction)
    .map(([dx, dy]) => ({ ...piece, matrix, rotation: to, x: piece.x + dx, y: piece.y + dy }))
    .find(rotated => canPlace(board, rotated));
  return candidate || piece;
};

const lockPiece = (board, piece) => {
  const cells = pieceCells(piece);
  const visible = cells.filter(({ y }) => y >= 0);
  return {
    board: board.map((row, y) =>
      row.map((cell, x) => (visible.some(c => c.x === x && c.y === y) ? piece.type : cell))
    ),
    topOut: visible.length !== cells.length
  };
};

// A line is cleared when it is full; penalty (garbage) lines are indestructible.
const isClearable = row => row.every(cell => cell !== null && cell !== GARBAGE);

const clearLines = board => {
  const remaining = board.filter(row => !isClearable(row));
  const linesCleared = BOARD_HEIGHT - remaining.length;
  return {
    board: [
      ...Array.from({ length: linesCleared }, () => Array(BOARD_WIDTH).fill(null)),
      ...remaining
    ],
    linesCleared
  };
};

// Adds `count` indestructible penalty lines at the bottom of the board.
// `overflow` is true when blocks are pushed out of the top of the field.
const addGarbageLines = (board, count) => {
  const amount = Math.max(0, Math.min(count, BOARD_HEIGHT));
  const lines = Array.from({ length: amount }, () => Array(BOARD_WIDTH).fill(GARBAGE));
  return {
    board: [...board.slice(amount), ...lines],
    overflow: board.slice(0, amount).some(row => row.some(cell => cell !== null))
  };
};

const dropDistance = (board, piece) => {
  const step = distance =>
    canPlace(board, { ...piece, y: piece.y + distance + 1 }) ? step(distance + 1) : distance;
  return step(0);
};

const getSpectrum = board =>
  Array.from({ length: BOARD_WIDTH }, (_, x) => {
    const row = board.findIndex(cells => cells[x] !== null);
    return row === -1 ? 0 : BOARD_HEIGHT - row;
  });

const scoreForLines = lines => [0, 100, 300, 500, 800][lines] || 0;

module.exports = {
  BOARD_WIDTH,
  BOARD_HEIGHT,
  GARBAGE,
  PIECES,
  PIECE_COLORS,
  createBoard,
  createPiece,
  spawnPosition,
  rotateMatrix,
  getKicks,
  pieceCells,
  canPlace,
  movePiece,
  rotatePiece,
  lockPiece,
  clearLines,
  addGarbageLines,
  dropDistance,
  getSpectrum,
  scoreForLines
};
