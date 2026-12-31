import type { BodyId } from '@solnet/core';
import { useState } from 'react';
import { RoomList } from './components/RoomList';
import { RoomView } from './components/RoomView';
import { Setup } from './components/Setup';
import { TopBar } from './components/TopBar';
import { LocalUniverse } from './game/LocalUniverse';
import { browserStorage, useGameLoop } from './game/hooks';

const store = browserStorage();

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
  const [room, setRoom] = useState<BodyId>(game.player.home);

  return (
    <div className="app">
      <TopBar game={game} onReset={onReset} />
      <RoomList game={game} current={room} onSelect={setRoom} />
      <RoomView key={room} game={game} room={room} />
      {!store && <p className="no-save">Your browser isn't allowing storage, so this universe won't be saved.</p>}
    </div>
  );
}
