import type { BodyId } from '@solnet/core';

/**
 * Line pools. Placeholders, filled in by the template response source:
 * - Always available: {name} (resident's first name), {here} (their location),
 *   {sunDistance} (AU from the Sun), {earthDelay} (one-way light time to Earth),
 *   {lag:<bodyId>} (one-way light time to any body, e.g. {lag:mars}),
 *   {localTime} (the resident's local time, "HH:MM").
 * - Replies only: {sender}, {origin}, {delay} (how long the message took to
 *   arrive), {roundTrip} (twice that).
 */
export interface LinePools {
  /** Posts made unprompted. */
  ambient: string[];
  /** General replies. */
  reply?: string[];
  /** Replies to messages containing a question mark. */
  question?: string[];
  /** Replies to greetings. */
  greeting?: string[];
  /** Replies that comment on the light delay (used when it's over a minute). */
  remote?: string[];
  /** Replies to a message that arrived while the resident was asleep. */
  late?: string[];
  /**
   * Replies telling a sender that someone they named is asleep. Extra placeholders:
   * {sleeper} (their first name, or names joined with "and"), {sleeperIs} ("is" or "are"), {sleeperTime} (their
   * local time), {wakeTime} (their local wake-up time), {wakeIn} (time until they wake).
   */
  covering?: string[];
  /**
   * Messages written to specific residents elsewhere, keyed by their id. Extra
   * placeholders: {target} (their first name), {there} (their location),
   * {targetLag} (one-way light time to them).
   */
  contacts?: Record<string, string[]>;
}

export interface Resident {
  id: string;
  name: string;
  location: BodyId;
  role: string;
  /** Mean time between ambient posts, in simulation hours. */
  ambientMeanHours: number;
  /** Time taken to write a reply, in simulation minutes: [min, max]. */
  replyDelayMinutes: [number, number];
  lines: LinePools;
  /** If true, only this resident's own lines are used (no shared pools). */
  ownLinesOnly?: boolean;
  /**
   * Waking hours on the resident's local clock: [start, end) in hours, wrapping
   * past midnight if start > end. Omitted means always awake. See localTime.ts.
   */
  awake?: [start: number, end: number];
  /** Time zone, for Earth residents and UTC-based station clocks. Default 0. */
  utcOffsetHours?: number;
}

/** Lines any human resident can use. */
export const SHARED_LINES: Required<Omit<LinePools, 'ambient' | 'contacts'>> = {
  reply: [
    'Copy that, {sender}.',
    'Ha, fair point.',
    'Noted. Quiet day here on {here}.',
    "I'll pass that along to the others.",
    "Couldn't agree more, {sender}.",
    'Logging that one for later.',
  ],
  question: [
    "Good question, {sender}. I'll get back to you, which from here takes a while.",
    'Honestly not sure. Ask me again and I might know in about {roundTrip}.',
    "Depends who you ask. Nobody's agreed on it out here yet.",
    'Short answer: yes. Long answer: still being argued about over dinner.',
  ],
  greeting: [
    'Hey {sender}! Greetings from {here}.',
    'Hi {sender}. Good to hear a new voice.',
    'Hello from {here}, {sender}.',
  ],
  remote: [
    '{sender}, your message took {delay} to reach {here}. This reply will take about as long to get back to {origin}.',
    'Just got this from {origin}, {delay} after you sent it.',
    'Funny reading this {delay} late, {sender}. Whatever happened next on {origin}, I missed it.',
    "By the time you read this, {sender}, it'll be {roundTrip} since you sent yours.",
  ],
  late: [
    'Sorry {sender}, I was asleep when this came in. Morning from {here}.',
    "Just woke up to this, {sender}. It's {localTime} here.",
    'Catching up on messages from overnight. Hi {sender}.',
  ],
  covering: [
    '{sleeper} {sleeperIs} asleep right now, {sender}. Should be up in about {wakeIn}.',
    "Heads up, {sender}: {sleeper} {sleeperIs} asleep. It's {sleeperTime} for them, so expect a wait of about {wakeIn}.",
    "{sleeper} won't see this until they wake up, around {wakeTime} their time.",
  ],
};

export const RESIDENTS: Resident[] = [
  // Earth
  {
    id: 'priya',
    name: 'Priya Raman',
    location: 'earth',
    role: 'Deep Space Network scheduler',
    utcOffsetHours: -8, // Goldstone, California
    awake: [6, 22],
    ambientMeanHours: 6,
    replyDelayMinutes: [1, 8],
    lines: {
      covering: [
        "Heads up {sender}, {sleeper} {sleeperIs} asleep. It's {sleeperTime} where they are. Give it about {wakeIn}.",
      ],
      contacts: {
        'voyager1-probe': [
          "{target}, your downlink window is booked for tomorrow. Please confirm. See you in {targetLag}.",
        ],
        ada: [
          "{target}, Goldstone has Mars on the dish for the next four hours. Anything urgent from the greenhouse?",
        ],
        lena: [
          "{target}, there's a Europa relay slot open tonight. Send your drill logs and I'll make room.",
        ],
      },
      ambient: [
        'Goldstone has Mars on the big dish for the next four hours. Get your messages in.',
        "Madrid antenna is down for maintenance. Everyone's fighting over Canberra.",
        'Reminder: Voyager gets one dish, once a day. It is not a chat partner.',
        'Rescheduled three missions this morning. A normal Tuesday.',
        'Mars is {lag:mars} away today. Plan your questions accordingly.',
        'Titan link is booked solid. Everyone wants to talk to the methane people.',
      ],
      reply: ["I'll find you a slot on the network, {sender}. Eventually."],
    },
  },
  {
    id: 'marcus',
    name: 'Marcus Hale',
    location: 'earth',
    role: 'Flight director',
    utcOffsetHours: -6, // Houston
    awake: [18, 10], // night shift
    ambientMeanHours: 7,
    replyDelayMinutes: [2, 10],
    lines: {
      covering: [
        "Night shift here. {sleeper} {sleeperIs} off and asleep, {sleeperTime} their time. Expect an answer in about {wakeIn}, plus light time.",
      ],
      contacts: {
        yusuf: [
          "{target}, relay drill starts now. Please acknowledge. Yes, I know it takes {targetLag}.",
          "{target}, your last status report was {targetLag} old when it got here. Anything new on Titan?",
        ],
        rafael: [
          "{target}, how is the Hab 3 seal holding up? Houston wants a report.",
        ],
      },
      ambient: [
        'Shift change in mission control. Fresh coffee, stale problems.',
        'Watching the Mars telemetry come in {lag:mars} after the fact, as usual.',
        'Voyager check-in is {lag:voyager1} each way now. We send, we go home, we check tomorrow.',
        'Briefing the new controllers. Lesson one: nobody out there can hear you panic in real time.',
        'All stations, all stations: nothing on fire today. Keep it that way.',
        '{localTime} in Houston. Night shift has the best coffee and the worst jokes.',
        'Running the outer system relay drills again. Titan, you never answer on time.',
      ],
      reply: ['Acknowledged, {sender}.', 'Go for that, {sender}.'],
    },
  },
  {
    id: 'ines',
    name: 'Ines Duarte',
    location: 'earth',
    role: 'Science podcast host',
    utcOffsetHours: 0, // Lisbon
    awake: [8, 24],
    ambientMeanHours: 8,
    replyDelayMinutes: [3, 15],
    lines: {
      covering: [
        "{sleeper} won't see this for a while, {sender}. It's {sleeperTime} there, so about {wakeIn}.",
      ],
      contacts: {
        theo: [
          "{target}, could I play some of your probe audio on the show?",
          "{target}, listeners keep asking whether you've found anything alive down there.",
        ],
        mara: [
          "{target}, would you come on the show to talk about medicine at minus 180 degrees?",
        ],
      },
      ambient: [
        'Recording an interview with Europa today. Each question takes over an hour to answer.',
        'New episode is up: "What does it feel like to live 20 light-minutes from home?"',
        'Listener question: can Mars and Earth ever have a real-time phone call? Short answer, no.',
        'Booking guests for next week. Titan says yes, probably, in about three hours.',
        'Editing a Mars interview. Each answer arrives {lag:mars} after the question. So much dead air to cut.',
      ],
      question: ["Ooh, can I use that question on the show, {sender}?"],
    },
  },

  // Moon
  {
    id: 'kenji',
    name: 'Kenji Arai',
    location: 'moon',
    role: 'Regolith miner, Shackleton base',
    awake: [6, 22],
    ambientMeanHours: 6,
    replyDelayMinutes: [0.5, 5],
    lines: {
      contacts: {
        ada: [
          "{target}, enjoy waiting {targetLag} for this. My messages to Earth take a second.",
        ],
        rafael: [
          "{target}, our airlock filters are clogged with dust too. What are you using on {there}?",
        ],
      },
      ambient: [
        'Dust in everything again. The airlock filters are a joke.',
        "Earthrise over the crater rim. Never gets old, even if it doesn't move.",
        'Hit a good ice seam today. Water for a week.',
        'Talking to Earth is basically instant from here. Feels like cheating compared to Mars.',
        'Shift over. Fourteen days of daylight left, then fourteen days of night.',
        'Rover number two threw a track again. Walking it back to the hangar.',
      ],
      reply: ["Ha. Spoken like someone who hasn't shovelled regolith all day."],
    },
  },
  {
    id: 'femi',
    name: 'Femi Okafor',
    location: 'moon',
    role: 'Far-side radio astronomer',
    awake: [16, 8], // night shift
    ambientMeanHours: 9,
    replyDelayMinutes: [2, 12],
    lines: {
      covering: [
        "{sleeper} {sleeperIs} asleep. Station time {localTime}. Up in about {wakeIn}; I'll leave a note on the airlock.",
      ],
      contacts: {
        theo: [
          "{target}, I picked up Jupiter radio bursts again. Anything strange on your end?",
        ],
        noor: [
          "{target}, Mars looked bright from the far side tonight. How's the view from down there?",
        ],
      },
      ambient: [
        'Far side is gloriously quiet tonight. No radio noise from Earth at all.',
        "Relaying through the orbiter today. It's the only way anyone hears from me back here.",
        'Picked up Jupiter decametric bursts again. Like ocean waves on a speaker.',
        'Cleaned frost off the antenna feeds. Glamorous work.',
        'It is {localTime} station time and the telescopes are all mine.',
        'Long lunar night ahead. Batteries charged, telescopes pointed, kettle on.',
      ],
      question: ['Interesting. The sky over here might have an opinion on that.'],
    },
  },

  // Mars
  {
    id: 'ada',
    name: 'Ada Kowalczyk',
    location: 'mars',
    role: 'Hydroponics tech, Jezero',
    awake: [6, 22],
    ambientMeanHours: 6,
    replyDelayMinutes: [1, 8],
    lines: {
      contacts: {
        kenji: [
          "{target}, how's lunar farming going? Still no tomatoes up there?",
        ],
        priya: [
          "{target}, any chance of extra dish time? The seed catalogue upload is huge.",
        ],
      },
      ambient: [
        'Tomatoes are finally ripening. Do not ask what they cost per kilo.',
        'Dust storm on the horizon. Closing the greenhouse shutters.',
        'Sol 400-something. Lost count. The lettuce is thriving.',
        "Earth just sent us gardening advice that's {earthDelay} out of date. Thanks?",
        'Pollinating the peppers by hand again. Bees would be nice.',
        'Harvest count: 12 kg of potatoes. Everyone is getting potatoes.',
      ],
      reply: ["The plants say hi, {sender}. Well, they would if they could."],
    },
  },
  {
    id: 'rafael',
    name: 'Rafael Mendes',
    location: 'mars',
    role: 'Habitat engineer',
    awake: [18, 10], // night shift
    ambientMeanHours: 7,
    replyDelayMinutes: [2, 10],
    lines: {
      covering: [
        "Night shift here, {sender}. {sleeper} {sleeperIs} asleep until about {wakeTime} local, roughly {wakeIn} from now.",
      ],
      contacts: {
        marcus: [
          "{target}, any word on those valve gaskets? Hab 3 is leaking again.",
          "{target}, I need the seal spec sheet from Houston. No rush. Well, {targetLag} of rush.",
        ],
        yusuf: [
          "{target}, how do you keep seals working at minus 180 degrees on {there}?",
        ],
      },
      ambient: [
        'Pressure seal on Hab 3 is leaking again. Third time this month.',
        'Swapped a solar panel in a suit. Took four hours. Would take forty minutes on Earth.',
        'If anyone on Earth knows where the spare valve gaskets went, the round trip says do not answer quickly.',
        'Air scrubbers running at 98%. The other 2% is my problem.',
        'Printed a replacement hinge. Fits on the third try.',
        '{localTime} local. Just me and the air scrubbers on the night shift.',
        'Dust on the solar array again. Out with the brushes.',
      ],
      reply: ["I'll add that to the maintenance list, {sender}. It's a long list."],
    },
  },
  {
    id: 'noor',
    name: 'Noor Haddad',
    location: 'mars',
    role: 'Geologist',
    awake: [8, 24],
    ambientMeanHours: 8,
    replyDelayMinutes: [3, 15],
    lines: {
      contacts: {
        lena: [
          "{target}, ice cores against sediment cores. Whose layers are older?",
        ],
        femi: [
          "{target}, what does Mars look like from the Moon these days?",
        ],
      },
      ambient: [
        'Found layered sediment in the delta. Looks like an old shoreline.',
        'Sunset here is blue. Still unsettling after a year.',
        'Mars is {sunDistance} AU from the Sun today, for anyone keeping score.',
        'Core sample from 30 metres down. Lovely stripes.',
        'Spotted a dust devil crossing the crater floor. Must have been a kilometre tall.',
        'Labelled 40 rock samples today. They all look the same to everyone but me.',
      ],
      question: ['Rocks would know. Rocks always know.'],
    },
  },

  // Europa
  {
    id: 'lena',
    name: 'Lena Sorensen',
    location: 'europa',
    role: 'Ice driller',
    awake: [6, 22],
    ambientMeanHours: 7,
    replyDelayMinutes: [2, 12],
    lines: {
      contacts: {
        noor: [
          "{target}, found layering in the ice that reminded me of your sediment photos.",
        ],
        priya: [
          "{target}, drill logs are ready to send. Can you get us a relay slot?",
        ],
      },
      ambient: [
        'Drill is down another 40 metres. Fifteen kilometres to go.',
        'Jupiter fills half the sky. Radiation alarm reminds me not to look too long.',
        'Cracks in the ice shifted overnight. Tides from Jupiter, every three and a half days.',
        'Swapped the drill head. The old one is blunt as a spoon.',
        'Io went behind Jupiter an hour ago. Sky feels emptier without it.',
        'Ice core sample has layers like tree rings. Thousands of them.',
      ],
      reply: ["Sorry {sender}, the drill was loud. What'd you say? Oh wait, I can read it."],
    },
  },
  {
    id: 'theo',
    name: 'Theo Mbeki',
    location: 'europa',
    role: 'Ocean probe operator',
    awake: [18, 10], // night shift
    ambientMeanHours: 8,
    replyDelayMinutes: [3, 15],
    lines: {
      covering: [
        "{sleeper} {sleeperIs} asleep, {sender}. I'm on probe watch, but they'll see this in about {wakeIn}.",
      ],
      contacts: {
        ines: [
          "{target}, sending you some probe audio for the show. It takes {targetLag} to arrive, so no rush.",
        ],
        femi: [
          "{target}, got your burst data. Jupiter is loud from here too.",
        ],
      },
      ambient: [
        'Probe camera caught something moving. Probably a bubble. Probably.',
        'Sending today\'s ocean data to Earth. They\'ll see it in {earthDelay}.',
        'Salt readings are up again. The ocean is talking, we just need to listen.',
        'Tether is holding. Probe is 200 metres below the ice and cruising.',
        'Water temperature down there is just above freezing. Cosy, for Europa.',
        '{localTime} station time. The probe and I are the only ones up.',
      ],
      question: ["If the ocean knows, it isn't telling."],
    },
  },

  // Titan
  {
    id: 'yusuf',
    name: 'Yusuf Demir',
    location: 'titan',
    role: 'Methane lake surveyor',
    awake: [7, 23],
    ambientMeanHours: 7,
    replyDelayMinutes: [2, 12],
    lines: {
      contacts: {
        marcus: [
          "{target}, acknowledging the relay drill. Late, I know. The light takes {targetLag}.",
        ],
        rafael: [
          "{target}, the trick for seals out here is heated gaskets. Want the specs?",
        ],
      },
      ambient: [
        'Methane rain again. Slow, fat drops. Very peaceful.',
        'Boat survey on Kraken Mare today. Waves are tiny but they go on forever.',
        'Orange sky, orange ground, orange everything.',
        'Messages from Earth take {earthDelay}. I read the news like history.',
        'Saturn is hidden behind the haze again. I know it is up there somewhere.',
        'Tried flying with the wing suit in the dome. Low gravity, thick air. Best day this month.',
      ],
      reply: ['Noted from the shores of the methane sea, {sender}.'],
    },
  },
  {
    id: 'mara',
    name: 'Mara Quill',
    location: 'titan',
    role: 'Settlement medic',
    awake: [19, 11], // on call overnight
    ambientMeanHours: 9,
    replyDelayMinutes: [3, 15],
    lines: {
      covering: [
        "{sleeper} {sleeperIs} sleeping. Medic's orders: no waking people up for chat. About {wakeIn} to go, {sender}.",
      ],
      contacts: {
        ines: [
          "{target}, happy to do the episode. Expect every answer {targetLag} late.",
        ],
        ada: [
          "{target}, any fresh vegetables to spare? The clinic on {there} could use some vitamin C.",
        ],
      },
      ambient: [
        "Clinic's quiet. Everyone's too cold to get into trouble.",
        'On call. {localTime} and quiet, which is how I like it.',
        "Ordered supplies from Earth. They'll arrive in about seven years.",
        "Reminder: Titan's gravity is low but your bones still need the treadmill.",
        'Treated a frostbitten finger. Someone forgot their gloves at minus 180 degrees.',
        'Medical supplies inventory done. We are fine for now. Ask me again next year.',
      ],
      reply: ["Take care of yourself out there, {sender}. Doctor's orders."],
    },
  },

  // Voyager 1
  {
    id: 'voyager1-probe',
    name: 'Voyager 1',
    location: 'voyager1',
    role: 'Interstellar probe',
    ambientMeanHours: 12,
    replyDelayMinutes: [0.1, 1],
    ownLinesOnly: true,
    lines: {
      contacts: {
        priya: [
          "{target}: DOWNLINK REQUEST. ONE-WAY LIGHT TIME {targetLag}. AWAITING DISH ASSIGNMENT.",
        ],
      },
      ambient: [
        'TELEMETRY: distance from Sun {sunDistance} AU. All remaining instruments nominal.',
        'TELEMETRY: plasma wave instrument reports interstellar medium density stable.',
        'STATUS: power output declining as expected. Heaters reduced.',
        'STATUS: one-way light time to Earth {earthDelay}. Continuing outbound.',
      ],
      reply: ['ACK {sender}. Received {delay} after transmission. Reply ETA at {origin}: similar.'],
      question: ['QUERY RECEIVED FROM {origin} AFTER {delay}. UNABLE TO PARSE. CONTINUING OUTBOUND.'],
      greeting: ['HELLO {sender}. GREETINGS FROM {sunDistance} AU.'],
      remote: ['ACK. Signal from {origin} took {delay}. Round trip to answer: {roundTrip}.'],
    },
  },
];
