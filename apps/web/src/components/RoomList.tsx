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
  map,
}: {
  game: LocalUniverse;
  /** The open room, or null when the map is open instead. */
  current: BodyId | null;
  onSelect: (room: BodyId) => void;
  /** A "Map" entry, on screens too narrow to show the map beside the chat. */
  map?: { active: boolean; onSelect: () => void };
}) {
  useGameVersion(game);
  const time = useSimTime(game, MINUTE);
  const home = game.player.home;

  return (
    <nav className="rooms" aria-label="Rooms">
      {map && (
        <button
          type="button"
          className={map.active ? 'room map-entry active' : 'room map-entry'}
          aria-current={map.active ? 'page' : undefined}
          onClick={map.onSelect}
        >
          <span className="dot" />
          <span className="room-name">Map</span>
        </button>
      )}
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
