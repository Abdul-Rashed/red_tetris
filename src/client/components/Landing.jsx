import React, { useState } from 'react';

const Landing = ({ onJoin, scores, storageError }) => {
  const [room, setRoom] = useState('red-pelicans');
  const [name, setName] = useState('');
  return (
    <main className="landing">
      <header className="brand">
        <div className="brand__mark" aria-hidden="true">R</div>
        <span>RED / TETRIS</span>
      </header>
      <section className="landing__content">
        <p className="eyebrow">MULTIPLAYER BLOCK PARTY</p>
        <h1>Stack together.<br /><span>Stay on top.</span></h1>
        <p className="intro">A classic puzzle, with a little more competition. Create a room or join your crew.</p>
        <form
          className="join-form"
          onSubmit={event => {
            event.preventDefault();
            onJoin(room, name);
          }}
        >
          <label>
            <span>YOUR NAME</span>
            <input autoComplete="nickname" maxLength={18} pattern="[\p{L}\p{N} _\-]+" value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Red Pelican" required />
          </label>
          <label>
            <span>ROOM</span>
            <input maxLength={32} pattern="[A-Za-z0-9_\-]+" value={room} onChange={event => setRoom(event.target.value)} required />
          </label>
          <button className="button button--primary" type="submit">ENTER ROOM <span aria-hidden="true">↗</span></button>
        </form>
        <p className="helper">Solo play works too — start a room and play at your own pace.</p>
        {storageError && <p className="error-message" role="alert">{storageError}</p>}
        {scores.length > 0 && (
          <aside className="leaderboard">
            <h2>PERSONAL BESTS</h2>
            {scores.map(entry => (
              <div className="leaderboard__row" key={entry.name}>
                <span>{entry.name}</span><strong>{entry.score.toLocaleString()}</strong>
              </div>
            ))}
          </aside>
        )}
      </section>
      <div className="landing__decoration landing__decoration--one" aria-hidden="true" />
      <div className="landing__decoration landing__decoration--two" aria-hidden="true" />
      <footer className="landing__footer">MADE FOR ONE MORE ROUND <span>♦</span></footer>
    </main>
  );
};

export default Landing;
