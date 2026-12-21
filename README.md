# Red Tetris

A browser-based, networked multiplayer Tetris game written entirely in
JavaScript: a Node.js / Express / Socket.IO server and a React + Redux
single-page client.

## Requirements

- Node.js 20.19+, 22.12+, or 24+
- npm

If `node -v` shows an older version, or Node is missing, it can be installed
without admin rights with [nvm](https://github.com/nvm-sh/nvm) (Linux/macOS):

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.nvm/nvm.sh
nvm install 22
```

## Run

```sh
npm install
npm start          # builds public/bundle.js + bundle.css, then serves on port 3000
```

Set `PORT` in the environment (or in a git-ignored `.env` loaded by your shell)
to use another port. The server listens on every network interface so other
machines can join. Set `BIND_HOST=127.0.0.1` to play on this computer only.

Join a game with either URL style:

- `http://<host>:<port>/<room>/<player_name>`
- `http://<host>:<port>/#<room>[<player_name>]` (redirects to the form above)

or open `http://<host>:<port>/` and use the form. The first player in a room is
the host and is the only one who can start (or restart) the round. If the host
leaves, the next player becomes host. Nobody can join while a round is in
progress; new players can join between rounds. A room can be played solo, and
any number of rooms can run at the same time.

### Controls

| Key | Action |
| --- | --- |
| ← / → | Move horizontally |
| ↑ | Rotate (clockwise, standard rotation system with wall kicks) |
| ↓ | Soft drop |
| Space | Hard drop (locks immediately) |

Pieces fall at a constant speed. A piece that lands on the pile can still be
moved until the next gravity frame, and then it locks. Clearing `n` lines sends
`n - 1` indestructible penalty lines to the bottom of every living opponent's
field. The last player standing wins. A solo round ends when a new piece can
no longer enter the field.

## Tests

```sh
npm run coverage   # same as `npm test`: vitest + v8 coverage
```

Thresholds are enforced in `vitest.config.mjs`: 70% of statements, functions,
and lines, and 50% of branches.

`scripts/vitest.js` only launches Vitest from the project root. On Windows it
also normalises a lower-case drive letter (`c:\`), which otherwise makes Vitest
load itself twice.

## Architecture

```
src/shared/tetris.js        pure functions: board, pieces, rotation, collisions,
                            line clears, penalty lines, spectrum
src/server/models/          object-oriented server: Game, Player, Piece classes
src/server/index.js         Express (index.html, bundle.js, static assets) + Socket.IO
src/client/store/           Redux store; socketMiddleware.js is the ONLY module
                            that uses socket.io-client
src/client/components/      React function components (no `this`, no DOM access)
src/client/routing.js       pure URL helpers; React Router (BrowserRouter) in App.jsx
```

Constraints from the subject: the client never uses `this`. The game logic is
made of pure functions. Layouts use CSS grid and flexbox only, with no
`<table>`, canvas, SVG, or DOM-manipulation library.

### Responsibilities

The **server** is authoritative. It manages rooms, players, and the host. It
generates a shared 7-bag piece sequence per round, so every player receives the
same pieces at the same spawn coordinates, even at different times. It runs
gravity and validates every move. It handles locking, line clears, penalty
lines, spectrums, and game-over/winner detection.

The **client** sends intents (join, start, inputs) and renders the snapshots it
receives. It never decides whether a move is valid.

### Network protocol (Socket.IO)

| Direction | Event | Payload | Ack |
| --- | --- | --- | --- |
| client → server | `room:join` | `{ room, name }` | `{ ok, state }` or `{ ok: false, error }` |
| client → server | `game:start` | `{ mode: "classic" \| "fast" \| "invisible" }` (host only) | `{ ok, state }` or `{ ok: false, error }` |
| client → server | `player:input` | `"left" \| "right" \| "rotate" \| "down" \| "hardDrop"` | `{ ok }` |
| server → room | `room:state` | `{ room, status, hostId, mode, winnerId, round, players[] }` | none |

`status` is `lobby`, `playing`, or `finished`. Each player entry has `id`,
`name`, `alive`, `score`, `lines`, `board`, `spectrum` (the height of each
column), `piece`, and `sequenceIndex`. The server broadcasts `room:state` after
every change: joins, leaves, inputs, and gravity frames.

## Bonus

- Scoring system (line clears, soft and hard drops), with personal bests kept
  in the browser's `localStorage`
- Game modes: **Fast** (higher gravity) and **Invisible** (the locked pile is
  hidden)
- On-screen touch controls

No data is persisted on the server.
