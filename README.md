# Solnet

*Working name.* A multiplayer chat simulation of a colonized solar system: every location has a room, and every message travels at the speed of light. A message from Mars reaches Earth 3–22 minutes later depending on the day, and Voyager 1 nearly a day later.

> **Status:** scaffold only (milestone M0). Nothing works yet. See [docs/PLAN.md](docs/PLAN.md) for the design and roadmap.

## Layout

```
apps/
  web/      React + Vite client: rooms, chat, solar-system map
  server/   Node + WebSocket server: sim clock, message store, delivery
packages/
  core/     Shared simulation math (orbits, light time, clock) and protocol types
docs/
  PLAN.md   Design and milestones
```

## Getting started

Requires Node 22.12+.

```sh
npm install
npm run dev:server   # once M2 lands
npm run dev:web      # once M3 lands
npm test             # once M1 lands
```
