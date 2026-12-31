const pad = (n: number) => String(n).padStart(2, '0');

/** "Fri 1 Jan 2027", in UTC. */
export function formatDate(t: number): string {
  return new Date(t).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "14:05", in UTC. */
export function formatHM(t: number): string {
  const d = new Date(t);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "14:05:33", in UTC. */
export function formatHMS(t: number): string {
  const d = new Date(t);
  return `${formatHM(t)}:${pad(d.getUTCSeconds())}`;
}

/** Countdown: "0:42", "6:12", "1:02:33", "1d 02:03:04". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${minutes}:${pad(seconds)}`;
}

/** Short light-delay label: "1.3 s", "8 min", "1 h 18 min", "24 h". */
export function formatDelay(ms: number): string {
  const s = ms / 1000;
  if (s < 10) return `${s.toFixed(1)} s`;
  if (s < 90) return `${Math.round(s)} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest === 0 || h >= 10 ? `${h} h` : `${h} h ${rest} min`;
}

const SCALE_LABELS: Record<number, string> = {
  0: 'Paused',
  1: 'Real time',
  60: '1 min/s',
  600: '10 min/s',
  3600: '1 hour/s',
  86400: '1 day/s',
};

export function scaleLabel(scale: number): string {
  return SCALE_LABELS[scale] ?? `${scale}×`;
}
