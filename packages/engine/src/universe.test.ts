import { INHABITABLE_BODY_IDS, type BodyId } from '@solnet/core';
import { describe, expect, it } from 'vitest';
import { isAwake } from './localTime.js';
import { RESIDENTS, type Resident } from './residents.js';
import type { ChatMessage, EngineConfig, UniverseEvent } from './types.js';
import { Universe } from './universe.js';

const START = Date.parse('2027-01-01T00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function make(config: Partial<EngineConfig> = {}, seed = 42) {
  return Universe.create({ seed, startTime: START, player: { name: 'Tester', home: 'earth' }, config });
}

const replyTo = (u: Universe, id: string) => u.allMessages().filter((m) => m.replyTo === id);

describe('delivery', () => {
  it('shows a message at the origin immediately and elsewhere after the light delay', () => {
    const u = make({ ambient: false });
    const msg = u.send('mars', 'Testing');
    const marsArrival = msg.visibleAt.mars!;

    expect(msg.visibleAt.earth).toBe(START);
    expect(u.room('mars', 'earth').visible).toContain(msg);
    expect(u.room('mars', 'mars').inTransit).toContain(msg);

    u.advanceTo(marsArrival - 1);
    expect(u.room('mars', 'mars').visible).not.toContain(msg);
    u.advanceTo(marsArrival);
    expect(u.room('mars', 'mars').visible).toContain(msg);
  });

  it('emits an arrival for every location, in time order', () => {
    const u = make({ ambient: false });
    const arrivals: { location: BodyId; time: number }[] = [];
    u.subscribe((e: UniverseEvent) => {
      if (e.type === 'arrived' && e.message.authorKind === 'player') arrivals.push({ location: e.location, time: u.now });
    });
    u.send('earth', 'Hello everyone');
    u.advanceTo(START + 2 * DAY);

    expect(arrivals.map((a) => a.location).sort()).toEqual([...INHABITABLE_BODY_IDS].sort());
    for (let i = 1; i < arrivals.length; i++) expect(arrivals[i]!.time).toBeGreaterThanOrEqual(arrivals[i - 1]!.time);
    expect(arrivals.at(-1)!.location).toBe('voyager1');
  });

  it('orders a room by arrival time at the viewer, not by send time', () => {
    const u = make({ ambient: false });
    // Earth posts first; a Mars resident's reply is sent later but is local to Mars.
    const fromEarth = u.send('mars', 'Morning Mars');
    u.advanceTo(fromEarth.visibleAt.mars! + HOUR);
    const view = u.room('mars', 'mars').visible;
    for (let i = 1; i < view.length; i++) {
      expect(view[i]!.visibleAt.mars!).toBeGreaterThanOrEqual(view[i - 1]!.visibleAt.mars!);
    }
  });

  it('rejects empty, oversized and misdirected messages', () => {
    const u = make({ ambient: false, maxMessageLength: 10 });
    expect(() => u.send('mars', '   ')).toThrow();
    expect(() => u.send('mars', 'x'.repeat(11))).toThrow();
    expect(() => u.send('jupiter', 'hi')).toThrow();
  });
});

describe('NPC replies', () => {
  it('answers a player after the message arrives, and the answer takes the light time back', () => {
    const u = make({ ambient: false });
    const msg = u.send('mars', 'Anyone around?');
    const oneWay = msg.visibleAt.mars! - msg.sentAt;
    u.advanceTo(START + 3 * HOUR);

    const replies = replyTo(u, msg.id);
    expect(replies.length).toBeGreaterThanOrEqual(1);
    for (const reply of replies) {
      const resident = RESIDENTS.find((r) => r.id === reply.authorId)!;
      expect(resident.location).toBe('mars');
      expect(reply.sentAt).toBeGreaterThanOrEqual(msg.visibleAt.mars!);
      // Seen on Earth no sooner than the round trip (within a second for planetary motion).
      expect(reply.visibleAt.earth! - msg.sentAt).toBeGreaterThan(2 * oneWay - 1000);
    }
  });

  it('always gets a reply from a resident who is mentioned by name, in the room it was posted in', () => {
    const u = make({ ambient: false });
    const msg = u.send('earth', 'Theo, seen anything in the ocean lately?');
    u.advanceTo(START + 4 * HOUR);
    const replies = replyTo(u, msg.id);
    expect(replies.some((r) => r.authorId === 'theo' && r.room === 'earth')).toBe(true);
  });

  it('keeps NPC reply chains within the depth limit', () => {
    const u = make({ maxChainDepth: 2 });
    u.advanceTo(START + 3 * DAY);
    const npc = u.allMessages().filter((m) => m.authorKind === 'npc');
    expect(npc.length).toBeGreaterThan(20);
    for (const m of npc) expect(m.chainDepth).toBeLessThanOrEqual(2);
  });

  it('caps NPC replies per room within the window', () => {
    const u = make({ ambient: false, roomReplyCap: 2, extraReplyChance: 1 });
    for (let i = 0; i < 5; i++) u.send('mars', `Ada, Rafael, Noor: ping ${i}`);
    // All replies are scheduled on arrival; run long enough for sleeping residents to wake.
    u.advanceTo(START + DAY);
    const replies = u.allMessages().filter((m) => m.authorKind === 'npc' && m.room === 'mars');
    expect(replies.length).toBe(2);
  });

  it('gives each resident at most one pending reply per room', () => {
    const u = make({ ambient: false, extraReplyChance: 1, npcReplyChance: 1 });
    u.send('mars', 'First');
    u.send('mars', 'Second');
    u.advanceTo(START + 2 * HOUR);
    const replies = u.allMessages().filter((m) => m.authorKind === 'npc');
    for (const resident of ['ada', 'rafael', 'noor']) {
      const times = replies.filter((m) => m.authorId === resident).map((m) => m.sentAt);
      // Both player messages arrive together, so each resident answers only once.
      expect(new Set(times).size).toBe(times.length);
    }
  });

  it('avoids repeating a recent line in the same room', () => {
    const u = make();
    u.advanceTo(START + 2 * DAY);
    for (const room of INHABITABLE_BODY_IDS) {
      const texts = u.allMessages().filter((m) => m.room === room && m.authorKind === 'npc').map((m) => m.text);
      for (let i = 1; i < texts.length; i++) expect(texts[i]).not.toBe(texts[i - 1]);
    }
  });

  it('treats lines with different placeholder values as repeats', () => {
    const clockWatcher: Resident = {
      id: 'watcher',
      name: 'Wes Watcher',
      location: 'earth',
      role: 'tester',
      ambientMeanHours: 1,
      replyDelayMinutes: [1, 2],
      lines: { ambient: ['It is {localTime} here.', 'Nothing to report.'] },
    };
    const u = Universe.create({
      seed: 3,
      startTime: START,
      player: { name: 'Tester', home: 'earth' },
      residents: [clockWatcher],
    });
    u.advanceTo(START + 2 * DAY);
    const texts = u.allMessages().map((m) => m.text.startsWith('It is'));
    expect(texts.length).toBeGreaterThan(10);
    for (let i = 1; i < texts.length; i++) expect(texts[i]).not.toBe(texts[i - 1]);
  });

  it('never mentions a light delay that rounds to nothing', () => {
    const u = make({ extraReplyChance: 1, npcReplyChance: 1 });
    for (let i = 0; i < 20; i++) {
      u.advanceTo(START + i * 3 * HOUR);
      u.send('earth', `Question ${i}?`);
      u.send('moon', `Moon question ${i}?`);
    }
    u.advanceTo(START + 3 * DAY);
    for (const m of u.allMessages()) expect(m.text).not.toMatch(/\b0\.0 seconds|\d\.\d seconds/);
  });

  it('fills every placeholder in NPC posts', () => {
    const u = make({ extraReplyChance: 1, npcReplyChance: 1 });
    for (const room of INHABITABLE_BODY_IDS) u.send(room, `Hello ${room}, how is it going?`);
    u.advanceTo(START + 5 * DAY);
    const npc = u.allMessages().filter((m) => m.authorKind === 'npc');
    expect(npc.length).toBeGreaterThan(50);
    for (const m of npc) expect(m.text).not.toMatch(/[{}]/);
  });
});

describe('day and night', () => {
  it('only lets residents post while they are awake', () => {
    const u = make({ extraReplyChance: 1 });
    for (const room of INHABITABLE_BODY_IDS) u.send(room, 'Anyone up?');
    u.advanceTo(START + 5 * DAY);
    const npc = u.allMessages().filter((m) => m.authorKind === 'npc');
    expect(npc.length).toBeGreaterThan(50);
    for (const m of npc) {
      const resident = RESIDENTS.find((r) => r.id === m.authorId)!;
      expect(isAwake(resident, m.sentAt), `${m.author} at ${new Date(m.sentAt).toISOString()}`).toBe(true);
    }
  });

  it('holds a reply until a sleeping resident wakes up', () => {
    // START is 00:00 UTC; this resident is awake 08:00–20:00 UTC.
    const sleeper: Resident = {
      id: 'sleeper',
      name: 'Sam Sleeper',
      location: 'earth',
      role: 'tester',
      ambientMeanHours: 1000,
      replyDelayMinutes: [1, 2],
      lines: { ambient: ['Morning.'] },
      awake: [8, 20],
    };
    const u = Universe.create({
      seed: 1,
      startTime: START,
      player: { name: 'Tester', home: 'earth' },
      config: { ambient: false },
      residents: [sleeper],
    });
    const msg = u.send('earth', 'Are you there?');
    u.advanceTo(START + DAY);
    const [reply] = replyTo(u, msg.id);
    expect(reply).toBeDefined();
    expect(reply!.sentAt).toBeGreaterThanOrEqual(START + 8 * HOUR);
    expect(reply!.sentAt).toBeLessThan(START + 8 * HOUR + 3 * MINUTE);
  });
});

describe('covering for sleeping residents', () => {
  // START is 00:00 UTC: the sleepers are asleep, the night owl is awake.
  const person = (id: string, name: string, awake: [number, number]): Resident => ({
    id,
    name,
    location: 'earth',
    role: 'tester',
    ambientMeanHours: 1000,
    replyDelayMinutes: [1, 2],
    lines: { ambient: ['Hello.'] },
    awake,
  });
  const sam = person('sam', 'Sam Sleeper', [8, 20]);
  const sue = person('sue', 'Sue Snoozer', [9, 21]);
  const owl = person('owl', 'Olu Owl', [20, 8]);
  const world = () =>
    Universe.create({
      seed: 5,
      startTime: START,
      player: { name: 'Tester', home: 'earth' },
      config: { ambient: false, extraReplyChance: 0 },
      residents: [sam, sue, owl],
    });

  it('has someone awake tell the sender to wait, then the sleeper answers after waking', () => {
    const u = world();
    const msg = u.send('earth', 'Sam, are you around?');
    u.advanceTo(START + DAY);
    const replies = replyTo(u, msg.id);

    const cover = replies.find((m) => m.authorId === 'owl');
    expect(cover).toBeDefined();
    expect(cover!.sentAt).toBeLessThan(START + 5 * MINUTE);
    expect(cover!.text).toMatch(/Sam/);
    expect(cover!.text).not.toMatch(/[{}]/);

    const answer = replies.find((m) => m.authorId === 'sam');
    expect(answer!.sentAt).toBeGreaterThanOrEqual(START + 8 * HOUR);
  });

  it('names everyone who is asleep in one message', () => {
    const u = world();
    const msg = u.send('earth', 'Sam and Sue, quick question?');
    u.advanceTo(START + HOUR);
    const covers = replyTo(u, msg.id).filter((m) => m.authorId === 'owl');
    expect(covers).toHaveLength(1);
    expect(covers[0]!.text).toMatch(/Sam and Sue/);
  });

  it('does not have a sleeper answer the covering message after waking', () => {
    const u = world();
    u.send('earth', 'Sam, are you around?');
    u.advanceTo(START + DAY);
    const cover = u.allMessages().find((m) => m.authorId === 'owl')!;
    expect(replyTo(u, cover.id)).toEqual([]);
  });

  it('says nothing about sleep when no one asleep is named', () => {
    const u = world();
    const msg = u.send('earth', 'Olu, you up?');
    u.advanceTo(START + HOUR);
    const replies = replyTo(u, msg.id);
    expect(replies.map((m) => m.authorId)).toEqual(['owl']);
    expect(replies[0]!.text).not.toMatch(/asleep|sleeping/);
  });

  it('fills every placeholder in the real residents\' covering lines', () => {
    for (const hour of [0, 6, 12, 18]) {
      const u = make({ ambient: false }, hour);
      u.advanceTo(START + hour * HOUR);
      for (const location of INHABITABLE_BODY_IDS) {
        const names = RESIDENTS.filter((r) => r.location === location).map((r) => r.name.split(' ')[0]);
        u.send(location, `${names.join(', ')}: anyone awake?`);
      }
      u.advanceTo(START + (hour + 24) * HOUR);
      for (const m of u.allMessages()) expect(m.text).not.toMatch(/[{}]/);
    }
  });
});

describe('conversations between residents', () => {
  const resident = (over: Partial<Resident> & Pick<Resident, 'id' | 'name' | 'location'>): Resident => ({
    role: 'tester',
    ambientMeanHours: 1000,
    replyDelayMinutes: [1, 2],
    lines: { ambient: ['Hello.'] },
    ...over,
  });
  const world = (residents: Resident[]) =>
    Universe.create({
      seed: 11,
      startTime: START,
      player: { name: 'Tester', home: 'earth' },
      config: { directedChance: 1, npcReplyChance: 0 },
      residents,
    });

  it('writes to a contact in their room; they reply, and the sender answers back once', () => {
    const ann = resident({
      id: 'ann',
      name: 'Ann Earthling',
      location: 'earth',
      ambientMeanHours: 6,
      lines: { ambient: ['Hello.'], contacts: { bo: ['{target}, greetings from {here}. This took {targetLag}.'] } },
    });
    const bo = resident({ id: 'bo', name: 'Bo Martian', location: 'mars' });
    const u = world([ann, bo]);
    u.advanceTo(START + DAY);

    const first = u.allMessages().find((m) => m.authorId === 'ann')!;
    expect(first.room).toBe('mars');
    expect(first.addressedTo).toEqual(['bo']);
    expect(first.text).toMatch(/^Bo, greetings from Earth\. This took \d+ minutes\.$/);

    const answer = replyTo(u, first.id).find((m) => m.authorId === 'bo')!;
    expect(answer.sentAt).toBeGreaterThanOrEqual(first.visibleAt.mars!);
    expect(answer.addressedTo).toEqual(['ann']);

    const back = replyTo(u, answer.id).find((m) => m.authorId === 'ann')!;
    expect(back.chainDepth).toBe(2);
    expect(replyTo(u, back.id)).toEqual([]);
  });

  it('covers for a sleeping recipient, who later answers the original sender, not the covering note', () => {
    // START is 00:00 UTC; Moon stations run on UTC.
    const ann = resident({
      id: 'ann',
      name: 'Ann Earthling',
      location: 'earth',
      ambientMeanHours: 0.2,
      lines: { ambient: ['Hello.'], contacts: { bo: ['{target}, are you there?'] } },
    });
    const bo = resident({ id: 'bo', name: 'Bo Lunar', location: 'moon', awake: [8, 20] });
    const cy = resident({ id: 'cy', name: 'Cy Nightowl', location: 'moon', awake: [20, 8] });
    const u = world([ann, bo, cy]);
    u.advanceTo(START + 7 * HOUR);

    const first = u.allMessages().find((m) => m.authorId === 'ann')!;
    const cover = replyTo(u, first.id).find((m) => m.authorId === 'cy')!;
    expect(cover.text).toMatch(/Bo/);
    expect(cover.addressedTo).toBeUndefined();

    u.advanceTo(START + DAY);
    const fromBo = u.allMessages().filter((m) => m.authorId === 'bo');
    expect(fromBo.length).toBeGreaterThan(0);
    const coverIds = new Set(u.allMessages().filter((m) => m.authorId === 'cy').map((m) => m.id));
    for (const m of fromBo) {
      expect(coverIds.has(m.replyTo!)).toBe(false);
      expect(u.getMessage(m.replyTo!)?.authorId).toBe('ann');
      expect(m.sentAt).toBeGreaterThanOrEqual(START + 8 * HOUR);
    }
  });

  it('answers each of several messages written to the same resident', () => {
    const contact = (id: string, name: string, location: BodyId): Resident =>
      resident({
        id,
        name,
        location,
        ambientMeanHours: 0.5,
        lines: { ambient: ['Hello.'], contacts: { bo: [`{target}, message from ${id}.`] } },
      });
    // Bo (Moon, UTC) sleeps until 08:00, so both messages are waiting on Bo at once.
    const bo = resident({ id: 'bo', name: 'Bo Lunar', location: 'moon', awake: [8, 20] });
    const u = world([contact('ann', 'Ann Earthling', 'earth'), contact('cal', 'Cal Martian', 'mars'), bo]);
    u.advanceTo(START + 6 * HOUR);
    const toBo = u.allMessages().filter((m) => m.addressedTo?.includes('bo'));
    expect(new Set(toBo.map((m) => m.authorId))).toEqual(new Set(['ann', 'cal']));

    u.advanceTo(START + 9 * HOUR);
    for (const m of toBo) expect(replyTo(u, m.id).some((r) => r.authorId === 'bo'), m.author).toBe(true);
  });

  it('gives every real resident contacts at other locations', () => {
    const byId = new Map(RESIDENTS.map((r) => [r.id, r]));
    for (const r of RESIDENTS) {
      const ids = Object.keys(r.lines.contacts ?? {});
      expect(ids.length, r.id).toBeGreaterThan(0);
      for (const id of ids) {
        expect(byId.get(id), `${r.id} → ${id}`).toBeDefined();
        expect(byId.get(id)!.location, `${r.id} → ${id}`).not.toBe(r.location);
      }
    }
  });

  it('produces cross-location conversations in a normal run', () => {
    const u = make();
    u.advanceTo(START + 3 * DAY);
    const directed = u.allMessages().filter((m) => m.addressedTo && m.chainDepth === 0);
    expect(directed.length).toBeGreaterThan(15);
    const answered = directed.filter((m) => replyTo(u, m.id).some((r) => m.addressedTo!.includes(r.authorId)));
    expect(answered.length / directed.length).toBeGreaterThan(0.6);
  });
});

describe('determinism and saving', () => {
  const runScript = (u: Universe, step: number) => {
    const sends: [number, BodyId, string][] = [
      [START + 10 * MINUTE, 'mars', 'Hello Mars, how is the weather?'],
      [START + 3 * HOUR, 'titan', 'Mara, any news?'],
      [START + 9 * HOUR, 'voyager1', 'Hi Voyager'],
    ];
    for (const [at, room, text] of sends) {
      for (let t = u.now + step; t < at; t += step) u.advanceTo(t);
      u.advanceTo(at);
      u.send(room, text);
    }
    for (let t = u.now + step; t < START + DAY; t += step) u.advanceTo(t);
    u.advanceTo(START + DAY);
  };

  it('gives the same history for the same seed, however time is stepped', () => {
    const big = make();
    const small = make();
    runScript(big, DAY);
    runScript(small, MINUTE);
    expect(small.serialize()).toEqual(big.serialize());
  });

  it('gives a different history for a different seed', () => {
    const a = make({}, 1);
    const b = make({}, 2);
    a.advanceTo(START + DAY);
    b.advanceTo(START + DAY);
    const texts = (u: Universe) => u.allMessages().map((m: ChatMessage) => `${m.authorId}:${m.text}`);
    expect(texts(a)).not.toEqual(texts(b));
  });

  it('continues identically after a save and load through JSON', () => {
    const original = make();
    original.send('mars', 'Saving soon');
    original.advanceTo(START + 12 * HOUR);

    const restored = Universe.load(JSON.parse(JSON.stringify(original.serialize())));
    expect(restored.serialize()).toEqual(original.serialize());

    original.advanceTo(START + 2 * DAY);
    restored.advanceTo(START + 2 * DAY);
    expect(restored.serialize()).toEqual(original.serialize());
  });

  it('drops old delivered messages beyond the per-room limit', () => {
    const u = make({ maxMessagesPerRoom: 5 });
    u.advanceTo(START + 10 * DAY);
    for (const room of INHABITABLE_BODY_IDS) {
      const inRoom = u.allMessages().filter((m) => m.room === room);
      const undelivered = inRoom.filter((m) => Object.values(m.visibleAt).some((t) => t > u.now));
      expect(inRoom.length).toBeLessThanOrEqual(5 + undelivered.length);
    }
  });
});
