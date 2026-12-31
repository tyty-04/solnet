import { describe, expect, it } from 'vitest';
import { LocalUniverse, SAVE_KEY, type KeyValueStore } from './LocalUniverse';

const START = Date.parse('2027-01-01T12:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/** A fake wall clock the test moves by hand. */
function fakeNow(start = 1_000_000) {
  let t = start;
  const now = () => t;
  now.advance = (ms: number) => (t += ms);
  return now;
}

function newGame(scale = 60, store: KeyValueStore | null = memoryStore(), now = fakeNow()) {
  const game = LocalUniverse.create(
    { player: { name: 'Tester', home: 'earth' }, seed: 7, startTime: START, scale, historyMs: 0 },
    now,
    store,
  );
  return { game, now, store };
}

describe('LocalUniverse', () => {
  it('starts with a day of history in the rooms', () => {
    const game = LocalUniverse.create({ player: { name: 'Tester', home: 'earth' }, seed: 7, startTime: START }, fakeNow());
    game.tick();
    expect(game.time).toBe(START);
    expect(game.room('earth').length).toBeGreaterThan(3);
    expect(game.room('earth').every((m) => m.visibleAt.earth! <= START)).toBe(true);
    expect(game.unread('earth')).toBe(0);
  });

  it('runs simulation time at the chosen scale', () => {
    const { game, now } = newGame(60);
    now.advance(1_000);
    game.tick();
    expect(game.time).toBe(START + MINUTE);
  });

  it('shows a reply from Mars only after the round trip', () => {
    const { game, now } = newGame(3600);
    const msg = game.send('mars', 'Anyone around?');
    const roundTrip = 2 * (msg.visibleAt.mars! - msg.sentAt);

    now.advance(1_000); // one simulated hour
    game.tick();
    const reply = game.room('mars').find((m) => m.replyTo === msg.id);
    expect(reply).toBeDefined();
    const arrivesAt = reply!.visibleAt.earth!;
    expect(arrivesAt - msg.sentAt).toBeGreaterThan(roundTrip - 1_000);

    // The same game, stopped one simulated second before the reply reaches Earth, doesn't show it.
    const twin = newGame(3600);
    twin.game.send('mars', 'Anyone around?');
    twin.now.advance((arrivesAt - 1_000 - START) / 3600);
    twin.game.tick();
    expect(twin.game.room('mars').some((m) => m.replyTo === msg.id)).toBe(false);
  });

  it('changes scale without jumping time', () => {
    const { game, now } = newGame(60);
    now.advance(10_000);
    game.setScale(3600);
    const at = game.time;
    expect(at).toBe(START + 10 * MINUTE);
    now.advance(1_000);
    game.tick();
    expect(game.time).toBe(at + HOUR);
  });

  it('stops time while suspended and keeps the chosen scale', () => {
    const { game, now } = newGame(60);
    game.suspend();
    const at = game.time;
    now.advance(60_000);
    game.tick();
    expect(game.time).toBe(at);
    expect(game.scale).toBe(60);

    game.resume();
    now.advance(1_000);
    game.tick();
    expect(game.time).toBe(at + MINUTE);
  });

  it('saves and restores the game; time does not pass while closed', () => {
    const store = memoryStore();
    const now = fakeNow();
    const { game } = newGame(600, store, now);
    game.send('earth', 'Hello Earth');
    now.advance(30_000);
    game.tick();
    game.save();
    const savedAt = game.time;
    const count = game.room('earth').length;

    now.advance(24 * HOUR); // closed for a day
    const restored = LocalUniverse.load(store, now)!;
    restored.tick();
    expect(restored.time).toBe(savedAt);
    expect(restored.scale).toBe(600);
    expect(restored.room('earth')).toHaveLength(count);
    expect(restored.player).toEqual({ name: 'Tester', home: 'earth' });
  });

  it('returns null for a missing or unreadable save', () => {
    const store = memoryStore();
    expect(LocalUniverse.load(store)).toBeNull();
    store.setItem(SAVE_KEY, '{not json');
    expect(LocalUniverse.load(store)).toBeNull();
  });

  it('counts unread messages and clears them when read', () => {
    const { game, now } = newGame(3600);
    game.send('earth', 'Morning, mission control!');
    now.advance(2_000);
    game.tick();
    expect(game.unread('earth')).toBeGreaterThan(0);
    game.markRead('earth');
    expect(game.unread('earth')).toBe(0);
  });

  it('notifies subscribers when the player can see something new', () => {
    const { game, now } = newGame(3600);
    let calls = 0;
    game.subscribe(() => calls++);
    game.send('mars', 'Ping');
    expect(calls).toBeGreaterThan(0);
    const before = calls;
    now.advance(2_000);
    game.tick();
    expect(calls).toBeGreaterThan(before);
  });
});
