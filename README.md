# Solnet

*Working name.* A single-player simulation of chat across a colonized solar system: every location has a room, and every message travels at the speed of light. A message from Mars reaches Earth 3–22 minutes later depending on the day, and Voyager 1 about a day later. Each location has simulated residents who post and reply under the same rules.

> **Status:** simulation core (M1), engine with NPCs (M2), chat UI (M3) and solar-system map (M4) done; release on Netlify (M5) is next. See [docs/PLAN.md](docs/PLAN.md) for the design and roadmap.

## Layout

```
apps/
  web/      React + Vite client: rooms, chat, time controls, solar-system map
  server/   Stub for online lobbies (v2); unused in v1
packages/
  core/     Simulation math: orbits, light time, clock
  engine/   The universe: messages, light-speed delivery, NPC residents
docs/
  PLAN.md   Design and milestones
```

## Getting started

Requires Node 22.12+.

```sh
npm install
npm run dev:web                  # play at http://localhost:5173
npm test                         # all tests
npm run demo -w @solnet/engine   # print a simulated day of chat
```
