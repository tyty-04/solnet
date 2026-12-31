import { useEffect, useSyncExternalStore } from 'react';
import type { LocalUniverse } from './LocalUniverse';

const SAVE_INTERVAL_MS = 5_000;

/** Re-render when what the player can see changes. Returns a version number. */
export function useGameVersion(game: LocalUniverse): number {
  return useSyncExternalStore(game.subscribe, () => game.version);
}

/** The current simulation time, rounded down to `resolutionMs`, re-rendering only when that changes. */
export function useSimTime(game: LocalUniverse, resolutionMs: number): number {
  return useSyncExternalStore(game.subscribeFrame, () => Math.floor(game.time / resolutionMs) * resolutionMs);
}

/**
 * Drive the game: tick every animation frame, stop time while the page is hidden,
 * and save every few seconds and when the page is closed.
 */
export function useGameLoop(game: LocalUniverse): void {
  useEffect(() => {
    let frame = requestAnimationFrame(function loop() {
      game.tick();
      frame = requestAnimationFrame(loop);
    });

    const onVisibility = () => {
      if (document.hidden) {
        game.suspend();
        game.save();
      } else {
        game.resume();
      }
    };
    const onPageHide = () => game.save();
    const saveTimer = setInterval(() => game.save(), SAVE_INTERVAL_MS);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    if (document.hidden) game.suspend();

    return () => {
      cancelAnimationFrame(frame);
      clearInterval(saveTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      game.save();
    };
  }, [game]);
}

/** localStorage, or null where it's unavailable (private browsing, blocked storage). */
export function browserStorage(): Storage | null {
  try {
    const store = window.localStorage;
    const probe = '__solnet_probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}
