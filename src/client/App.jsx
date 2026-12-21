import React, { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import GameRoom from './components/GameRoom.jsx';
import Landing from './components/Landing.jsx';
import { isValidRoute, roomFromHash, routeToPath } from './routing.js';
import { readScores, saveScore } from './scores.js';

const loadScores = () => {
  try {
    return readScores();
  } catch {
    return [];
  }
};

const InvalidRoom = ({ onLeave }) => (
  <main className="room-page room-page--centered">
    <p className="eyebrow">RED / TETRIS</p>
    <h1>Room unavailable</h1>
    <p className="error-message" role="alert">
      Use a room name (1–32 letters, numbers, _ or -) and a player name (1–18 characters).
    </p>
    <button className="button button--quiet" onClick={onLeave}>BACK TO HOME</button>
  </main>
);

const HomePage = ({ scores, storageError }) => {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const hashRoute = roomFromHash(hash);
  if (hashRoute) return <Navigate to={routeToPath(hashRoute)} replace />;
  const join = (room, name) => {
    const route = { room: room.trim(), name: name.trim() };
    if (isValidRoute(route)) navigate(routeToPath(route));
  };
  return <Landing onJoin={join} scores={scores} storageError={storageError} />;
};

const RoomPage = props => {
  const navigate = useNavigate();
  const { room, player } = useParams();
  const route = { room, name: player.trim() };
  const leave = () => navigate('/');
  if (!isValidRoute(route)) return <InvalidRoom onLeave={leave} />;
  return <GameRoom key={`${route.room}/${route.name}`} route={route} onLeave={leave} {...props} />;
};

export const AppRoutes = () => {
  const [scores, setScores] = useState(loadScores);
  const [storageError, setStorageError] = useState('');

  const onRoundFinished = useCallback((name, score) => {
    try {
      setScores(saveScore(name, score));
    } catch (saveError) {
      setStorageError(`Your score could not be saved: ${saveError.message}`);
    }
  }, []);

  return (
    <Routes>
      <Route path="/" element={<HomePage scores={scores} storageError={storageError} />} />
      <Route
        path="/:room/:player"
        element={<RoomPage scores={scores} storageError={storageError} onRoundFinished={onRoundFinished} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

const App = () => (
  <BrowserRouter>
    <AppRoutes />
  </BrowserRouter>
);

export default App;
