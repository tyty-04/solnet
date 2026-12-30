import type { BodyId, SimTime } from '@solnet/core';

export type AuthorKind = 'player' | 'npc';

/** A chat message. See docs/PLAN.md §2. */
export interface ChatMessage {
  id: string;
  /** Room the message was posted in (one room per inhabitable body). */
  room: BodyId;
  /** Where the sender physically was when they sent it. */
  origin: BodyId;
  /** Display name of the sender. */
  author: string;
  /** `'player'` or a resident id. */
  authorId: string;
  authorKind: AuthorKind;
  text: string;
  sentAt: SimTime;
  /** When the message becomes visible at each inhabitable body. */
  visibleAt: Partial<Record<BodyId, SimTime>>;
  /** The message this one replies to, if any. */
  replyTo?: string;
  /**
   * Resident ids this message is written to. An addressed resident always replies,
   * catching up after waking if asleep. Naming someone in passing doesn't address them.
   */
  addressedTo?: string[];
  /** 0 for player and ambient messages; one more than the parent for replies. */
  chainDepth: number;
}

/** What a resident is replying to. Copied into the event so it survives pruning. */
export interface ReplyTarget {
  id: string;
  room: BodyId;
  origin: BodyId;
  author: string;
  authorId: string;
  authorKind: AuthorKind;
  addressedTo?: string[];
  text: string;
  chainDepth: number;
  sentAt: SimTime;
  /** When it reached the replying resident. */
  arrivedAt: SimTime;
  /** Whether the resident was asleep when it arrived (and so replies after waking). */
  arrivedWhileAsleep?: boolean;
}

/** Something scheduled to happen at a simulation time. */
export type EngineEvent =
  | { kind: 'arrival'; time: SimTime; seq: number; messageId: string; location: BodyId }
  | { kind: 'ambient'; time: SimTime; seq: number; residentId: string }
  | {
      kind: 'reply';
      time: SimTime;
      seq: number;
      residentId: string;
      target: ReplyTarget;
      /** Residents named in the target who were asleep; this reply tells the sender to wait. */
      covering?: string[];
    };

/** Notifications for the UI. */
export type UniverseEvent =
  | { type: 'sent'; message: ChatMessage }
  | { type: 'arrived'; message: ChatMessage; location: BodyId };

export interface Player {
  name: string;
  home: BodyId;
}

export interface EngineConfig {
  /** Whether residents post on their own. */
  ambient: boolean;
  /** Residents stop replying to NPC messages at this chain depth. */
  maxChainDepth: number;
  /** Chance that each resident other than the main responder also replies to a player. */
  extraReplyChance: number;
  /** Chance that a resident replies to another resident's message in its room. */
  npcReplyChance: number;
  /** Chance that a resident's unprompted post is written to one of their contacts. */
  directedChance: number;
  /** Maximum NPC replies scheduled per room within `roomReplyWindowMs`. */
  roomReplyCap: number;
  roomReplyWindowMs: number;
  /** Fully delivered messages beyond this many per room are dropped, oldest first. */
  maxMessagesPerRoom: number;
  maxMessageLength: number;
}

export const DEFAULT_CONFIG: EngineConfig = {
  ambient: true,
  maxChainDepth: 2,
  extraReplyChance: 0.3,
  npcReplyChance: 0.25,
  directedChance: 0.35,
  roomReplyCap: 6,
  roomReplyWindowMs: 60 * 60_000,
  maxMessagesPerRoom: 300,
  maxMessageLength: 1000,
};

/** The full universe state, as plain JSON. */
export interface UniverseState {
  version: 1;
  /** Simulation time the engine has advanced to. */
  time: SimTime;
  rngState: number;
  nextMessageId: number;
  nextSeq: number;
  player: Player;
  config: EngineConfig;
  messages: ChatMessage[];
  events: EngineEvent[];
  /** Times of recent NPC replies scheduled in each room, for the reply cap. */
  recentReplies: Partial<Record<BodyId, SimTime[]>>;
}
