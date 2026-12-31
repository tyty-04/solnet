import { BODIES, INHABITABLE_BODY_IDS, lightTime, type BodyId } from '@solnet/core';
import type { CSSProperties } from 'react';
import { useMemo, useState, type FormEvent } from 'react';
import { formatDelay } from '../format';
import { LOCATIONS, locationColor } from '../locations';

const MAX_NAME_LENGTH = 24;

export function Setup({ onStart }: { onStart: (name: string, home: BodyId) => void }) {
  const [name, setName] = useState('');
  const [home, setHome] = useState<BodyId>('earth');
  const now = useMemo(() => Date.now(), []);
  const trimmed = name.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onStart(trimmed, home);
  };

  return (
    <main className="setup">
      <form className="setup-card" onSubmit={submit}>
        <h1>Solnet</h1>
        <p className="lede">
          Chat across a settled solar system, where every message travels at the speed of light. A hello to Mars takes
          minutes to arrive, and the answer takes as long to come back.
        </p>

        <label className="field">
          <span>Your name</span>
          <input
            id="player-name"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            // Not a login: keep the browser and password managers from offering autofill.
            autoComplete="off"
            data-bwignore="true"
            data-1p-ignore="true"
            data-lpignore="true"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <fieldset className="homes">
          <legend>Where do you live?</legend>
          {INHABITABLE_BODY_IDS.map((id) => {
            const delay = id === 'earth' ? null : lightTime(id, 'earth', now);
            return (
              <label key={id} className="home" style={{ '--loc': locationColor(id) } as CSSProperties}>
                <input type="radio" name="home" value={id} checked={home === id} onChange={() => setHome(id)} />
                <span className="home-name">{BODIES[id].name}</span>
                <span className="home-blurb">{LOCATIONS[id]?.blurb}</span>
                <span className="home-delay">{delay === null ? 'Home of mission control' : `${formatDelay(delay)} from Earth today`}</span>
              </label>
            );
          })}
        </fieldset>

        <button className="primary" type="submit" disabled={!trimmed}>
          Start
        </button>
      </form>
    </main>
  );
}
