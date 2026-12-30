import { BODIES, INHABITABLE_BODY_IDS, visibleAt, type BodyId, type SimTime } from '@solnet/core';
import { MinHeap } from './heap.js';
import { isAwake, nextWake } from './localTime.js';
import { RESIDENTS, type Resident } from './residents.js';
import { TemplateResponseSource, firstName, type ResponseSource } from './responses.js';
import { Rng } from './rng.js';
import {
  DEFAULT_CONFIG,
  type ChatMessage,
  type EngineConfig,
  type EngineEvent,
  type Player,
  type ReplyTarget,
  type UniverseEvent,
  type UniverseState,
} from './types.js';

const MS_PER_HOUR = 3_600_000;
const MS_PER_MINUTE = 60_000;
/** How many recent room messages and own posts an NPC avoids repeating. */
const RECENT_IN_ROOM = 12;
const RECENT_BY_RESIDENT = 6;

export interface UniverseOptions {
  residents?: Resident[];
  responseSource?: ResponseSource;
}

export interface CreateOptions extends UniverseOptions {
  seed: number;
  startTime: SimTime;
  player: Player;
  config?: Partial<EngineConfig>;
}

/** A room as seen from one location at one moment. */
export interface RoomView {
  /** Messages that have arrived, in the order they arrived. */
  visible: ChatMessage[];
  /** Messages still travelling, soonest arrival first. */
  inTransit: ChatMessage[];
}

export type UniverseListener = (event: UniverseEvent) => void;

/**
 * The universe: messages, the event queue and NPC residents. Pure state, no I/O.
 * The caller drives it by calling `advanceTo(simNow)`. See docs/PLAN.md §3.2.
 */
export class Universe {
  private time: SimTime;
  private readonly rng: Rng;
  private nextMessageId: number;
  private nextSeq: number;
  readonly player: Player;
  readonly config: EngineConfig;
  private messages: ChatMessage[];
  private readonly byId = new Map<string, ChatMessage>();
  private readonly queue = new MinHeap<EngineEvent>((a, b) => a.time < b.time || (a.time === b.time && a.seq < b.seq));
  private recentReplies: Partial<Record<BodyId, SimTime[]>>;
  private readonly residents: Map<string, Resident>;
  private readonly responses: ResponseSource;
  private readonly listeners = new Set<UniverseListener>();

  private constructor(state: UniverseState, options: UniverseOptions) {
    const residents = options.residents ?? RESIDENTS;
    this.residents = new Map(residents.map((r) => [r.id, r]));
    this.responses = options.responseSource ?? new TemplateResponseSource();

    this.time = state.time;
    this.rng = new Rng(state.rngState);
    this.nextMessageId = state.nextMessageId;
    this.nextSeq = state.nextSeq;
    this.player = { ...state.player };
    this.config = { ...state.config };
    this.messages = state.messages.map((m) => ({ ...m, visibleAt: { ...m.visibleAt } }));
    for (const m of this.messages) this.byId.set(m.id, m);
    for (const e of state.events) {
      if ((e.kind === 'ambient' || e.kind === 'reply') && !this.residents.has(e.residentId)) continue;
      this.queue.push(structuredClone(e));
    }
    this.recentReplies = structuredClone(state.recentReplies);
  }

  /** A new universe starting at `startTime`, with ambient posts scheduled for every resident. */
  static create(options: CreateOptions): Universe {
    checkLocation(options.player.home);
    const universe = new Universe(
      {
        version: 1,
        time: options.startTime,
        rngState: options.seed,
        nextMessageId: 1,
        nextSeq: 1,
        player: options.player,
        config: { ...DEFAULT_CONFIG, ...options.config },
        messages: [],
        events: [],
        recentReplies: {},
      },
      options,
    );
    if (universe.config.ambient) {
      for (const resident of universe.residents.values()) universe.scheduleAmbient(resident);
    }
    return universe;
  }

  /** Restore a universe from `serialize()` output. */
  static load(state: UniverseState, options: UniverseOptions = {}): Universe {
    if (state.version !== 1) throw new Error(`Unsupported universe state version: ${String(state.version)}`);
    return new Universe(state, options);
  }

  serialize(): UniverseState {
    return {
      version: 1,
      time: this.time,
      rngState: this.rng.state,
      nextMessageId: this.nextMessageId,
      nextSeq: this.nextSeq,
      player: { ...this.player },
      config: { ...this.config },
      messages: structuredClone(this.messages),
      events: structuredClone(this.queue.toArray().sort((a, b) => a.seq - b.seq)),
      recentReplies: structuredClone(this.recentReplies),
    };
  }

  /** The simulation time the universe has advanced to. */
  get now(): SimTime {
    return this.time;
  }

  subscribe(listener: UniverseListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Process everything scheduled up to and including `time`, in order.
   * Calling this once for a long span gives the same result as many short calls.
   * Times earlier than `now` are ignored: the universe never runs backwards.
   */
  advanceTo(time: SimTime): void {
    if (time < this.time) return;
    for (let next = this.queue.peek(); next && next.time <= time; next = this.queue.peek()) {
      this.queue.pop();
      this.time = next.time;
      this.process(next);
    }
    this.time = time;
    this.prune();
  }

  /** Post a message from the player, at the player's home, at the current time. */
  send(room: BodyId, text: string): ChatMessage {
    checkLocation(room);
    const trimmed = text.trim();
    if (trimmed.length === 0) throw new Error('Message is empty');
    if (trimmed.length > this.config.maxMessageLength) {
      throw new Error(`Message is longer than ${this.config.maxMessageLength} characters`);
    }
    return this.post({
      room,
      origin: this.player.home,
      author: this.player.name,
      authorId: 'player',
      authorKind: 'player',
      text: trimmed,
      chainDepth: 0,
    });
  }

  /** All stored messages, oldest first. */
  allMessages(): readonly ChatMessage[] {
    return this.messages;
  }

  getMessage(id: string): ChatMessage | undefined {
    return this.byId.get(id);
  }

  /** A room as seen from `viewer` at time `at` (default: now). */
  room(room: BodyId, viewer: BodyId, at: SimTime = this.time): RoomView {
    const visible: ChatMessage[] = [];
    const inTransit: ChatMessage[] = [];
    for (const m of this.messages) {
      if (m.room !== room) continue;
      (arrival(m, viewer) <= at ? visible : inTransit).push(m);
    }
    const byArrival = (a: ChatMessage, b: ChatMessage) => arrival(a, viewer) - arrival(b, viewer);
    return { visible: visible.sort(byArrival), inTransit: inTransit.sort(byArrival) };
  }

  /** Messages that haven't yet reached every location at time `at` (default: now). For the map. */
  inFlight(at: SimTime = this.time): ChatMessage[] {
    return this.messages.filter((m) => Object.values(m.visibleAt).some((t) => t > at));
  }

  get residentList(): Resident[] {
    return [...this.residents.values()];
  }

  // ---- internals ----

  private post(fields: Omit<ChatMessage, 'id' | 'sentAt' | 'visibleAt'>): ChatMessage {
    const message: ChatMessage = {
      id: `m${this.nextMessageId++}`,
      ...fields,
      sentAt: this.time,
      visibleAt: visibleAt(fields.origin, this.time),
    };
    this.messages.push(message);
    this.byId.set(message.id, message);
    for (const location of INHABITABLE_BODY_IDS) {
      this.schedule({ kind: 'arrival', time: arrival(message, location), messageId: message.id, location });
    }
    this.emit({ type: 'sent', message });
    return message;
  }

  private schedule(event: DistributiveOmit<EngineEvent, 'seq'>): void {
    this.queue.push({ ...event, seq: this.nextSeq++ } as EngineEvent);
  }

  private process(event: EngineEvent): void {
    switch (event.kind) {
      case 'arrival': {
        const message = this.byId.get(event.messageId);
        if (!message) return;
        this.emit({ type: 'arrived', message, location: event.location });
        this.react(message, event.location);
        return;
      }
      case 'ambient': {
        const resident = this.residents.get(event.residentId);
        if (!resident) return;
        // Sometimes write to a contact elsewhere, in their room; otherwise post in our own.
        const contacts = Object.keys(resident.lines.contacts ?? {})
          .map((id) => this.residents.get(id))
          .filter((r): r is Resident => r !== undefined && r.location !== resident.location);
        let posted = false;
        if (contacts.length > 0 && this.rng.chance(this.config.directedChance)) {
          const to = this.rng.pick(contacts);
          const text = this.responses.respond({
            resident,
            trigger: { kind: 'directed', to },
            time: this.time,
            recentTexts: this.recentTexts(resident, to.location),
            rng: this.rng,
          });
          if (text !== null) {
            this.postAs(resident, text, 0, { room: to.location, addressedTo: [to.id] });
            posted = true;
          }
        }
        if (!posted) {
          const text = this.responses.respond({
            resident,
            trigger: { kind: 'ambient' },
            time: this.time,
            recentTexts: this.recentTexts(resident, resident.location),
            rng: this.rng,
          });
          if (text !== null) this.postAs(resident, text, 0);
        }
        this.scheduleAmbient(resident);
        return;
      }
      case 'reply': {
        const resident = this.residents.get(event.residentId);
        if (!resident) return;
        const covering = event.covering
          ?.map((id) => this.residents.get(id))
          .filter((r): r is Resident => r !== undefined);
        const trigger = { kind: 'reply' as const, target: event.target, ...(covering ? { covering } : {}) };
        const text = this.responses.respond({
          resident,
          trigger,
          time: this.time,
          recentTexts: this.recentTexts(resident, event.target.room),
          rng: this.rng,
        });
        if (text === null) return;
        // In a resident-to-resident conversation, the answer is addressed back to the
        // sender, so they reply in turn (up to the chain-depth limit). Covering notes aren't.
        const { target } = event;
        const inConversation =
          !event.covering && target.authorKind === 'npc' && (target.addressedTo ?? []).includes(resident.id);
        this.postAs(resident, text, target.chainDepth + 1, {
          room: target.room,
          replyTo: target.id,
          ...(inConversation ? { addressedTo: [target.authorId] } : {}),
        });
        return;
      }
    }
  }

  private postAs(
    resident: Resident,
    text: string,
    chainDepth: number,
    options: { room?: BodyId; replyTo?: string; addressedTo?: string[] } = {},
  ): void {
    this.post({
      room: options.room ?? resident.location,
      origin: resident.location,
      author: resident.name,
      authorId: resident.id,
      authorKind: 'npc',
      text,
      chainDepth,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      ...(options.addressedTo ? { addressedTo: options.addressedTo } : {}),
    });
  }

  /** Residents at `location` decide whether to reply to a message that just reached them. */
  private react(message: ChatMessage, location: BodyId): void {
    if (message.authorKind === 'npc' && message.chainDepth >= this.config.maxChainDepth) return;

    const fromPlayer = message.authorKind === 'player';
    const here = [...this.residents.values()].filter((r) => r.location === location && r.id !== message.authorId);

    // Who the message is for: residents it's addressed to, or that the player names.
    // Residents naming each other in passing (e.g. a covering note) doesn't count.
    // Addressed residents always reply, after waking if they're asleep.
    const addressed = here.filter(
      (r) => (message.addressedTo ?? []).includes(r.id) || (fromPlayer && mentions(message.text, r)),
    );
    // Everyone else: player messages are caught up on after waking; chatter between
    // residents only gets answers from those awake.
    const others = here.filter((r) => !addressed.includes(r) && (fromPlayer || isAwake(r, this.time)));
    const inOwnRoom = message.room === location ? others : [];

    const responders: Resident[] = [...addressed];
    if (fromPlayer) {
      // One resident always answers a player in their room, preferably someone awake;
      // others sometimes join in.
      if (addressed.length === 0 && inOwnRoom.length > 0) {
        const awake = inOwnRoom.filter((r) => isAwake(r, this.time));
        const main = this.rng.pick(awake.length > 0 ? awake : inOwnRoom);
        responders.push(main);
        for (const r of inOwnRoom) if (r !== main && this.rng.chance(this.config.extraReplyChance)) responders.push(r);
      } else {
        for (const r of inOwnRoom) if (this.rng.chance(this.config.extraReplyChance)) responders.push(r);
      }
    } else {
      for (const r of inOwnRoom) if (this.rng.chance(this.config.npcReplyChance)) responders.push(r);
    }

    // If the message is for someone who's asleep, someone awake lets the sender know to wait.
    // The sleeper still answers the original message after waking, not the covering note.
    // The covering reply goes first, so it isn't crowded out by the room's reply cap.
    let coverer: Resident | undefined;
    const sleeping = addressed.filter((r) => !isAwake(r, this.time));
    if (sleeping.length > 0) {
      const awake = here.filter((r) => !addressed.includes(r) && isAwake(r, this.time));
      if (awake.length > 0) {
        coverer = this.rng.pick(awake);
        const index = responders.indexOf(coverer);
        if (index >= 0) responders.splice(index, 1);
        responders.unshift(coverer);
      }
    }

    for (const resident of responders) {
      // Chiming in is one reply at a time, but each message written to someone gets its own answer.
      if (!addressed.includes(resident) && this.hasPendingReply(resident.id, message.room)) continue;
      if (!this.takeReplySlot(message.room)) return;
      const [min, max] = resident.replyDelayMinutes;
      // Residents who are asleep reply after they wake up.
      const wake = nextWake(resident, this.time);
      this.schedule({
        kind: 'reply',
        time: wake + this.rng.range(min, max) * MS_PER_MINUTE,
        residentId: resident.id,
        ...(resident === coverer ? { covering: sleeping.map((r) => r.id) } : {}),
        target: {
          id: message.id,
          room: message.room,
          origin: message.origin,
          author: message.author,
          authorId: message.authorId,
          authorKind: message.authorKind,
          ...(message.addressedTo ? { addressedTo: [...message.addressedTo] } : {}),
          text: message.text,
          chainDepth: message.chainDepth,
          sentAt: message.sentAt,
          arrivedAt: this.time,
          ...(wake > this.time ? { arrivedWhileAsleep: true } : {}),
        },
      });
    }
  }

  /** Whether a resident is already writing a reply in a room (one at a time each). */
  private hasPendingReply(residentId: string, room: BodyId): boolean {
    return this.queue
      .toArray()
      .some((e) => e.kind === 'reply' && e.residentId === residentId && e.target.room === room);
  }

  /** The last few texts in a room and by a resident, so NPCs don't repeat themselves. */
  private recentTexts(resident: Resident, room: BodyId): string[] {
    const texts: string[] = [];
    let inRoom = 0;
    let byResident = 0;
    for (let i = this.messages.length - 1; i >= 0 && (inRoom < RECENT_IN_ROOM || byResident < RECENT_BY_RESIDENT); i--) {
      const m = this.messages[i]!;
      if (m.room === room && inRoom < RECENT_IN_ROOM) {
        texts.push(m.text);
        inRoom++;
      } else if (m.authorId === resident.id && byResident < RECENT_BY_RESIDENT) {
        texts.push(m.text);
        byResident++;
      }
    }
    return texts;
  }

  /** Enforce the per-room cap on NPC replies. Returns false if the room is at its cap. */
  private takeReplySlot(room: BodyId): boolean {
    const since = this.time - this.config.roomReplyWindowMs;
    const recent = (this.recentReplies[room] ?? []).filter((t) => t > since);
    if (recent.length >= this.config.roomReplyCap) {
      this.recentReplies[room] = recent;
      return false;
    }
    recent.push(this.time);
    this.recentReplies[room] = recent;
    return true;
  }

  private scheduleAmbient(resident: Resident): void {
    const delay = Math.max(MS_PER_MINUTE, this.rng.exponential(resident.ambientMeanHours * MS_PER_HOUR));
    let time = this.time + delay;
    // A post that would fall while the resident is asleep happens soon after they wake.
    if (!isAwake(resident, time)) time = nextWake(resident, time) + this.rng.range(5, 60) * MS_PER_MINUTE;
    this.schedule({ kind: 'ambient', time, residentId: resident.id });
  }

  /** Drop the oldest fully delivered messages in any room over the size limit. */
  private prune(): void {
    const counts = new Map<BodyId, number>();
    for (const m of this.messages) counts.set(m.room, (counts.get(m.room) ?? 0) + 1);
    const excess = new Map<BodyId, number>();
    for (const [room, count] of counts) {
      if (count > this.config.maxMessagesPerRoom) excess.set(room, count - this.config.maxMessagesPerRoom);
    }
    if (excess.size === 0) return;

    const kept: ChatMessage[] = [];
    for (const m of this.messages) {
      const over = excess.get(m.room) ?? 0;
      const delivered = Object.values(m.visibleAt).every((t) => t <= this.time);
      if (over > 0 && delivered) {
        excess.set(m.room, over - 1);
        this.byId.delete(m.id);
      } else {
        kept.push(m);
      }
    }
    this.messages = kept;
  }

  private emit(event: UniverseEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

function arrival(message: ChatMessage, location: BodyId): SimTime {
  const t = message.visibleAt[location];
  if (t === undefined) throw new Error(`Message ${message.id} has no arrival time for ${location}`);
  return t;
}

function checkLocation(id: BodyId): void {
  if (!BODIES[id]?.inhabitable) throw new Error(`Not an inhabitable location: ${String(id)}`);
}

function mentions(text: string, resident: Resident): boolean {
  const name = firstName(resident.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${name}\\b`, 'i').test(text);
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
