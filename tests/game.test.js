import { describe, expect, it } from 'vitest';
const Player = require('../src/server/models/Player.js');
const Piece = require('../src/server/models/Piece.js');
const { Game } = require('../src/server/models/Game.js');
const { GARBAGE, createBoard } = require('../src/shared/tetris.js');

const duo = options => {
  const game = new Game('room', options);
  game.addPlayer('p1', 'Ada');
  game.addPlayer('p2', 'Lin');
  return game;
};

describe('Player and Piece', () => {
  it('validates and resets player and piece state', () => {
    const player = new Player('p1', 'Ada');
    player.board[19][0] = 'T';
    player.score = 30;
    expect(player.spectrum[0]).toBe(1);
    player.reset();
    expect(player).toMatchObject({ score: 0, lines: 0, alive: true, sequenceIndex: 0, piece: null });
    expect(player.board).toEqual(createBoard());
    expect(new Piece('T', 2)).toMatchObject({ type: 'T', sequenceIndex: 2, x: 3, y: 0, rotation: 0 });
    expect(new Piece('I', 0)).toMatchObject({ x: 3, y: -1 });
    expect(new Piece('O', 0, 1, 2)).toMatchObject({ x: 1, y: 2 });
    expect(JSON.parse(JSON.stringify(new Piece('S', 4)))).toMatchObject({ type: 'S', sequenceIndex: 4 });
    expect(() => new Piece('X', 0)).toThrow('Unknown piece type');
  });
});

describe('Game', () => {
  it('enforces room membership rules and reassigns the host', () => {
    const game = new Game('room');
    expect(() => game.addPlayer('p1', ' Ada ')).not.toThrow();
    expect(game.players.get('p1').name).toBe('Ada');
    expect(game.hostId).toBe('p1');
    expect(game.addPlayer('p1', 'Ada')).toBe(game.players.get('p1'));
    expect(() => game.addPlayer('p2', 'ada')).toThrow('already being used');
    game.addPlayer('p2', 'Lin');
    expect(() => game.start('unknown')).toThrow('valid game mode');
    expect(game.removePlayer('p1')).toBe(true);
    expect(game.hostId).toBe('p2');
    expect(game.removePlayer('missing')).toBe(false);
    game.removePlayer('p2');
    expect(game.hostId).toBeNull();
  });

  it('refuses new players during a round but accepts them after it ends', () => {
    const game = duo();
    game.start();
    expect(() => game.addPlayer('p3', 'Sol')).toThrow('already in progress');
    game.players.get('p2').alive = false;
    game.checkGameOver();
    expect(game.status).toBe('finished');
    expect(game.addPlayer('p3', 'Sol').name).toBe('Sol');
  });

  it('gives every player the same pieces at the same coordinates', () => {
    let seed = 0.37;
    const random = () => { seed = (seed * 9301 + 49297) % 233280 / 233280; return seed; };
    const game = duo({ random });
    game.start();
    const [first, second] = [...game.players.values()];
    expect(first.piece).toEqual(second.piece);
    const firstTypes = [first.piece.type];
    for (let index = 0; index < 10; index += 1) {
      game.applyInput('p1', 'hardDrop');
      if (first.piece) firstTypes.push(first.piece.type);
    }
    const secondTypes = Array.from({ length: firstTypes.length }, (_, index) => game.nextType(index));
    expect(secondTypes).toEqual(firstTypes);
    expect(new Set(Array.from({ length: 7 }, (_, index) => game.nextType(index))).size).toBe(7);
    expect(new Set(Array.from({ length: 7 }, (_, index) => game.nextType(index + 7))).size).toBe(7);
  });

  it('supports all inputs', () => {
    const game = duo({ random: () => 0, now: () => 1000 });
    game.start('fast');
    const first = game.players.get('p1');
    const start = { ...first.piece };
    expect(game.applyInput('p1', 'left')).toBe(true);
    expect(first.piece.x).toBe(start.x - 1);
    expect(game.applyInput('p1', 'right')).toBe(true);
    expect(first.piece.x).toBe(start.x);
    expect(game.applyInput('p1', 'down')).toBe(true);
    expect(first.piece.y).toBe(start.y + 1);
    expect(first.score).toBe(1);
    expect(game.applyInput('p1', 'rotate')).toBe(true);
    expect(game.applyInput('p1', 'not-a-move')).toBe(false);
    expect(game.applyInput('unknown', 'left')).toBe(false);
    expect(game.applyInput('p1', 'hardDrop')).toBe(true);
    expect(first.score).toBeGreaterThan(1);
    expect(first.piece.sequenceIndex).toBe(1);
    expect(first.board.some(row => row.some(Boolean))).toBe(true);
  });

  it('falls at a constant speed and locks a landed piece only on the next gravity frame', () => {
    let time = 1000;
    const game = new Game('room', { now: () => time });
    game.addPlayer('p1', 'Ada');
    game.start('classic');
    const player = game.players.get('p1');
    player.piece = new Piece('O', player.sequenceIndex);
    player.piece.y = 17;
    player.lastFallAt = time;
    expect(game.tick(time + 649)).toBe(false);
    expect(game.tick(time + 650)).toBe(true);
    expect(player.piece.y).toBe(18);
    time += 650;
    // The piece is now resting on the floor: the player can still slide it.
    expect(game.tick(time + 300)).toBe(false);
    expect(game.applyInput('p1', 'left')).toBe(true);
    expect(player.piece).toMatchObject({ x: 3, y: 18 });
    expect(game.tick(time + 650)).toBe(true);
    expect(player.board[19][3]).toBe('O');
    expect(player.board[19][4]).toBe('O');
    expect(player.piece.sequenceIndex).toBe(1);
  });

  it('lets a piece slide off a ledge and keep falling before it locks', () => {
    let time = 0;
    const game = new Game('room', { now: () => time });
    game.addPlayer('p1', 'Ada');
    game.start();
    const player = game.players.get('p1');
    player.board[19] = [null, null, null, null, 'J', 'J', null, null, null, null];
    player.piece = new Piece('O', 1, 4, 17);
    player.lastFallAt = 0;
    game.applyInput('p1', 'right');
    game.applyInput('p1', 'right');
    expect(game.tick(650)).toBe(true);
    expect(player.piece.y).toBe(18);
  });

  it('clears lines, awards score and sends n - 1 indestructible lines to opponents', () => {
    const game = duo({ random: () => 0 });
    game.start();
    const player = game.players.get('p1');
    const opponent = game.players.get('p2');
    player.board[18].fill('J');
    player.board[19].fill('J');
    player.board[18][4] = null;
    player.board[18][5] = null;
    player.board[19][4] = null;
    player.board[19][5] = null;
    player.piece = new Piece('O', player.sequenceIndex, 4, 18);
    game.lock(player);
    expect(player.lines).toBe(2);
    expect(player.score).toBe(300);
    expect(opponent.board[19].every(cell => cell === GARBAGE)).toBe(true);
    expect(opponent.board[18].every(cell => cell === null)).toBe(true);
    expect(player.board[19].every(cell => cell === null)).toBe(true);
    expect(player.piece).not.toBeNull();
    expect(game.snapshot('p1')).toMatchObject({ room: 'room', viewerId: 'p1', status: 'playing', round: 1 });
  });

  it('sends no penalty for a single line', () => {
    const game = duo();
    game.start();
    const player = game.players.get('p1');
    player.board[19].fill('J');
    player.board[19][4] = null;
    player.board[19][5] = null;
    player.piece = new Piece('O', 1, 4, 18);
    game.lock(player);
    expect(player.lines).toBe(1);
    expect(game.players.get('p2').board[19].every(cell => cell === null)).toBe(true);
  });

  it('pushes a falling piece up with the penalty lines, or tops the player out', () => {
    const game = duo();
    game.start();
    const defender = game.players.get('p2');
    defender.piece = new Piece('O', 1, 4, 18);
    game.sendGarbage('p1', 2);
    expect(defender.alive).toBe(true);
    expect(defender.piece.y).toBe(16);

    defender.board[0][0] = 'T';
    game.sendGarbage('p1', 1);
    expect(defender.alive).toBe(false);
    expect(game.checkGameOver()).toBe(true);
    expect(game.snapshot().winnerId).toBe('p1');
  });

  it('ends a solo game when the only player tops out', () => {
    const solo = new Game('solo');
    solo.addPlayer('p1', 'Ada');
    solo.start();
    expect(solo.checkGameOver()).toBe(false);
    const player = solo.players.get('p1');
    expect(solo.tick(player.lastFallAt + 650)).toBe(true);
    expect(solo.status).toBe('playing');
    player.piece.y = -2;
    solo.lock(player);
    expect(player.alive).toBe(false);
    expect(solo.checkGameOver()).toBe(true);
    expect(solo.snapshot().winnerId).toBeNull();
    expect(solo.checkGameOver()).toBe(false);
    expect(solo.tick()).toBe(false);
  });

  it('ends the game when a new piece cannot enter the field', () => {
    const game = new Game('solo');
    game.addPlayer('p1', 'Ada');
    game.start();
    const player = game.players.get('p1');
    player.board[0].fill('Z');
    game.spawn(player);
    expect(player.alive).toBe(false);
    expect(game.checkGameOver()).toBe(true);
  });

  it('declares the last player standing the winner when others leave', () => {
    const game = duo();
    game.start();
    game.removePlayer('p1');
    expect(game.status).toBe('finished');
    expect(game.winnerId).toBe('p2');
    expect(game.hostId).toBe('p2');
  });

  it('rejects empty starts, enforces room capacity, and resets completed rounds', () => {
    const game = new Game('room');
    expect(() => game.start()).toThrow('At least one player');
    for (let index = 0; index < 8; index += 1) game.addPlayer(`p${index}`, `Player ${index}`);
    expect(() => game.addPlayer('p8', 'Player 8')).toThrow('room is full');
    game.start();
    game.players.forEach((player, id) => {
      player.alive = id === 'p0';
    });
    game.checkGameOver();
    expect(game.status).toBe('finished');
    expect(game.winnerId).toBe('p0');
    expect(game.start('invisible').round).toBe(2);
    expect(game.status).toBe('playing');
    expect([...game.players.values()].every(player => player.alive && player.score === 0)).toBe(true);
  });
});
