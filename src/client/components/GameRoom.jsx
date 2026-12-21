import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Board from './Board.jsx';
import Spectrum from './Spectrum.jsx';
import {
  connectToRoom,
  disconnectFromRoom,
  selectGame,
  selectIsHost,
  selectOpponents,
  selectOwnPlayer,
  sendInput,
  startGame
} from '../store/gameSlice.js';

export const MODES = [
  { value: 'classic', label: 'Classic', note: 'Original gravity' },
  { value: 'fast', label: 'Fast', note: 'Quick gravity' },
  { value: 'invisible', label: 'Invisible', note: 'Pile hidden' }
];

export const KEY_INPUTS = Object.freeze({
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'rotate',
  ArrowDown: 'down',
  ' ': 'hardDrop'
});

const isFormField = target =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement;

const winnerText = (room, socketId) => {
  if (!room.winnerId) return 'Nice run.';
  if (room.winnerId === socketId) return 'You win.';
  const winner = room.players.find(player => player.id === room.winnerId);
  return `${winner?.name || 'A rival'} wins.`;
};

const GameRoom = ({ route, onLeave, scores, onRoundFinished, storageError }) => {
  const dispatch = useDispatch();
  const { connected, socketId, room, error } = useSelector(selectGame);
  const ownPlayer = useSelector(selectOwnPlayer);
  const opponents = useSelector(selectOpponents);
  const isHost = useSelector(selectIsHost);
  const [selectedMode, setSelectedMode] = useState('classic');
  const [copied, setCopied] = useState(false);
  const recordedRound = useRef(null);
  const status = room?.status;

  useEffect(() => {
    dispatch(connectToRoom(route));
    return () => dispatch(disconnectFromRoom());
  }, [dispatch, route.room, route.name]);

  useEffect(() => {
    if (status !== 'playing') return undefined;
    const onKeyDown = event => {
      const input = KEY_INPUTS[event.key];
      if (!input || isFormField(event.target)) return;
      event.preventDefault();
      dispatch(sendInput(input));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch, status]);

  useEffect(() => {
    if (status !== 'finished' || !ownPlayer || recordedRound.current === room.round) return;
    recordedRound.current = room.round;
    onRoundFinished(ownPlayer.name, ownPlayer.score);
  }, [status, ownPlayer, room?.round, onRoundFinished]);

  const start = () => dispatch(startGame(selectedMode));
  const input = value => () => dispatch(sendInput(value));

  const copyInvite = () =>
    navigator.clipboard.writeText(window.location.href)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => setCopied(false));

  if (error && !room) {
    return (
      <main className="room-page room-page--centered">
        <p className="eyebrow">RED / TETRIS</p>
        <h1>Room unavailable</h1>
        <p className="error-message" role="alert">{error}</p>
        <button className="button button--quiet" onClick={onLeave}>BACK TO HOME</button>
      </main>
    );
  }

  return (
    <main className="room-page">
      <header className="room-header">
        <button className="wordmark" onClick={onLeave} aria-label="Leave room and return home">RED <span>/</span> TETRIS</button>
        <div className={`connection${connected ? ' connection--online' : ''}`}>
          <span className="connection__dot" />{connected ? 'CONNECTED' : 'CONNECTING'}
        </div>
        <button className="button button--quiet invite-button" onClick={copyInvite}>{copied ? 'LINK COPIED' : 'INVITE ↗'}</button>
      </header>
      <div className="room-title">
        <div><p className="eyebrow">ROOM / {room?.room || route.room}</p><h1>{ownPlayer?.name || route.name}<span>'s game</span></h1></div>
        <div className="room-title__tag">{room?.players.length || 0} / 8 PLAYERS</div>
      </div>

      {error && <p className="error-message room-error" role="alert">{error}</p>}
      {storageError && <p className="error-message room-error" role="alert">{storageError}</p>}

      {status === 'lobby' && (
        <section className="waiting-panel">
          <div className="waiting-panel__copy">
            <p className="eyebrow">NEXT UP</p>
            <h2>Ready when<br />you are.</h2>
            <p>{isHost ? 'Pick a mode and start the round.' : 'The host will start the round shortly.'} Solo games are ready as soon as you are.</p>
            <div className="player-list">
              {room.players.map(player => (
                <div className="player-pill" key={player.id}>
                  <span className="player-pill__dot" />{player.name}
                  {player.id === room.hostId && <small>HOST</small>}
                </div>
              ))}
            </div>
            {isHost && (
              <div className="start-controls">
                <label className="mode-select">
                  <span>GAME MODE</span>
                  <select value={selectedMode} onChange={event => setSelectedMode(event.target.value)}>
                    {MODES.map(mode => <option value={mode.value} key={mode.value}>{mode.label} — {mode.note}</option>)}
                  </select>
                </label>
                <button className="button button--primary" onClick={start}>START GAME <span aria-hidden="true">→</span></button>
              </div>
            )}
          </div>
          <div className="waiting-panel__art" aria-hidden="true">
            <div className="art-piece art-piece--one" /><div className="art-piece art-piece--two" /><div className="art-piece art-piece--three" />
            <span>STACK / PLAY / REPEAT</span>
          </div>
        </section>
      )}

      {status === 'playing' && ownPlayer && (
        <section className="play-layout">
          <div className="play-main">
            <div className="play-meta">
              <div><span className="meta-label">SCORE</span><strong>{ownPlayer.score.toLocaleString()}</strong></div>
              <div><span className="meta-label">LINES</span><strong>{ownPlayer.lines.toString().padStart(2, '0')}</strong></div>
              <div><span className="meta-label">MODE</span><strong className="mode-label">{MODES.find(mode => mode.value === room.mode)?.label}</strong></div>
            </div>
            {ownPlayer.alive
              ? <Board player={ownPlayer} mode={room.mode} />
              : <div className="board board--out"><span>TOP OUT</span></div>}
            <div className="controls-hint"><span>← → MOVE</span><span>↑ ROTATE</span><span>↓ SOFT DROP</span><span>SPACE HARD DROP</span></div>
            <div className="touch-controls" aria-label="Game controls">
              <button onClick={input('left')} aria-label="Move left">←</button>
              <button onClick={input('rotate')} aria-label="Rotate">↻</button>
              <button onClick={input('down')} aria-label="Soft drop">↓</button>
              <button onClick={input('right')} aria-label="Move right">→</button>
              <button className="touch-controls__drop" onClick={input('hardDrop')}>DROP</button>
            </div>
          </div>
          <aside className="opponent-panel">
            <div className="opponent-panel__heading"><p className="eyebrow">THE FIELD</p><h2>Opponents <span>({opponents.length})</span></h2></div>
            {opponents.length === 0
              ? <div className="empty-opponents"><span>01</span><p>Solo round.<br />Share the room link before the next round to invite rivals.</p></div>
              : opponents.map(player => (
                <div className={`opponent-card${player.alive ? '' : ' opponent-card--out'}`} key={player.id}>
                  <div className="opponent-card__top"><strong>{player.name}</strong><span>{player.alive ? `${player.score.toLocaleString()} PTS` : 'OUT'}</span></div>
                  <Spectrum player={player} />
                  <div className="opponent-card__lines">{player.lines} LINES</div>
                </div>
              ))}
            <p className="opponent-note">Clear 2+ lines to send penalty lines.<br />The last player standing wins.</p>
          </aside>
        </section>
      )}

      {status === 'finished' && (
        <section className="finished-panel">
          <p className="eyebrow">ROUND {room.round} COMPLETE</p>
          <h2>{winnerText(room, socketId)}</h2>
          {ownPlayer && <p>Your score: <strong>{ownPlayer.score.toLocaleString()}</strong> · {ownPlayer.lines} lines</p>}
          <div className="finished-panel__actions">
            {isHost && <button className="button button--primary" onClick={start}>PLAY AGAIN <span aria-hidden="true">→</span></button>}
            {!isHost && <p>Waiting for the host to start the next round.</p>}
            <button className="button button--quiet" onClick={onLeave}>LEAVE ROOM</button>
          </div>
          {scores.length > 0 && <p className="personal-best">PERSONAL BEST · {scores[0].name} / {scores[0].score.toLocaleString()}</p>}
        </section>
      )}

      <footer className="room-footer"><span>RED / TETRIS</span><span>ARROWS TO MOVE · SPACE TO DROP</span></footer>
    </main>
  );
};

export default GameRoom;
