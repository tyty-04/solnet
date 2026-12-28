# Solnet: Plan

> Working name. A simulation of what chat (and eventually "the internet") looks like once humanity is spread across the solar system and every message is bound by the speed of light.

## 1. The idea in one paragraph

Solnet is a multiplayer chat app where every user lives somewhere in the solar system: Earth, the Moon, Mars, Europa, Titan, or even aboard Voyager 1. Each location has a room. You can read and post in any room, but **nothing travels faster than light**. A message posted on Mars reaches Earth 3–22 minutes later depending on where the planets are in their orbits that day, reaches Titan more than an hour later, and reaches Voyager nearly a day later. The same conversation therefore unfolds in a *different order* for people in different places. A shared map shows planets moving in their orbits and messages crawling between them.

## 2. Goals

- **Portfolio:** a project that reads as *software engineering* (distributed systems, real-time networking, simulation, testing), with a visual demo that makes a good GIF.
- **Physically grounded:** real orbital positions and real light-travel delays, simplified only where the simplification is invisible to users.
- **Fun to poke at:** time acceleration so a demo doesn't take 20 minutes, and an obvious "whoa" moment when you watch your message travel.

### Non-goals (for v1)

- Accounts, passwords, moderation tooling
- Mobile app
- Scientific-grade accuracy (we want minutes-correct, not milliseconds-correct)
- Spacecraft other than Voyager 1

## 3. Core model (the key design decision)

**Messages don't have one delivery time. They have one *per location*.**

When a message is sent from body `A` at simulation time `t`, the server computes, for every body `B`, the time the light carrying it would reach `B`:

```
visibleAt[B] = t + lightTime(A at t  →  B at visibleAt[B])
```

(The receiver keeps moving while the signal is in flight, so this is solved by a few fixed-point iterations. In practice it converges in 2–3 steps.)

A user stationed at `B` sees the message when `simNow >= visibleAt[B]`. That one rule produces everything interesting:

- People on Mars see Earth's chat as it was ~15 minutes ago, and vice versa.
- Two people on different planets can each think they spoke first, and both be right from where they stand.
- "In transit" is just a message whose `visibleAt` for your location is in the future. The UI shows it as a pending packet with a countdown.

Since there are only a handful of bodies, storing one `visibleAt` per body per message is cheap and keeps reads trivial.

## 4. Scope

### v1: "Light lag chat"

| Area | What's in |
|---|---|
| Bodies | Inhabitable: Earth, Moon, Mars, Europa, Titan, Voyager 1. Map-only: Sun, Jupiter, Saturn (parents of Europa and Titan) |
| Orbits | Keplerian approximation for planets; moons as simple circular orbits around their parent; Voyager as linear extrapolation |
| Chat | One room per body; pick a display name and home body (stored locally, no accounts) |
| Delay | Per-body `visibleAt` as described above; live countdown for in-flight messages |
| Time | Server-authoritative simulation clock with a time-scale (e.g. 1×, 60×, 3600×) |
| Map | 2D top-down solar system with moving bodies and travelling message "packets" |
| Deploy | Public URL on a free host; linked from the portfolio with a case study |

### v2+: Ideas, roughly in order

1. **Solar conjunction blackouts.** When the Sun sits between two bodies (within a few degrees), the direct link is down.
2. **Relays and store-and-forward routing.** Add relay satellites; route messages hop-by-hop over a link graph that changes over time (in the style of NASA's Delay-Tolerant Networking / Contact Graph Routing). Messages may wait at a relay for a link to open.
3. **Bandwidth limits and queues.** Links have capacity; big messages and busy links cause queuing.
4. **"The interplanetary web."** Each planet keeps its own cached copy of a shared page or wiki that syncs with Earth on a delay. Explore conflict resolution (e.g. CRDTs) when two planets edit the same thing.
5. More bodies: Venus orbiters, Ceres, Enceladus, Ganymede; New Horizons.

## 5. Architecture

```
┌──────────────────────┐        WebSocket         ┌───────────────────────────┐
│ apps/web             │  ◀──────────────────────▶ │ apps/server               │
│ React + Vite         │   clock sync, messages,   │ Node + ws                 │
│ - room UI            │   send requests           │ - authoritative sim clock │
│ - solar-system map   │                           │ - message store           │
│ - local sim clock    │                           │ - delivery scheduler      │
└──────────┬───────────┘                           └─────────────┬─────────────┘
           │                                                     │
           └──────────────► packages/core ◄──────────────────────┘
                            - bodies & orbital elements
                            - position(body, t)
                            - lightTime(a, b, t)
                            - sim clock math
                            - protocol types (shared message schema)
```

**Why a shared `core` package:** the client needs orbital positions to draw the map and animate packets; the server needs the same math to compute `visibleAt`. Using one implementation means the map and the delivery times can never disagree.

### Simulation clock

- The server owns `{ epochSimTime, epochRealTime, scale }`.
- `simNow = epochSimTime + (realNow − epochRealTime) × scale`
- Clients receive that tuple on connect and on every change, then compute `simNow` locally every frame. There's no per-frame network traffic.
- Changing the scale re-anchors the epoch, so time never jumps backwards.
- Open question: is time-scale global (everyone shares one universe) or per-session? **Leaning global**, since that's the whole point of a shared simulation, with a small set of preset speeds.

### Delivery

- `visibleAt` values are stored in **simulation time**, so changing the time-scale "just works": nothing needs to be rescheduled.
- The server keeps pending deliveries in a min-heap keyed by the earliest `visibleAt`. On each tick it pushes newly visible messages to connected clients at each location.
- Clients also know every in-flight message's `visibleAt`, so countdowns and packet animations run locally.

### Storage

- **M2:** in memory (restart = empty universe). Fine for development.
- **Before launch:** Postgres (e.g. Neon or Render free tier) or SQLite on a persistent volume. Decide when choosing a host.

### Protocol sketch (WebSocket, JSON)

| Direction | Type | Payload |
|---|---|---|
| S→C | `clock` | `{ epochSimTime, epochRealTime, scale }` |
| S→C | `snapshot` | recent messages incl. `visibleAt` per body |
| C→S | `send` | `{ room, body, author, text }` |
| S→C | `message` | full message incl. `sentAt`, `origin`, `visibleAt` |
| C→S | `setScale` | `{ scale }` (v1: dev-only / restricted) |

## 6. Physics notes

- **Planets:** JPL's *Approximate Positions of the Planets* (Standish) Keplerian elements with linear rates, valid 1800–2050. Solve Kepler's equation with Newton's method. Heliocentric ecliptic coordinates in AU.
- **Moon / Europa / Titan:** circular orbits around the parent with real radius and period. The light-time contribution is seconds; it's mostly there so they visibly orbit on the map.
- **Voyager 1:** position at a reference date plus constant velocity (~3.6 AU/yr outward). Good to well under a light-minute for decades.
- **Light time:** `distance_AU × 499.005 s` (1 AU ≈ 499 light-seconds).
- **Validation:** unit tests comparing a few dates against JPL Horizons values. Target: Earth–Mars light time within ~1%.

Sanity numbers for tests and copy:

| Link | One-way light time |
|---|---|
| Earth ↔ Moon | ~1.3 s |
| Earth ↔ Mars | ~3 to ~22 min |
| Earth ↔ Jupiter (Europa) | ~33 to ~54 min |
| Earth ↔ Saturn (Titan) | ~67 to ~92 min |
| Earth ↔ Voyager 1 | ~23+ hours (and growing) |

## 7. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | **Scaffold** (this) | Repo layout, tooling, plan, stub files |
| M1 | **Sim core** | `position()`, `lightTime()`, `visibleAt()` implemented and tested against Horizons spot checks |
| M2 | **Server** | Sim clock, in-memory store, WebSocket protocol, delivery scheduler; testable with a script |
| M3 | **Chat UI** | Pick name and home body, rooms, live in-transit countdowns |
| M4 | **Map** | Orbiting bodies and animated message packets |
| M5 | **Ship it** | Persistent storage, deploy, README with GIF, portfolio case study |
| v2 | Blackouts, relays and routing | See §4 |

## 8. Open questions

- **Name.** "Solnet" is a placeholder.
- **Rooms:** one per body (v1), or topic rooms that exist "everywhere" with per-location delay? Per-body is simpler and more legible on the map.
- **Can you move?** E.g. "travel" to Mars, which takes months of sim time. Probably v2+.
- **Time-scale control:** who can change it on the public deployment? Probably fixed presets that cycle, or admin-only.
- **Abuse:** a public, anonymous chat needs at least rate limiting and a length cap before launch.

## 9. Tech choices

- **Language:** TypeScript everywhere (shared types across client, server and core)
- **Monorepo:** npm workspaces (`apps/*`, `packages/*`)
- **Web:** React + Vite; map in `<canvas>` (2D first, Three.js only if 3D is ever worth it)
- **Server:** Node + `ws`
- **Tests:** Vitest
- **Hosting:** Render / Fly.io / Railway free tier for the server (may sleep when idle); static front end can live on the same host or on Netlify/Vercel
