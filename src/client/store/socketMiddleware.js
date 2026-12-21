import { io } from 'socket.io-client';
import {
  GAME_START,
  PLAYER_INPUT,
  SOCKET_CONNECT,
  SOCKET_DISCONNECT,
  connected,
  connectionFailed,
  disconnected,
  requestFailed,
  requestSucceeded,
  reset,
  roomStateReceived
} from './gameSlice.js';

// Redux middleware encapsulating every socket.io interaction.
// Components only dispatch plain actions; the middleware alone owns the socket.
const createSocketMiddleware = (createSocket = io) => store => {
  const session = { socket: null };

  const close = () => {
    if (!session.socket) return;
    session.socket.removeAllListeners();
    session.socket.disconnect();
    session.socket = null;
  };

  const open = route => {
    close();
    const socket = createSocket();
    session.socket = socket;
    socket.on('connect', () => {
      store.dispatch(connected(socket.id));
      socket.emit('room:join', route, result => {
        if (result?.ok) store.dispatch(requestSucceeded(result.state));
        else store.dispatch(requestFailed(result?.error || 'Could not join the room.'));
      });
    });
    socket.on('room:state', state => store.dispatch(roomStateReceived(state)));
    socket.on('disconnect', () => store.dispatch(disconnected()));
    socket.on('connect_error', () =>
      store.dispatch(connectionFailed('Could not connect to the game server. Check your connection and try again.'))
    );
  };

  return next => action => {
    switch (action.type) {
      case SOCKET_CONNECT:
        open(action.payload);
        return next(action);
      case SOCKET_DISCONNECT:
        close();
        return next(reset());
      case GAME_START:
        session.socket?.emit('game:start', action.payload, result => {
          if (result?.ok) store.dispatch(requestSucceeded(result.state));
          else store.dispatch(requestFailed(result?.error || 'Could not start the game.'));
        });
        return next(action);
      case PLAYER_INPUT:
        if (store.getState().game.room?.status === 'playing') {
          session.socket?.emit('player:input', action.payload);
        }
        return next(action);
      default:
        return next(action);
    }
  };
};

export default createSocketMiddleware;
