import { BODIES, INHABITABLE_BODY_IDS } from '@solnet/core';

/**
 * Placeholder shell.
 * M3: name + home-body picker, rooms, chat with in-transit countdowns.
 * M4: solar-system map with orbiting bodies and travelling message packets.
 */
export function App() {
  return (
    <main className="shell">
      <h1>Solnet</h1>
      <p>Chat across the solar system at the speed of light. Under construction.</p>
      <ul>
        {INHABITABLE_BODY_IDS.map((id) => (
          <li key={id}>{BODIES[id].name}</li>
        ))}
      </ul>
    </main>
  );
}
