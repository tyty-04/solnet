import type { BodyId } from './bodies.js';
import type { ClockState } from './clock.js';
import type { SimTime } from './units.js';

/** A chat message as stored by the server and sent to clients. */
export interface ChatMessage {
  id: string;
  /** Room the message was posted in (one room per inhabitable body in v1). */
  room: BodyId;
  /** Where the sender physically was when they sent it. */
  origin: BodyId;
  author: string;
  text: string;
  sentAt: SimTime;
  /** When the message becomes visible at each body. See docs/PLAN.md §3. */
  visibleAt: Partial<Record<BodyId, SimTime>>;
}

/** Client → server. */
export type ClientMessage =
  | { type: 'send'; room: BodyId; origin: BodyId; author: string; text: string }
  | { type: 'setScale'; scale: number };

/** Server → client. */
export type ServerMessage =
  | { type: 'clock'; clock: ClockState }
  | { type: 'snapshot'; messages: ChatMessage[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'error'; error: string };
