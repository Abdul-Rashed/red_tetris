const { PIECES, spawnPosition } = require('../../shared/tetris.js');

// A tetrimino handed out by the server. Every player receives the same
// piece type, at the same spawn coordinates, for a given sequence index.
class Piece {
  constructor(type, sequenceIndex, x, y) {
    if (!PIECES[type]) throw new Error(`Unknown piece type: ${type}`);
    const spawn = spawnPosition(type);
    this.type = type;
    this.sequenceIndex = sequenceIndex;
    this.x = x === undefined ? spawn.x : x;
    this.y = y === undefined ? spawn.y : y;
    this.rotation = 0;
    this.matrix = PIECES[type].map(row => row.slice());
  }

  toJSON() {
    return {
      type: this.type,
      sequenceIndex: this.sequenceIndex,
      x: this.x,
      y: this.y,
      rotation: this.rotation,
      matrix: this.matrix
    };
  }
}

module.exports = Piece;
