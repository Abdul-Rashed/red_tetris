import React from 'react';
import { BOARD_HEIGHT } from '../../shared/tetris.js';

// Opponent "spectrum": the height of the highest block in each column.
const Spectrum = ({ player }) => (
  <div className="spectrum" role="group" aria-label={`${player.name}'s column heights`}>
    {player.spectrum.map((height, index) => (
      <span
        className="spectrum__bar"
        key={index}
        data-height={height}
        style={{ height: `${Math.max(4, (height / BOARD_HEIGHT) * 100)}%` }}
      />
    ))}
  </div>
);

export default Spectrum;
