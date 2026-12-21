import { createSelector, createSlice } from '@reduxjs/toolkit';

// Socket intents: these actions are only interpreted by the socket
// middleware, which is the single place the client talks to socket.io.
export const SOCKET_CONNECT = 'socket/connect';
export const SOCKET_DISCONNECT = 'socket/disconnect';
export const GAME_START = 'socket/startGame';
export const PLAYER_INPUT = 'socket/input';

export const connectToRoom = route => ({ type: SOCKET_CONNECT, payload: route });
export const disconnectFromRoom = () => ({ type: SOCKET_DISCONNECT });
export const startGame = mode => ({ type: GAME_START, payload: { mode } });
export const sendInput = input => ({ type: PLAYER_INPUT, payload: input });

export const initialState = Object.freeze({
  connected: false,
  socketId: null,
  room: null,
  error: ''
});

const gameSlice = createSlice({
  name: 'game',
  initialState,
  reducers: {
    connected: (state, action) => ({ ...state, connected: true, socketId: action.payload }),
    disconnected: state => ({ ...state, connected: false }),
    connectionFailed: (state, action) => ({ ...state, connected: false, error: action.payload }),
    roomStateReceived: (state, action) => ({ ...state, room: action.payload }),
    requestSucceeded: (state, action) => ({ ...state, room: action.payload, error: '' }),
    requestFailed: (state, action) => ({ ...state, error: action.payload }),
    reset: () => initialState
  }
});

export const {
  connected,
  disconnected,
  connectionFailed,
  roomStateReceived,
  requestSucceeded,
  requestFailed,
  reset
} = gameSlice.actions;

export default gameSlice.reducer;

// Selectors (pure derivations of the store state).
export const selectGame = state => state.game;
export const selectOwnPlayer = ({ game }) =>
  game.room?.players.find(player => player.id === game.socketId) || null;
const NO_PLAYERS = Object.freeze([]);
export const selectOpponents = createSelector(
  [state => state.game.room, state => state.game.socketId],
  (room, socketId) => (room ? room.players.filter(player => player.id !== socketId) : NO_PLAYERS)
);
export const selectIsHost = ({ game }) =>
  Boolean(game.room && game.socketId && game.room.hostId === game.socketId);
