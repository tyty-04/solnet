import {
  INHABITABLE_BODY_IDS,
  createClock,
  simNow,
  withScale,
  type BodyId,
  type ClockState,
  type SimTime,
} from '@solnet/core';
import { Universe, isAwake, type ChatMessage, type Player, type Resident, type UniverseState } from '@solnet/engine';

/** Where the game is saved in local storage. */
export const SAVE_KEY = 'solnet:save:v1';

/** The parts of the Web Storage API the game uses (so tests can pass a fake). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SavedGame {
  version: 1;
  universe: UniverseState;
  /** Simulation time when saved. Time doesn't pass while the game is closed. */
  simTime: SimTime;
  scale: number;
  /** Per room: the arrival time (at the player's home) of the last message the player has seen. */
  lastRead: Partial<Record<BodyId, SimTime>>;
}

export interface NewGameOptions {
  player: Player;
  seed?: number;
  /** When the player arrives; defaults to the current real date. */
  startTime?: SimTime;
  scale?: number;
  /** How much history to simulate before the player arrives, so rooms aren't empty. */
  historyMs?: number;
}

/** By default a new universe has been running for a day before the player arrives. */
export const DEFAULT_HISTORY_MS = 24 * 60 * 60 * 1000;

type Listener = () => void;

/**
 * The game as the UI sees it: the engine universe, the simulation clock, saving
 * and unread counts. No DOM or React here; the UI calls `tick()` every frame.
 * This is the v1 `LocalUniverse` from docs/PLAN.md §3.3.
 */
export class LocalUniverse {
  private clock: ClockState;
  /** Scale to restore after `resume()`; set while suspended. */
  private suspendedScale: number | null = null;
  private frameTime: SimTime;
  private lastRead: Partial<Record<BodyId, SimTime>>;
  private readonly listeners = new Set<Listener>();
  private readonly frameListeners = new Set<Listener>();
  private discarded = false;
  /** Bumped whenever what the player can see changes. */
  version = 0;

  private constructor(
    private readonly universe: Universe,
    simTime: SimTime,
    scale: number,
    lastRead: Partial<Record<BodyId, SimTime>>,
    private readonly now: () => number,
    private readonly store: KeyValueStore | null,
  ) {
    this.clock = createClock(simTime, now(), scale);
    this.frameTime = simTime;
    this.lastRead = { ...lastRead };
    universe.subscribe((event) => {
      const forPlayer =
        (event.type === 'arrived' && event.location === this.player.home) ||
        (event.type === 'sent' && event.message.authorKind === 'player');
      if (forPlayer) this.changed();
    });
  }

  static create(options: NewGameOptions, now: () => number = Date.now, store: KeyValueStore | null = null) {
    const startTime = options.startTime ?? now();
    const universe = Universe.create({
      seed: options.seed ?? randomSeed(),
      startTime: startTime - (options.historyMs ?? DEFAULT_HISTORY_MS),
      player: options.player,
    });
    universe.advanceTo(startTime);
    const game = new LocalUniverse(universe, startTime, options.scale ?? 1, {}, now, store);
    // History from before the player arrived doesn't count as unread.
    for (const room of INHABITABLE_BODY_IDS) game.markRead(room);
    game.save();
    return game;
  }

  /** The saved game, or null if there is none or it can't be read. */
  static load(store: KeyValueStore, now: () => number = Date.now): LocalUniverse | null {
    let saved: SavedGame;
    try {
      const raw = store.getItem(SAVE_KEY);
      if (!raw) return null;
      saved = JSON.parse(raw) as SavedGame;
      if (saved.version !== 1) return null;
      const universe = Universe.load(saved.universe);
      return new LocalUniverse(universe, saved.simTime, saved.scale, saved.lastRead ?? {}, now, store);
    } catch {
      return null;
    }
  }

  get player(): Player {
    return this.universe.player;
  }

  /** The simulation time of the last `tick()`. Stable between frames. */
  get time(): SimTime {
    return this.frameTime;
  }

  /** The chosen time scale (0 = paused), even while suspended. */
  get scale(): number {
    return this.suspendedScale ?? this.clock.scale;
  }

  /** Advance the universe to the current simulation time. Call once per frame. */
  tick(): void {
    this.frameTime = simNow(this.clock, this.now());
    this.universe.advanceTo(this.frameTime);
    for (const listener of this.frameListeners) listener();
  }

  setScale(scale: number): void {
    if (this.suspendedScale !== null) {
      this.suspendedScale = scale;
    } else {
      this.tick();
      this.clock = withScale(this.clock, scale, this.now());
    }
    this.changed();
  }

  /** Stop time, e.g. while the page is hidden, without changing the chosen scale. */
  suspend(): void {
    if (this.suspendedScale !== null) return;
    this.tick();
    this.suspendedScale = this.clock.scale;
    this.clock = withScale(this.clock, 0, this.now());
  }

  resume(): void {
    if (this.suspendedScale === null) return;
    this.clock = withScale(this.clock, this.suspendedScale, this.now());
    this.suspendedScale = null;
  }

  send(room: BodyId, text: string): ChatMessage {
    this.tick();
    const message = this.universe.send(room, text);
    this.save();
    return message;
  }

  /** Messages in a room that have reached the player, in the order they arrived. */
  room(room: BodyId): ChatMessage[] {
    return this.universe.room(room, this.player.home, this.frameTime).visible;
  }

  /** Messages in a room that arrived after the player last read it, not counting their own. */
  unread(room: BodyId): number {
    const since = this.lastRead[room] ?? -Infinity;
    const home = this.player.home;
    return this.room(room).filter((m) => m.authorKind !== 'player' && m.visibleAt[home]! > since).length;
  }

  markRead(room: BodyId): void {
    const latest = this.room(room).at(-1)?.visibleAt[this.player.home];
    if (latest === undefined || latest === this.lastRead[room]) return;
    this.lastRead[room] = latest;
    this.changed();
  }

  residentsAt(location: BodyId): { resident: Resident; awake: boolean }[] {
    return this.universe.residentList
      .filter((r) => r.location === location)
      .map((resident) => ({ resident, awake: isAwake(resident, this.frameTime) }));
  }

  /** Messages that haven't yet reached every location, as of the last tick. For the map. */
  inFlight(): ChatMessage[] {
    return this.universe.inFlight(this.frameTime);
  }

  getMessage(id: string): ChatMessage | undefined {
    return this.universe.getMessage(id);
  }

  /** Delete the save and stop saving, e.g. when starting a new universe. */
  discard(): void {
    this.discarded = true;
    this.store?.removeItem(SAVE_KEY);
  }

  save(): void {
    if (!this.store || this.discarded) return;
    const saved: SavedGame = {
      version: 1,
      universe: this.universe.serialize(),
      simTime: simNow(this.clock, this.now()),
      scale: this.scale,
      lastRead: this.lastRead,
    };
    try {
      this.store.setItem(SAVE_KEY, JSON.stringify(saved));
    } catch {
      // Storage full or unavailable: keep playing without saving.
    }
  }

  /** Subscribe to changes in what the player can see (for React's useSyncExternalStore). */
  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Subscribe to every tick. */
  subscribeFrame = (listener: Listener): (() => void) => {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  };

  private changed(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }
}

function randomSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0]!;
}
