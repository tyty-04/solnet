/**
 * Solnet server: entry point.
 *
 * M2 plan (see docs/PLAN.md §5):
 * - Hold the authoritative ClockState and broadcast it on connect and on change.
 * - Accept `send` messages, compute `visibleAt` via @solnet/core, store in memory.
 * - Keep a min-heap of pending deliveries keyed by sim time; on each tick, push
 *   newly visible messages to clients stationed at each body.
 */

const PORT = Number(process.env.PORT ?? 8787);

console.log(`[solnet] server scaffold. Nothing to run yet (would listen on :${PORT}).`);
