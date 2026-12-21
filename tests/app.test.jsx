import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import App, { AppRoutes } from '../src/client/App.jsx';
import Board, { getBoardCells } from '../src/client/components/Board.jsx';
import Spectrum from '../src/client/components/Spectrum.jsx';
import createAppStore from '../src/client/store/index.js';
import reducer, {
  connectToRoom,
  disconnectFromRoom,
  initialState,
  selectIsHost,
  sendInput,
  startGame
} from '../src/client/store/gameSlice.js';
import { isValidRoute, roomFromHash, roomFromPath, routeToPath } from '../src/client/routing.js';
import { mergeScore, readScores, saveScore } from '../src/client/scores.js';
import { createBoard } from '../src/shared/tetris.js';

const makePlayer = (id, name) => ({
  id,
  name,
  alive: true,
  score: 0,
  lines: 0,
  board: createBoard(),
  spectrum: Array(10).fill(0),
  piece: null,
  sequenceIndex: 1
});

const roomState = (status = 'lobby', mode = 'classic') => ({
  room: 'arena',
  status,
  hostId: 'p1',
  viewerId: null,
  mode,
  winnerId: null,
  round: 1,
  players: [makePlayer('p1', 'Ada'), makePlayer('p2', 'Lin')]
});

// A fake socket.io client: records emits and lets tests fire server events.
const createFakeSocket = (id = 'p1', replies = {}) => {
  const handlers = {};
  return {
    id,
    handlers,
    on: vi.fn((event, callback) => { handlers[event] = callback; }),
    emit: vi.fn((event, payload, callback) => {
      const reply = replies[event];
      if (reply && callback) callback(typeof reply === 'function' ? reply(payload) : reply);
    }),
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
    fire: (event, payload) => act(() => handlers[event]?.(payload))
  };
};

const defaultReplies = {
  'room:join': { ok: true, state: roomState() },
  'game:start': payload => ({ ok: true, state: roomState('playing', payload.mode) })
};

let socket;
let store;

const LocationProbe = () => <div data-testid="location">{useLocation().pathname}</div>;

const renderApp = (entry = '/') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[entry]}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>
    </Provider>
  );

beforeEach(() => {
  socket = createFakeSocket('p1', defaultReplies);
  store = createAppStore(() => socket);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('routing helpers', () => {
  it('parses /room/player paths', () => {
    expect(roomFromPath('/red-room/Ada%20Lovelace')).toEqual({ room: 'red-room', name: 'Ada Lovelace' });
    expect(roomFromPath('/')).toBeNull();
    expect(roomFromPath('/only-room')).toBeNull();
    expect(roomFromPath('/a/b/c')).toBeNull();
    expect(roomFromPath('/room/%E0%A4%A')).toBeNull();
  });

  it('parses hash-based #room[player] URLs', () => {
    expect(roomFromHash('#arena[Ada]')).toEqual({ room: 'arena', name: 'Ada' });
    expect(roomFromHash('arena[Ada%20L]')).toEqual({ room: 'arena', name: 'Ada L' });
    expect(roomFromHash('#arena')).toBeNull();
    expect(roomFromHash('#arena[ ]')).toBeNull();
    expect(roomFromHash('')).toBeNull();
    expect(roomFromHash(undefined)).toBeNull();
  });

  it('builds and validates routes', () => {
    expect(routeToPath({ room: 'arena', name: 'Ada L' })).toBe('/arena/Ada%20L');
    expect(isValidRoute({ room: 'arena', name: 'Ada' })).toBe(true);
    expect(isValidRoute({ room: 'bad room', name: 'Ada' })).toBe(false);
    expect(isValidRoute({ room: 'arena', name: 'A'.repeat(19) })).toBe(false);
    expect(isValidRoute(null)).toBe(false);
  });
});

describe('personal bests', () => {
  it('merges, persists and validates scores', () => {
    expect(readScores()).toEqual([]);
    expect(mergeScore([{ name: 'Ada', score: 50 }], 'ada', 10)).toEqual([{ name: 'ada', score: 50 }]);
    expect(saveScore('Ada', 120)).toEqual([{ name: 'Ada', score: 120 }]);
    saveScore('Lin', 300);
    expect(readScores().map(entry => entry.name)).toEqual(['Lin', 'Ada']);
    window.localStorage.setItem('red-tetris-scores', JSON.stringify([{ name: 'X', score: 'bad' }, null]));
    expect(readScores()).toEqual([]);
    window.localStorage.setItem('red-tetris-scores', '{}');
    expect(() => readScores()).toThrow('valid format');
  });
});

describe('redux store', () => {
  it('reduces socket events into state', () => {
    expect(reducer(undefined, { type: '@@init' })).toEqual(initialState);
    expect(reducer(initialState, disconnectFromRoom())).toEqual(initialState);
    expect(selectIsHost({ game: initialState })).toBe(false);
  });

  it('keeps all socket.io traffic inside the middleware', () => {
    store.dispatch(connectToRoom({ room: 'arena', name: 'Ada' }));
    socket.fire('connect');
    expect(socket.emit).toHaveBeenCalledWith('room:join', { room: 'arena', name: 'Ada' }, expect.any(Function));
    expect(store.getState().game).toMatchObject({ connected: true, socketId: 'p1', room: { status: 'lobby' } });

    store.dispatch(sendInput('left'));
    expect(socket.emit).not.toHaveBeenCalledWith('player:input', 'left');

    store.dispatch(startGame('fast'));
    expect(socket.emit).toHaveBeenCalledWith('game:start', { mode: 'fast' }, expect.any(Function));
    expect(store.getState().game.room.status).toBe('playing');
    store.dispatch(sendInput('left'));
    expect(socket.emit).toHaveBeenCalledWith('player:input', 'left');

    socket.fire('room:state', roomState('finished'));
    expect(store.getState().game.room.status).toBe('finished');
    socket.fire('disconnect');
    expect(store.getState().game.connected).toBe(false);
    socket.fire('connect_error');
    expect(store.getState().game.error).toContain('Could not connect');

    store.dispatch(disconnectFromRoom());
    expect(socket.disconnect).toHaveBeenCalled();
    expect(store.getState().game).toEqual(initialState);
  });

  it('reports failed joins and starts', () => {
    socket = createFakeSocket('p1', {
      'room:join': { ok: false, error: 'This game is already in progress.' },
      'game:start': {}
    });
    store = createAppStore(() => socket);
    store.dispatch(connectToRoom({ room: 'arena', name: 'Ada' }));
    socket.fire('connect');
    expect(store.getState().game.error).toBe('This game is already in progress.');
    store.dispatch(startGame('classic'));
    expect(store.getState().game.error).toBe('Could not start the game.');
    socket = createFakeSocket('p1', { 'room:join': {} });
    store.dispatch(connectToRoom({ room: 'arena', name: 'Ada' }));
    socket.fire('connect');
    expect(store.getState().game.error).toBe('Could not join the room.');
  });
});

describe('client application', () => {
  it('renders the default app with a browser router', () => {
    render(<Provider store={store}><App /></Provider>);
    expect(screen.getByRole('button', { name: /ENTER ROOM/ })).toBeTruthy();
  });

  it('joins a room from the landing form', () => {
    renderApp('/');
    fireEvent.change(screen.getByPlaceholderText('e.g. Red Pelican'), { target: { value: ' Ada ' } });
    fireEvent.change(screen.getByDisplayValue('red-pelicans'), { target: { value: 'arena' } });
    fireEvent.click(screen.getByRole('button', { name: /ENTER ROOM/ }));
    expect(screen.getByTestId('location').textContent).toBe('/arena/Ada');
  });

  it('ignores invalid landing submissions', () => {
    renderApp('/');
    fireEvent.change(screen.getByDisplayValue('red-pelicans'), { target: { value: 'bad room' } });
    fireEvent.submit(screen.getByRole('button', { name: /ENTER ROOM/ }).closest('form'));
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('redirects hash-based URLs to the room', () => {
    renderApp('/#arena[Ada]');
    expect(screen.getByTestId('location').textContent).toBe('/arena/Ada');
  });

  it('rejects invalid room URLs and unknown paths', () => {
    renderApp('/bad%20room/Ada');
    expect(screen.getByText('Room unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'BACK TO HOME' }));
    expect(screen.getByTestId('location').textContent).toBe('/');
    cleanup();
    renderApp('/a/b/c');
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('shows the lobby, lets the host start, plays, and records the result', () => {
    renderApp('/arena/Ada');
    socket.fire('connect');
    expect(screen.getByText('CONNECTED')).toBeTruthy();
    expect(screen.getByText('HOST')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'invisible' } });
    fireEvent.click(screen.getByRole('button', { name: /START GAME/ }));
    expect(socket.emit).toHaveBeenCalledWith('game:start', { mode: 'invisible' }, expect.any(Function));
    expect(screen.getByRole('img', { name: /Ada's 10 by 20/ })).toBeTruthy();
    expect(screen.getByText('Lin')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: 'a' });
    ['left', 'right', 'rotate', 'down', 'hardDrop'].forEach(input =>
      expect(socket.emit).toHaveBeenCalledWith('player:input', input)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Move left' }));
    fireEvent.click(screen.getByRole('button', { name: 'DROP' }));

    const updated = roomState('playing', 'invisible');
    updated.players[1].spectrum = [3, 0, 0, 0, 0, 0, 0, 0, 0, 1];
    updated.players[1].alive = false;
    socket.fire('room:state', updated);
    expect(screen.getByText('OUT')).toBeTruthy();

    const finished = roomState('finished');
    finished.winnerId = 'p1';
    finished.players[0].score = 450;
    socket.fire('room:state', finished);
    expect(screen.getByText('You win.')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('red-tetris-scores'))).toEqual([{ name: 'Ada', score: 450 }]);
    expect(screen.getByText(/PERSONAL BEST/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /PLAY AGAIN/ }));
    expect(socket.emit).toHaveBeenLastCalledWith('game:start', { mode: 'invisible' }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'Leave room and return home' }));
    expect(screen.getByTestId('location').textContent).toBe('/');
    expect(socket.disconnect).toHaveBeenCalled();
  });

  it('shows guests a waiting message and the winner name', () => {
    socket = createFakeSocket('p2', defaultReplies);
    store = createAppStore(() => socket);
    renderApp('/arena/Lin');
    socket.fire('connect');
    expect(screen.getByText(/The host will start the round shortly/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /START GAME/ })).toBeNull();
    const finished = roomState('finished');
    finished.winnerId = 'p1';
    socket.fire('room:state', finished);
    expect(screen.getByText('Ada wins.')).toBeTruthy();
    expect(screen.getByText('Waiting for the host to start the next round.')).toBeTruthy();
    socket.fire('room:state', { ...finished, winnerId: 'gone', round: 2 });
    expect(screen.getByText('A rival wins.')).toBeTruthy();
    socket.fire('room:state', { ...finished, winnerId: null, round: 3 });
    expect(screen.getByText('Nice run.')).toBeTruthy();
  });

  it('shows a solo round and a topped-out board', () => {
    const solo = { ...roomState('playing'), players: [{ ...makePlayer('p1', 'Ada'), alive: false }] };
    renderApp('/arena/Ada');
    socket.fire('connect');
    socket.fire('room:state', solo);
    expect(screen.getByText('TOP OUT')).toBeTruthy();
    expect(screen.getByText(/Solo round/)).toBeTruthy();
  });

  it('shows a join error with a way back home', () => {
    socket = createFakeSocket('p1', { 'room:join': { ok: false, error: 'This game is already in progress.' } });
    store = createAppStore(() => socket);
    renderApp('/arena/Ada');
    socket.fire('connect');
    expect(screen.getByRole('alert').textContent).toBe('This game is already in progress.');
    fireEvent.click(screen.getByRole('button', { name: 'BACK TO HOME' }));
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('copies the invite link', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderApp('/arena/Ada');
    socket.fire('connect');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /INVITE/ })));
    expect(writeText).toHaveBeenCalled();
    expect(screen.getByText('LINK COPIED')).toBeTruthy();
    writeText.mockImplementation(() => Promise.reject(new Error('denied')));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /LINK COPIED|INVITE/ })));
  });

  it('shows saved personal bests and storage errors', () => {
    window.localStorage.setItem('red-tetris-scores', JSON.stringify([{ name: 'Ada', score: 900 }]));
    renderApp('/');
    expect(screen.getByText('PERSONAL BESTS')).toBeTruthy();
    cleanup();
    window.localStorage.setItem('red-tetris-scores', '{}');
    renderApp('/arena/Ada');
    socket.fire('connect');
    const finished = roomState('finished');
    socket.fire('room:state', finished);
    expect(screen.getByText(/Your score could not be saved/)).toBeTruthy();
  });
});

describe('board and spectrum rendering', () => {
  it('composes fixed and falling blocks without mutating the board', () => {
    const player = {
      name: 'Ada',
      board: createBoard(),
      piece: { type: 'O', x: 3, y: 2, matrix: [[1, 1], [1, 1]] }
    };
    player.board[19][0] = 'garbage';
    const cells = getBoardCells(player);
    expect(cells[2][3]).toBe('O');
    expect(cells[3][4]).toBe('O');
    expect(cells[19][0]).toBe('garbage');
    expect(player.board[2][3]).toBeNull();
    const { container } = render(<Board player={player} mode="invisible" />);
    expect(screen.getByRole('img', { name: /Ada's 10 by 20/ })).toBeTruthy();
    expect(container.querySelectorAll('.cell')).toHaveLength(200);
    expect(container.querySelectorAll('.cell--garbage')).toHaveLength(1);
    expect(container.querySelector('table, canvas, svg')).toBeNull();
  });

  it('renders one bar per column', () => {
    const { container } = render(<Spectrum player={{ name: 'Lin', spectrum: [20, 10, 0, 0, 0, 0, 0, 0, 0, 1] }} />);
    const bars = container.querySelectorAll('.spectrum__bar');
    expect(bars).toHaveLength(10);
    expect(bars[0].style.height).toBe('100%');
    expect(bars[1].style.height).toBe('50%');
  });
});
