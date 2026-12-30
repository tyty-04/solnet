/**
 * Runs a universe for one simulated day and prints each room as seen from the
 * player's home (Earth), plus the Mars room as seen from Mars, to show how
 * order and timing differ by location.
 *
 *   npm run demo -w @solnet/engine [-- --seed 7]
 */
import { BODIES, INHABITABLE_BODY_IDS, type BodyId } from '@solnet/core';
import { Universe, formatDuration, type ChatMessage } from '../src/index.js';

const seedArg = process.argv.indexOf('--seed');
const seed = seedArg >= 0 ? Number(process.argv[seedArg + 1]) : 42;

const START = Date.parse('2027-01-01T00:00Z');
const HOUR = 3_600_000;

const universe = Universe.create({ seed, startTime: START, player: { name: 'Player', home: 'earth' } });

const script: [number, BodyId, string][] = [
  [0.25, 'mars', 'Hello Mars! How is the weather out there?'],
  [2, 'europa', 'Theo, has the probe found anything yet?'],
  [5, 'titan', 'Greetings Titan, what is it like by the lakes?'],
  [6, 'voyager1', 'Hi Voyager, can you hear me?'],
];

for (const [hours, room, text] of script) {
  universe.advanceTo(START + hours * HOUR);
  universe.send(room, text);
}
universe.advanceTo(START + 24 * HOUR);

const clock = (t: number) => {
  const h = (t - START) / HOUR;
  const d = Math.floor(h / 24);
  const hh = String(Math.floor(h % 24)).padStart(2, '0');
  const mm = String(Math.floor((h * 60) % 60)).padStart(2, '0');
  return `${d > 0 ? `+${d}d ` : ''}${hh}:${mm}`;
};

function printRoom(room: BodyId, viewer: BodyId) {
  const { visible, inTransit } = universe.room(room, viewer);
  console.log(`\n=== ${BODIES[room].name} room, as seen from ${BODIES[viewer].name} ===`);
  for (const m of visible) console.log(line(m, viewer));
  if (inTransit.length > 0) console.log(`  … ${inTransit.length} message(s) still in transit to ${BODIES[viewer].name}`);
}

function line(m: ChatMessage, viewer: BodyId) {
  const arrived = m.visibleAt[viewer]!;
  const lag = arrived - m.sentAt;
  const lagText = lag > 0 ? ` (from ${BODIES[m.origin].name}, took ${formatDuration(lag)})` : '';
  const reply = m.replyTo ? ' ↩' : '';
  return `  [${clock(arrived)}] ${m.author}${reply}: ${m.text}${lagText}`;
}

console.log(`Seed ${seed}. Simulated 24 hours from 2027-01-01 00:00 UTC. Player is on Earth.`);
for (const room of INHABITABLE_BODY_IDS) printRoom(room, 'earth');
printRoom('mars', 'mars');

const all = universe.allMessages();
console.log(
  `\n${all.length} messages in total: ${all.filter((m) => m.authorKind === 'npc').length} from residents, ` +
    `${all.filter((m) => m.replyTo).length} replies, ${universe.inFlight().length} still in flight.`,
);
