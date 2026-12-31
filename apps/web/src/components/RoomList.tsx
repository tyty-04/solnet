import { BODIES, INHABITABLE_BODY_IDS, lightTime, type BodyId } from '@solnet/core';
import type { CSSProperties } from 'react';
import type { LocalUniverse } from '../game/LocalUniverse';
import { useGameVersion, useSimTime } from '../game/hooks';
import { formatDelay } from '../format';
import { locationColor } from '../locations';

const MINUTE = 60_000;

export function RoomList({
  game,
  current,
  onSelect,
}: {
  game: LocalUniverse;
  current: BodyId;
  onSelect: (room: BodyId) => void;
}) {
  useGameVersion(game);
  const time = useSimTime(game, MINUTE);
  const home = game.player.home;

  return (
    <nav className="rooms" aria-label="Rooms">
      {INHABITABLE_BODY_IDS.map((id) => {
        const unread = id === current ? 0 : game.unread(id);
        return (
          <button
            key={id}
            type="button"
            className={id === current ? 'room active' : 'room'}
            aria-current={id === current ? 'page' : undefined}
            style={{ '--loc': locationColor(id) } as CSSProperties}
            onClick={() => onSelect(id)}
          >
            <span className="dot" />
            <span className="room-name">{BODIES[id].name}</span>
            <span className="room-delay">{id === home ? 'you' : formatDelay(lightTime(home, id, time))}</span>
            {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
          </button>
        );
      })}
    </nav>
  );
}
