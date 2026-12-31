import type { BodyId } from '@solnet/core';
import { useState, useSyncExternalStore } from 'react';
import { RoomList } from './components/RoomList';
import { RoomView } from './components/RoomView';
import { Setup } from './components/Setup';
import { SolarMap } from './components/SolarMap';
import { TopBar } from './components/TopBar';
import { LocalUniverse } from './game/LocalUniverse';
import { browserStorage, useGameLoop } from './game/hooks';

const store = browserStorage();

/** At this width and above, the map sits beside the chat; below it, it's a view of its own. */
const WIDE_QUERY = '(min-width: 1180px)';

export function App() {
  const [game, setGame] = useState<LocalUniverse | null>(() => (store ? LocalUniverse.load(store) : null));

  if (!game) {
    return (
      <Setup
        onStart={(name, home) => setGame(LocalUniverse.create({ player: { name, home } }, Date.now, store))}
      />
    );
  }

  return (
    <Game
      game={game}
      onReset={() => {
        game.discard();
        setGame(null);
      }}
    />
  );
}

function Game({ game, onReset }: { game: LocalUniverse; onReset: () => void }) {
  useGameLoop(game);
  const wide = useMediaQuery(WIDE_QUERY);
  const [room, setRoom] = useState<BodyId>(game.player.home);
  const [showMap, setShowMap] = useState(false);
  const mapOnly = showMap && !wide;

  const selectRoom = (id: BodyId) => {
    setRoom(id);
    setShowMap(false);
  };

  return (
    <div className={wide ? 'app with-map' : 'app'}>
      <TopBar game={game} onReset={onReset} />
      <RoomList
        game={game}
        current={mapOnly ? null : room}
        onSelect={selectRoom}
        map={wide ? undefined : { active: mapOnly, onSelect: () => setShowMap(true) }}
      />
      {mapOnly ? (
        <SolarMap game={game} selected={room} onSelect={selectRoom} />
      ) : (
        <RoomView key={room} game={game} room={room} />
      )}
      {wide && <SolarMap game={game} selected={room} onSelect={selectRoom} />}
      {!store && <p className="no-save">Your browser isn't allowing storage, so this universe won't be saved.</p>}
    </div>
  );
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
