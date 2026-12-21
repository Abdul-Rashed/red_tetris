import React from 'react';
import { BOARD_HEIGHT, BOARD_WIDTH, GARBAGE, PIECE_COLORS, pieceCells } from '../../shared/tetris.js';

// Pure: overlays the falling piece on a copy of the fixed board.
export const getBoardCells = player => {
  const falling = player.piece ? pieceCells(player.piece) : [];
  return player.board.map((row, y) =>
    row.map((cell, x) => (falling.some(c => c.x === x && c.y === y) ? player.piece.type : cell))
  );
};

const cellClass = cell =>
  ['cell', cell && 'cell--filled', cell === GARBAGE && 'cell--garbage'].filter(Boolean).join(' ');

const Board = ({ player, mode }) => (
  <div
    className={`board${mode === 'invisible' ? ' board--invisible' : ''}`}
    role="img"
    aria-label={`${player.name}'s ${BOARD_WIDTH} by ${BOARD_HEIGHT} Tetris board`}
  >
    {getBoardCells(player).flatMap((row, y) => row.map((cell, x) => (
      <div
        className={cellClass(cell)}
        key={`${y}-${x}`}
        aria-hidden="true"
        style={cell && cell !== GARBAGE ? { '--piece-color': PIECE_COLORS[cell] } : undefined}
      />
    )))}
  </div>
);

export default Board;
