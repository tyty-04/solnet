/**
 * Solnet server: stub for online lobbies (v2). Unused in v1, which runs
 * entirely in the browser. See docs/PLAN.md §1.3 and §3.3.
 *
 * v2 plan: host a @solnet/engine Universe per lobby and expose it to clients
 * over WebSocket through the same Universe interface the web app uses.
 */

const PORT = Number(process.env.PORT ?? 8787);

console.log(`[solnet] server stub for v2 online lobbies. Nothing to run yet (would listen on :${PORT}).`);
