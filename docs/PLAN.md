# Solnet: Project Plan

Solnet is a simulation of chat across a colonized solar system. The user is stationed at one location (Earth, the Moon, Mars, Europa, Titan or Voyager 1) and can read and post in a chat room at every location. Every message travels at the speed of light, so it becomes visible at each location only after light from the sender could have reached it. Each location is populated by a few simulated residents who post and reply under the same light-speed rules. A map shows bodies moving in their orbits and messages travelling between them. The user controls the simulation clock.

Online multiplayer is planned for a later version (§1.3) and the architecture keeps it possible (§3).

## 1. Scope

### 1.1 In scope for v1

| Area | Requirement |
|---|---|
| Locations | Inhabitable: Earth, Moon, Mars, Europa, Titan, Voyager 1. Shown on map only: Sun, Jupiter, Saturn |
| Orbits | Planets use Keplerian elements; moons use circular orbits around their parent; Voyager 1 uses linear extrapolation |
| User | Picks a display name and a home location at setup |
| Rooms | One room per inhabitable location. The user can read and post in any room. A room shows only the messages that have reached the user's location |
| Delay | Each message has a per-location `visibleAt` time. A message is shown at a location only once the simulation clock reaches that time |
| Delivery | The user's own messages to another location show a countdown to their arrival there, then the arrival time. Incoming messages are not shown in rooms until they arrive: the user can't know they were sent |
| Residents | 2–3 scripted residents per inhabitable location who post on their own and reply to messages once they arrive (§4) |
| Time | User-controlled simulation clock: pause, and preset time scales |
| Map | 2D top-down view of the solar system with moving bodies and travelling message packets (the one place messages in flight are visible) |
| Saving | Universe state saved in the browser's local storage; reset option |
| Deploy | Static site at `solnet.tylerseisner.com` on a free host. No backend |

### 1.2 Out of scope for v1

- Online multiplayer, accounts, any backend
- LLM-generated resident dialogue
- Mobile app
- Precision beyond minutes for light-travel times
- Spacecraft other than Voyager 1
- The user changing location after setup

### 1.3 Later versions (v2+)

1. **LLM-driven residents:** an LLM generates replies from each resident's profile and the room history as seen from their location. Plugs into the resident response interface (§4.4).
2. **Online lobbies:** a user creates a session and invites others. Each session has its own universe and clock, controlled by the host. `apps/server` hosts the same engine and clients connect to it over WebSocket (§3.3).
3. **Solar conjunction blackouts:** the direct link between two bodies is down when the Sun is within a few degrees of the line between them.
4. **Relays and store-and-forward routing:** relay satellites; hop-by-hop routing over a link graph that changes over time (Delay-Tolerant Networking / Contact Graph Routing). Messages can wait at a relay until a link opens.
5. **Bandwidth limits and queues:** links have a capacity; large messages and busy links queue.
6. **Shared delayed documents:** each location keeps a local copy of a shared page that syncs with Earth on a delay, with conflict resolution (e.g. CRDTs) for concurrent edits.
7. **More bodies:** Venus orbiters, Ceres, Enceladus, Ganymede, New Horizons.
8. **Travel:** the user moves between locations, taking months of simulation time.
9. **Start date:** choose when a new universe begins (orbit data is valid 1800–2050), with presets such as "Mars at its closest" (~3 light-minutes) and "Mars behind the Sun" (~22 light-minutes). New universes currently start at today's date.

## 2. Core model

A message does not have one delivery time. It has one per location.

When a message is sent from body `A` at simulation time `t`, the engine computes, for every body `B`:

```
visibleAt[B] = t + lightTime(A at t  →  B at visibleAt[B])
```

`B` keeps moving while the signal is in flight, so `visibleAt[B]` is solved by fixed-point iteration (2–3 iterations are expected to converge).

A message is visible at `B` when `simNow >= visibleAt[B]`. A message whose `visibleAt` for the user's location is in the future is "in transit".

All `visibleAt` values are stored with the message (one per body). Residents follow the same rule: a resident at `B` can react to a message only after `visibleAt[B]`.

## 3. Architecture

```
packages/core     physics and clock math (no state)
                  - bodies & orbital elements
                  - position(body, t)
                  - lightTime(a, b, t), visibleAt solver
                  - sim clock math

packages/engine   the universe (state, no I/O, no DOM)
                  - message store
                  - event queue keyed by simulation time
                  - residents and scheduler
                  - advanceTo(simTime), send(...), serialize/load

apps/web          React + Vite client
                  - talks to a Universe interface
                  - LocalUniverse: runs the engine in the browser (v1)
                  - rooms UI, time controls, solar-system map

apps/server       stub; unused until online lobbies (v2)
```

`packages/core` is the only implementation of the orbital and light-time math. The map and the engine both use it, so the map's packets and the actual arrival times cannot disagree.

### 3.1 Simulation clock

- The clock is `{ epochSimTime, epochRealTime, scale }`, with `simNow = epochSimTime + (realNow − epochRealTime) × scale`.
- Changing the scale or pausing re-anchors the epoch to the current `simNow`, so simulation time never goes backwards.
- Time scale presets: paused, 1×, 60×, 600×, 3600×, 86400×.
- A new universe starts at the current real date, with one simulated day of history run beforehand so rooms already have conversations. That history is marked as read.
- Simulation time stops while the page is closed or its tab is hidden, and resumes at the same speed.

### 3.2 Engine

- All future happenings are events in one priority queue keyed by simulation time: message arrivals at each location, resident replies, and resident ambient posts.
- `advanceTo(simTime)` processes every event up to `simTime` in order. The client calls it each frame with `simNow`. At high time scales a single call may process many events; the result is the same as processing them one at a time.
- Events are stored in simulation time, so changing the time scale requires no rescheduling.
- Randomness comes from a seeded generator stored in the universe state. The same seed, inputs and times produce the same history.
- The engine emits change notifications (new message, message arrived at a location) that the UI subscribes to.
- `serialize()` and `load()` convert the full state (clock, messages, event queue, RNG state) to and from JSON for local storage.

### 3.3 Universe interface

`apps/web` depends only on a `Universe` interface (send a message, read rooms as seen from a location, subscribe to changes, control the clock). In v1 it is implemented by `LocalUniverse`, which wraps the engine. Online lobbies later add a `RemoteUniverse` that implements the same interface over WebSocket, with the engine running in `apps/server`.

## 4. Residents

### 4.1 Residents

Each inhabitable location has 2–3 residents, defined in data files. A resident has:

- name, location and a short role (e.g. "hydroponics tech", "mission controller")
- line pools: ambient posts, greetings, replies to questions, replies that comment on the delay, location-specific flavour
- behaviour settings: how often they post, how likely they are to reply, how long they take to reply

Voyager 1 has one resident: the probe itself, which posts telemetry-style messages.

### 4.2 Behaviour

- **Ambient posts:** each resident schedules its next post at a random interval (from the seeded generator) in simulation time.
- **Replies:** when a message becomes visible at a resident's location, the resident may reply. A resident named in the message always replies. The reply is sent from the resident's location after a reply delay (simulation seconds to minutes), and then travels at light speed like any other message.
- **Delay awareness:** replies to messages from other locations can mention how long the message took to arrive, using the actual light time.
- **Loop limits:** Residents reply to other residents only up to a fixed chain depth (2), and each room has a cap on resident replies per window of simulation time (6 per hour).
- **One reply at a time:** a resident with a reply already pending in a room doesn't start another there.
- **User messages:** when a user message reaches a room's own location, one resident there always replies (preferably one who is awake) and the others sometimes join in.
- **Day and night:** each resident has waking hours on their local clock, and each settlement has one night-shift resident so someone is always awake. Posts that would fall during sleep move to after waking; messages that arrive during sleep are answered after waking, sometimes with a "just woke up" line. Local clocks:
  - Earth: each resident's own time zone (Goldstone, Houston, Lisbon).
  - Mars: local mean solar time at Jezero crater, from Mars Coordinated Time; a sol is 24h 39m, so Mars schedules drift against Earth's.
  - Moon, Europa, Titan: a 24-hour station clock on UTC (their solar days, 3.5 to 29.5 Earth days, are too long to live by).
  - Voyager 1: always awake.
- **Messages to contacts:** each resident has two or three contacts at other locations, with lines written for each. About a third of their unprompted posts (`directedChance`) go to a contact instead, posted in the contact's room and addressed to them. The contact replies, addressed back, and the sender answers once more (the chain-depth limit ends it). If a resident has nothing fresh to say to the chosen contact, they make an ordinary post instead.
- **Addressing:** a message is *for* a resident if it is addressed to them (resident messages) or names them (user messages). Residents naming each other in passing, as in a covering note, doesn't count. A resident always answers each message that is for them, after waking if asleep.
- **Covering for sleepers:** when a message is for a resident who is asleep, an awake resident at that location replies within minutes saying who is asleep, their local time and how long until they wake. Night-shift residents and every Earth resident have their own lines for this; others use shared ones. The sleeper answers the original sender after waking, never the covering note.
- **Catching up:** residents answer user messages and messages addressed to them that arrived while they slept; other chatter between residents is answered only by residents who are awake.

### 4.3 Text generation (v1)

Template-based. A line is chosen from the relevant pool (ambient, reply, question, greeting, "remote" for replies that comment on the delay, or "late" for replies after waking) and placeholders are filled in: `{sender}`, `{origin}`, `{here}`, `{delay}`, `{roundTrip}`, `{sunDistance}`, `{earthDelay}`, `{lag:<body>}` and `{localTime}`. A line is skipped if any version of it (whatever its placeholder values) appears among the room's recent messages or the resident's own recent posts; if all are recent, the one used longest ago is chosen. No network calls.

### 4.4 Response interface

Resident text comes from a `ResponseSource` interface: given the resident, the trigger (ambient; directed, with the contact; or reply, with the message being answered and anyone being covered for), the current time, recent texts and the universe's seeded random generator, it returns the text, or `null` for a directed trigger when there's nothing fresh to say. v1 has `TemplateResponseSource`.

The interface is synchronous, which keeps the engine deterministic. An LLM-backed source (v2) will need an asynchronous step: request the text when the reply is scheduled and post it when both the reply time has come and the text is ready.

## 5. Physics

- **Planets:** JPL *Approximate Positions of the Planets* (Standish) Keplerian elements with linear rates, valid 1800–2050. Kepler's equation is solved with Newton's method. Heliocentric ecliptic coordinates in AU.
- **Moon, Europa, Titan:** circular orbits around the parent using real orbital radius and period.
- **Voyager 1:** position at a reference date plus constant velocity (~3.6 AU/yr outward).
- **Light time:** `distance_AU × 499.005 s`.
- **Accuracy target:** Earth–Mars light time within 1% of JPL Horizons at the tested dates.

Expected ranges, used in tests:

| Link | One-way light time |
|---|---|
| Earth ↔ Moon | ~1.3 s |
| Earth ↔ Mars | ~3 to ~22 min |
| Earth ↔ Jupiter (Europa) | ~33 to ~54 min |
| Earth ↔ Saturn (Titan) | ~67 to ~92 min |
| Earth ↔ Voyager 1 | ~23+ hours (increasing) |

## 6. Milestones and tasks

### M0: Scaffold (done)
- [x] Monorepo layout with npm workspaces (`apps/*`, `packages/*`)
- [x] TypeScript config, stub files, README, plan

### M1: Simulation core (`packages/core`) (done)
- [x] Body definitions and orbital elements (`bodies.ts`)
- [x] `position(body, t)` for planets, moons and Voyager 1 (`orbits.ts`)
- [x] `lightTime(a, b, t)` and `visibleAt` solver (`lightTime.ts`)
- [x] Simulation clock math, including pause and re-anchoring (`clock.ts`)
- [x] Vitest tests: Horizons spot checks and the ranges in §5

**Done when:** all core functions are implemented and tests pass.

### M2: Engine and residents (`packages/engine`) (done)
- [x] Create the package; move shared message types out of `core/protocol.ts`
- [x] Message store and per-location visibility queries
- [x] Event queue and `advanceTo(simTime)`
- [x] `send()` computing `visibleAt` for every body
- [x] Seeded random generator in universe state
- [x] Resident data for every location
- [x] Resident scheduler: ambient posts, replies, loop limits
- [x] `TemplateResponseSource`
- [x] `serialize()` / `load()`
- [x] Tests: delivery order across locations, resident replies arrive after the round-trip light time, the same seed gives the same history, a single large `advanceTo` matches many small ones

**Done when:** a test script can run a universe for a simulated day and print a correct, repeatable transcript for each location. (`npm run demo -w @solnet/engine`)

### M3: Chat UI (`apps/web`) (done)
- [x] `LocalUniverse` (`apps/web/src/game`): clock, engine, saving, unread counts; no React. A `RemoteUniverse` for online lobbies will match its public API
- [x] Setup screen: display name and home location
- [x] Room list (light delay from home, unread counts) and room view (as seen from the user's location, with residents' awake/asleep status and local time)
- [x] Delivery status on the user's own messages: countdown to arrival at the room's location, then arrival time. Incoming messages stay hidden until they arrive
- [x] Sending messages
- [x] Time controls: pause and scale presets
- [x] Save to and load from local storage; reset ("New universe")

**Done when:** the user can post in another location's room and see a resident reply arrive after the round-trip delay, at any time scale, and the state survives a page reload.

### M4: Map
- [x] Canvas-based 2D solar-system view: beside the chat on wide screens, a "Map" entry in the room list on narrow ones; clicking a location opens its room
- [x] Bodies drawn at `position(body, simNow)`, with distance from the Sun on a log scale, moons drawn apart from their planets and Voyager 1 pinned near the edge in its true direction
- [x] Animated packets for in-flight messages, from where each was sent to its room's location; the user's own carry a countdown
- [x] Current simulation date and time scale shown (top bar, beside the map); a dashed line shows the light delay to the selected room
- [x] Labels placed so they don't overlap; secondary labels are left out when the map is crowded

**Done when:** packets arrive on the map at the same moment the message appears in the destination room.

### M5: Release
- [x] Production build of `apps/web` as a static site
- [x] New Netlify site linked to the GitHub repo; deploys on push to `main`
- [x] `netlify.toml`: build command `npm run build -w @solnet/web`, publish directory `apps/web/dist`
- [x] Custom domain `solnet.tylerseisner.com` (automatic if the domain uses Netlify DNS; otherwise CNAME `solnet` → `<site>.netlify.app`), HTTPS enabled
- [x] Update README with usage instructions and a screenshot

**Done when:** the app runs at `https://solnet.tylerseisner.com` with no backend.

### v2+
- [ ] Items in §1.3

## 7. Tech stack

| Area | Choice |
|---|---|
| Language | TypeScript across all packages |
| Monorepo | npm workspaces |
| Web | React + Vite; map drawn on `<canvas>` |
| Tests | Vitest |
| Hosting | Netlify (separate site from the main tylerseisner.com site), served at `solnet.tylerseisner.com` |
| Server (v2) | Node 22+ with `ws` |

## 8. Open questions

| Question | v1 default until decided |
|---|---|
| Final project name | "Solnet" |
| Can the user change their display name or reset into a new location without wiping the universe | No; changing either means resetting |
| Do residents at one location talk to residents at other locations | Yes, up to the chain-depth limit in §4.2 |
| Replies between contacts use the general reply pools, so they can be generic ("Ha, fair point.") | Acceptable for v1; pair-specific replies or LLM residents later |
| Residents messaging the user (follow-ups from residents the user has talked to) | Later goal; not in v1 |
| Resident volume at high time scales: ~60–80 posts per simulated day means dozens per real second at 86400× | Unchanged; rooms keep the newest 300 delivered messages. Revisit in M3 once it can be seen in the UI |
