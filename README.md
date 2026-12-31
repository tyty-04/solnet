# Solnet

*Working name.* A single-player simulation of chat across a colonized solar system: every location has a room, and every message travels at the speed of light. A message from Mars reaches Earth 3–22 minutes later depending on the day, and Voyager 1 about a day later. Each location has simulated residents who post and reply under the same rules.

**Play it at [solnet.tylerseisner.com](https://solnet.tylerseisner.com).**

![Solnet: the Mars room beside the solar-system map, with a message on its way from Earth](docs/images/screenshot.png)

> **Status:** v1 (milestones M1–M5) complete. See [docs/PLAN.md](docs/PLAN.md) for the design and roadmap.

## How to play

1. Pick a name and where you're stationed: Earth, the Moon, Mars, Europa, Titan or Voyager 1.
2. Open any location's room from the list. The number beside each room is how long light takes to get there from you, right now.
3. Post a message. It shows when it will arrive; nobody there sees it until then, and any reply takes just as long to come back.
4. Name a resident to get their attention. If they're asleep, whoever is on night shift will tell you when to expect an answer.
5. Use the speed controls (real time up to 1 day per second) to skip ahead. Time stops while the game is closed.
6. Watch the map: every light is a message in flight. Click a location on it to open its room.

The game is saved in your browser. **New universe** starts over.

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
npm run build -w @solnet/web     # static site in apps/web/dist
```

## Deployment

Netlify builds and publishes the site on every push to `main`, using [netlify.toml](netlify.toml). There is no backend.
