import { BODIES, TIME_SCALES } from '@solnet/core';
import type { LocalUniverse } from '../game/LocalUniverse';
import { useGameVersion, useSimTime } from '../game/hooks';
import { formatDate, formatHMS, scaleLabel } from '../format';
import { locationColor } from '../locations';

export function TopBar({ game, onReset }: { game: LocalUniverse; onReset: () => void }) {
  useGameVersion(game);
  const time = useSimTime(game, 1000);
  const { name, home } = game.player;

  const reset = () => {
    if (window.confirm('Start a new universe? This deletes the current one.')) onReset();
  };

  return (
    <header className="topbar">
      <div className="brand">Solnet</div>

      <div className="clock" aria-live="off">
        <span className="clock-time">{formatHMS(time)}</span>
        <span className="clock-date">{formatDate(time)} · UTC</span>
      </div>

      <div className="speeds" role="group" aria-label="Simulation speed">
        {TIME_SCALES.map((scale) => (
          <button
            key={scale}
            type="button"
            className={game.scale === scale ? 'speed active' : 'speed'}
            aria-pressed={game.scale === scale}
            onClick={() => game.setScale(scale)}
          >
            {scale === 0 ? 'Pause' : scaleLabel(scale)}
          </button>
        ))}
      </div>

      <div className="me">
        <span className="dot" style={{ background: locationColor(home) }} />
        <span>
          {name} on {BODIES[home].name}
        </span>
        <button type="button" className="link" onClick={reset}>
          New universe
        </button>
      </div>
    </header>
  );
}
