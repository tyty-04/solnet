import { BODIES, BODY_IDS, distance, lightTime, type BodyId, type SimTime } from '@solnet/core';
import { formatDuration } from './format.js';
import { formatLocalTime, isAwake, nextWake } from './localTime.js';
import { SHARED_LINES, type Resident } from './residents.js';
import type { Rng } from './rng.js';
import type { ReplyTarget } from './types.js';

export type ResponseTrigger =
  | { kind: 'ambient' }
  /** An unprompted message written to a specific resident elsewhere. */
  | { kind: 'directed'; to: Resident }
  | {
      kind: 'reply';
      target: ReplyTarget;
      /** Residents named in the target who were asleep when it arrived. Tell the sender to wait. */
      covering?: Resident[];
    };

export interface ResponseContext {
  resident: Resident;
  trigger: ResponseTrigger;
  /** Simulation time the resident is posting at. */
  time: SimTime;
  /** Recent texts in the room and by this resident, to avoid repeating them. */
  recentTexts: readonly string[];
  /** The universe's seeded generator. Use only this for randomness, to keep runs repeatable. */
  rng: Rng;
}

/**
 * Produces the text of an NPC post. v1 uses templates; an LLM-backed source can
 * replace it later. See docs/PLAN.md §4.4.
 */
export interface ResponseSource {
  /**
   * The text to post. For a directed trigger, `null` means there's nothing fresh to
   * say to that contact, and the resident makes an ordinary post instead.
   */
  respond(context: ResponseContext): string | null;
}

/** Light delays shorter than this don't count as "remote" (e.g. Earth ↔ Moon). */
const REMOTE_THRESHOLD_MS = 60_000;
const REMOTE_LINE_CHANCE = 0.5;
/** Chance of a "just woke up" line when replying to something that arrived overnight. */
const LATE_LINE_CHANCE = 0.6;
const GREETING = /\b(hi|hello|hey|greetings|howdy)\b/i;

export class TemplateResponseSource implements ResponseSource {
  respond({ resident, trigger, time, recentTexts, rng }: ResponseContext): string | null {
    const vars: Record<string, string> = {
      name: firstName(resident.name),
      here: BODIES[resident.location].name,
      sunDistance: distance('sun', resident.location, time).toFixed(1),
      earthDelay: formatDuration(lightTime(resident.location, 'earth', time)),
      localTime: formatLocalTime(resident, time),
    };
    const resolve = (key: string): string | undefined => {
      // {lag:mars}: one-way light time from here to another body.
      const lag = /^lag:(\w+)$/.exec(key);
      if (lag && (BODY_IDS as readonly string[]).includes(lag[1]!)) {
        return formatDuration(lightTime(resident.location, lag[1] as BodyId, time));
      }
      return vars[key];
    };
    const choose = (lines: string[]) => pickFresh(lines, resolve, recentTexts, rng);

    if (trigger.kind === 'ambient') return choose(resident.lines.ambient);
    if (trigger.kind === 'directed') {
      const { to } = trigger;
      vars.target = firstName(to.name);
      vars.there = BODIES[to.location].name;
      vars.targetLag = formatDuration(lightTime(resident.location, to.location, time));
      const lines = (resident.lines.contacts?.[to.id] ?? []).filter((line) => lastUse(line, recentTexts) === -1);
      return lines.length > 0 ? fill(rng.pick(lines), resolve) : null;
    }

    const { target } = trigger;
    const delay = target.arrivedAt - target.sentAt;
    vars.sender = firstName(target.author);
    vars.origin = BODIES[target.origin].name;
    vars.delay = formatDuration(delay);
    vars.roundTrip = formatDuration(delay * 2);

    const pool = (key: 'reply' | 'question' | 'greeting' | 'remote' | 'late' | 'covering') => {
      const own = resident.lines[key] ?? [];
      return resident.ownLinesOnly ? own : [...own, ...SHARED_LINES[key]];
    };

    // Covering for someone asleep, if they still are.
    const sleepers = (trigger.covering ?? []).filter((r) => !isAwake(r, time));
    if (sleepers.length > 0 && pool('covering').length > 0) {
      const [first] = sleepers;
      const wake = Math.min(...sleepers.map((r) => nextWake(r, time)));
      vars.sleeper = joinNames(sleepers.map((r) => firstName(r.name)));
      vars.sleeperIs = sleepers.length === 1 ? 'is' : 'are';
      vars.sleeperTime = formatLocalTime(first!, time);
      vars.wakeTime = formatLocalTime(first!, nextWake(first!, time));
      vars.wakeIn = formatDuration(wake - time);
      // Residents with their own covering lines always use them.
      return choose(resident.lines.covering?.length ? resident.lines.covering : pool('covering'));
    }

    let lines: string[];
    if (target.arrivedWhileAsleep && pool('late').length > 0 && rng.chance(LATE_LINE_CHANCE)) {
      lines = pool('late');
    } else if (delay >= REMOTE_THRESHOLD_MS && pool('remote').length > 0 && rng.chance(REMOTE_LINE_CHANCE)) {
      lines = pool('remote');
    } else if (GREETING.test(target.text) && pool('greeting').length > 0) {
      lines = pool('greeting');
    } else if (target.text.includes('?') && pool('question').length > 0) {
      lines = pool('question');
    } else {
      lines = pool('reply');
    }
    // Lines about the light delay make no sense when there isn't one (Earth to Earth, Earth to Moon).
    if (delay < REMOTE_THRESHOLD_MS) {
      const local = lines.filter((line) => !/\{(delay|roundTrip)\}/.test(line));
      if (local.length > 0) lines = local;
    }
    if (lines.length === 0) lines = resident.lines.ambient;
    return choose(lines);
  }
}

/**
 * Pick a line whose filled-in text isn't among the recent texts. If all of them
 * are recent, pick the one used longest ago. `recentTexts` is newest first.
 */
function pickFresh(
  lines: string[],
  resolve: (key: string) => string | undefined,
  recentTexts: readonly string[],
  rng: Rng,
): string {
  const fresh = lines.filter((line) => lastUse(line, recentTexts) === -1);
  if (fresh.length > 0) return fill(rng.pick(fresh), resolve);
  const oldest = lines.reduce((best, line) =>
    lastUse(line, recentTexts) > lastUse(best, recentTexts) ? line : best,
  );
  return fill(oldest, resolve);
}

/**
 * Index in `recentTexts` (newest first) of the latest use of a line, or -1.
 * Matches by template, so "It is {localTime}…" counts as used whatever the time was.
 */
function lastUse(line: string, recentTexts: readonly string[]): number {
  const pattern = templatePattern(line);
  return recentTexts.findIndex((text) => pattern.test(text));
}

/** A regex matching any filled-in version of a template. */
function templatePattern(template: string): RegExp {
  const parts = template.split(/\{[\w:]+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${parts.join('.*?')}$`, 's');
}

/** "Ada", "Ada and Noor", "Ada, Noor and Rafael". */
export function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** Replace `{key}` placeholders. Unknown keys are left as they are. */
export function fill(template: string, vars: Record<string, string> | ((key: string) => string | undefined)): string {
  const lookup = typeof vars === 'function' ? vars : (key: string) => vars[key];
  return template.replace(/\{([\w:]+)\}/g, (match, key: string) => lookup(key) ?? match);
}
