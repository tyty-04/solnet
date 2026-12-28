# Solnet: Project Plan

Solnet is a single-player simulation of chat across a colonized solar system. The player is stationed at one location (Earth, the Moon, Mars, Europa, Titan or Voyager 1) and can read and post in a chat room at every location. Every message travels at the speed of light, so it becomes visible at each location only after light from the sender could have reached it. Each location is populated by a few simulated residents (NPCs) who post and reply under the same light-speed rules. A map shows bodies moving in their orbits and messages travelling between them. The player controls the simulation clock.

Online multiplayer is planned for a later version (§1.3) and the architecture keeps it possible (§3).

## 1. Scope

### 1.1 In scope for v1

| Area | Requirement |
|---|---|
| Locations | Inhabitable: Earth, Moon, Mars, Europa, Titan, Voyager 1. Shown on map only: Sun, Jupiter, Saturn |
| Orbits | Planets use Keplerian elements; moons use circular orbits around their parent; Voyager 1 uses linear extrapolation |
| Player | Picks a display name and a home location at setup |
| Rooms | One room per inhabitable location. The player can read and post in any room. A room shows only the messages that have reached the player's location |
| Delay | Each message has a per-location `visibleAt` time. A message is shown at a location only once the simulation clock reaches that time |
| In transit | Messages not yet visible at the player's location are shown as pending, with a countdown |
| NPCs | 2–3 scripted residents per inhabitable location who post on their own and reply to messages once they arrive (§4) |
| Time | Player-controlled simulation clock: pause, and preset time scales |
| Map | 2D top-down view of the solar system with moving bodies and travelling message packets |
| Saving | Universe state saved in the browser's local storage; reset option |
| Deploy | Static site at `solnet.tylerseisner.com` on a free host. No backend |

### 1.2 Out of scope for v1

- Online multiplayer, accounts, any backend
- LLM-generated NPC dialogue
- Mobile app
- Precision beyond minutes for light-travel times
- Spacecraft other than Voyager 1
- The player changing location after setup

### 1.3 Later versions (v2+)

1. **LLM-driven NPCs:** an LLM generates NPC replies from each resident's profile and the room history as seen from their location. Plugs into the NPC response interface (§4.4).
2. **Online lobbies:** a player creates a session and invites others. Each session has its own universe and clock, controlled by the host. `apps/server` hosts the same engine and clients connect to it over WebSocket (§3.3).
3. **Solar conjunction blackouts:** the direct link between two bodies is down when the Sun is within a few degrees of the line between them.
4. **Relays and store-and-forward routing:** relay satellites; hop-by-hop routing over a link graph that changes over time (Delay-Tolerant Networking / Contact Graph Routing). Messages can wait at a relay until a link opens.
5. **Bandwidth limits and queues:** links have a capacity; large messages and busy links queue.
6. **Shared delayed documents:** each location keeps a local copy of a shared page that syncs with Earth on a delay, with conflict resolution (e.g. CRDTs) for concurrent edits.
7. **More bodies:** Venus orbiters, Ceres, Enceladus, Ganymede, New Horizons.
8. **Travel:** the player moves between locations, taking months of simulation time.

## 2. Core model

A message does not have one delivery time. It has one per location.

When a message is sent from body `A` at simulation time `t`, the engine computes, for every body `B`:

```
visibleAt[B] = t + lightTime(A at t  →  B at visibleAt[B])
```

`B` keeps moving while the signal is in flight, so `visibleAt[B]` is solved by fixed-point iteration (2–3 iterations are expected to converge).

A message is visible at `B` when `simNow >= visibleAt[B]`. A message whose `visibleAt` for the player's location is in the future is "in transit".

All `visibleAt` values are stored with the message (one per body). NPCs follow the same rule: an NPC at `B` can react to a message only after `visibleAt[B]`.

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
                  - NPC residents and scheduler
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
- A new universe starts at the current real date.

### 3.2 Engine

- All future happenings are events in one priority queue keyed by simulation time: message arrivals at each location, NPC replies, and NPC ambient posts.
- `advanceTo(simTime)` processes every event up to `simTime` in order. The client calls it each frame with `simNow`. At high time scales a single call may process many events; the result is the same as processing them one at a time.
- Events are stored in simulation time, so changing the time scale requires no rescheduling.
- Randomness comes from a seeded generator stored in the universe state. The same seed, inputs and times produce the same history.
- The engine emits change notifications (new message, message arrived at a location) that the UI subscribes to.
- `serialize()` and `load()` convert the full state (clock, messages, event queue, RNG state) to and from JSON for local storage.

### 3.3 Universe interface

`apps/web` depends only on a `Universe` interface (send a message, read rooms as seen from a location, subscribe to changes, control the clock). In v1 it is implemented by `LocalUniverse`, which wraps the engine. Online lobbies later add a `RemoteUniverse` that implements the same interface over WebSocket, with the engine running in `apps/server`.

## 4. NPCs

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
- **Loop limits:** NPCs reply to other NPCs only up to a fixed chain depth, and each room has a cap on NPC replies per window of simulation time.

### 4.3 Text generation (v1)

Template-based. A line is chosen from the relevant pool and placeholders are filled in (`{sender}`, `{origin}`, `{delay}`, `{localTime}`). No network calls.

### 4.4 Response interface

NPC text comes from a `ResponseSource` interface: given the resident, the trigger (ambient or reply), and the messages visible at the resident's location, it returns the text. v1 has `TemplateResponseSource`. An LLM-backed source can replace it later without changing the scheduler.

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

### M1: Simulation core (`packages/core`)
- [ ] Body definitions and orbital elements (`bodies.ts`)
- [ ] `position(body, t)` for planets, moons and Voyager 1 (`orbits.ts`)
- [ ] `lightTime(a, b, t)` and `visibleAt` solver (`lightTime.ts`)
- [ ] Simulation clock math, including pause and re-anchoring (`clock.ts`)
- [ ] Vitest tests: Horizons spot checks and the ranges in §5

**Done when:** all core functions are implemented and tests pass.

### M2: Engine and NPCs (`packages/engine`)
- [ ] Create the package; move shared message types out of `core/protocol.ts`
- [ ] Message store and per-location visibility queries
- [ ] Event queue and `advanceTo(simTime)`
- [ ] `send()` computing `visibleAt` for every body
- [ ] Seeded random generator in universe state
- [ ] Resident data for every location
- [ ] NPC scheduler: ambient posts, replies, loop limits
- [ ] `TemplateResponseSource`
- [ ] `serialize()` / `load()`
- [ ] Tests: delivery order across locations, NPC replies arrive after the round-trip light time, the same seed gives the same history, a single large `advanceTo` matches many small ones

**Done when:** a test script can run a universe for a simulated day and print a correct, repeatable transcript for each location.

### M3: Chat UI (`apps/web`)
- [ ] `Universe` interface and `LocalUniverse`
- [ ] Setup screen: display name and home location
- [ ] Room list and room view (as seen from the player's location)
- [ ] In-transit messages with live countdowns
- [ ] Sending messages
- [ ] Time controls: pause and scale presets
- [ ] Save to and load from local storage; reset

**Done when:** the player can post in another location's room and see an NPC reply arrive after the round-trip delay, at any time scale, and the state survives a page reload.

### M4: Map
- [ ] Canvas-based 2D solar-system view
- [ ] Bodies drawn at `position(body, simNow)`
- [ ] Animated packets for in-flight messages
- [ ] Current simulation date and time scale shown

**Done when:** packets arrive on the map at the same moment the message appears in the destination room.

### M5: Release
- [ ] Production build of `apps/web` as a static site
- [ ] New Netlify site linked to the GitHub repo; deploys on push to `main`
- [ ] `netlify.toml`: build command `npm run build -w @solnet/web`, publish directory `apps/web/dist`
- [ ] Custom domain `solnet.tylerseisner.com` (automatic if the domain uses Netlify DNS; otherwise CNAME `solnet` → `<site>.netlify.app`), HTTPS enabled
- [ ] Update README with usage instructions and a screenshot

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
| Can the player change their display name or reset into a new location without wiping the universe | No; changing either means resetting |
| Do NPCs at one location talk to NPCs at other locations | Yes, up to the chain-depth limit in §4.2 |
