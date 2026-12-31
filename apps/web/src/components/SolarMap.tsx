import { BODIES, BODY_IDS, lightTime, type BodyId } from '@solnet/core';
import { useEffect, useRef, type MouseEvent } from 'react';
import { formatCountdown, formatDelay } from '../format';
import type { LocalUniverse } from '../game/LocalUniverse';
import { locationColor } from '../locations';
import { placeLabels, type Circle } from '../map/labels';
import { hasOrbitPath, orbitPath, packetFor, project, type Point } from '../map/projection';

/** Colours for bodies that aren't locations. */
const OTHER_COLORS: Partial<Record<BodyId, string>> = {
  sun: '#ffd36b',
  jupiter: '#c9a27e',
  saturn: '#d8c48f',
};

const BODY_SIZE: Partial<Record<BodyId, number>> = {
  earth: 5,
  mars: 4.5,
  jupiter: 7,
  saturn: 6.5,
  moon: 3,
  europa: 3,
  titan: 3.5,
  voyager1: 3.5,
};

const LOCATION_FONT = '500 12px Inter, system-ui, sans-serif';
const OTHER_FONT = '11px Inter, system-ui, sans-serif';
const PACKET_FONT = '600 11px "JetBrains Mono", ui-monospace, monospace';
const LABEL_HEIGHT = 14;

interface MapLabel {
  id: string;
  text: string;
  font: string;
  color: string;
  x: number;
  y: number;
  gap: number;
  /** Lower goes first and gets the best spot: locations, then the player's messages, then the rest. */
  priority: number;
  /** Dropped when crowded; locations are always labelled. */
  optional?: boolean;
}

/** Click targets are this close to a body (CSS px). */
const HIT_RADIUS = 20;
const PADDING = 22;

function bodyColor(id: BodyId): string {
  return OTHER_COLORS[id] ?? locationColor(id);
}

/**
 * Top-down solar system: bodies in their orbits, and every message in flight as
 * a light moving from where it was sent to the location of its room.
 * Draws on every tick without re-rendering React.
 */
export function SolarMap({
  game,
  selected,
  onSelect,
}: {
  game: LocalUniverse;
  selected: BodyId | null;
  onSelect: (room: BodyId) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hits = useRef<{ id: BodyId; x: number; y: number }[]>([]);
  const orbits = useRef<{ radius: number; paths: Map<BodyId, Point[]> }>({ radius: 0, paths: new Map() });
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const radius = Math.max(40, Math.min(w, h) / 2 - PADDING);
      const cx = w / 2;
      const cy = h / 2;
      const at = (p: Point) => ({ x: cx + p.x, y: cy + p.y });
      const time = game.time;
      const home = game.player.home;
      const current = selectedRef.current;

      // Orbits (recomputed only when the map size changes).
      if (orbits.current.radius !== radius) {
        orbits.current = {
          radius,
          paths: new Map(BODY_IDS.filter(hasOrbitPath).map((id) => [id, orbitPath(id, radius)])),
        };
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(160, 180, 220, 0.10)';
      for (const path of orbits.current.paths.values()) {
        ctx.beginPath();
        path.forEach((p, i) => (i === 0 ? ctx.moveTo(cx + p.x, cy + p.y) : ctx.lineTo(cx + p.x, cy + p.y)));
        ctx.stroke();
      }

      // Sun.
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 16);
      glow.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 190, 90, 0.35)');
      glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();

      const positions = new Map<BodyId, Point>();
      for (const id of BODY_IDS) positions.set(id, at(project(id, time, radius)));

      // Light-delay line from home to the selected room.
      if (current && current !== home) {
        const a = positions.get(home)!;
        const b = positions.get(current)!;
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = `${locationColor(current)}66`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      // Bodies. Their labels are collected and placed at the end.
      const found: { id: BodyId; x: number; y: number }[] = [];
      const labels: MapLabel[] = [];
      const obstacles: Circle[] = [{ id: 'sun', x: cx, y: cy, r: 9 }];
      if (current && current !== home) {
        const a = positions.get(home)!;
        const b = positions.get(current)!;
        labels.push({
          id: 'delay',
          text: formatDelay(lightTime(home, current, time)),
          font: PACKET_FONT,
          color: locationColor(current),
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          gap: 4,
          priority: 2,
          optional: true,
        });
      }
      for (const id of BODY_IDS) {
        if (id === 'sun') continue;
        const p = positions.get(id)!;
        const body = BODIES[id];
        const color = bodyColor(id);
        const size = BODY_SIZE[id] ?? 4;

        if (id === current) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, size + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (id === home) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, size + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();

        const ring = id === home ? 9 : id === current ? 5 : 0;
        obstacles.push({ id, x: p.x, y: p.y, r: size + ring + 2 });
        if (body.inhabitable) {
          found.push({ id, x: p.x, y: p.y });
          labels.push({
            id,
            text: id === home ? `${body.name} (you)` : body.name,
            font: LOCATION_FONT,
            color: id === current ? color : 'rgba(232, 236, 244, 0.85)',
            x: p.x,
            y: p.y,
            gap: size + (id === home ? 11 : id === current ? 8 : 6),
            priority: 0,
          });
        } else {
          labels.push({
            id,
            text: body.name,
            font: OTHER_FONT,
            color: 'rgba(139, 149, 170, 0.6)',
            x: p.x,
            y: p.y,
            gap: size + 5,
            priority: 3,
            optional: true,
          });
        }
      }
      hits.current = found;

      // Messages in flight.
      for (const message of game.inFlight()) {
        const packet = packetFor(message, time, radius);
        if (!packet) continue;
        const color = locationColor(message.origin);
        const p = at(packet.at);
        const from = at(packet.from);
        const dest = at(packet.dest);
        const mine = message.authorKind === 'player';

        // Short tail behind the light.
        const tail = Math.min(packet.progress, 0.08);
        const t0 = packet.progress - tail;
        ctx.strokeStyle = `${color}88`;
        ctx.lineWidth = mine ? 2 : 1.25;
        ctx.beginPath();
        ctx.moveTo(from.x + (dest.x - from.x) * t0, from.y + (dest.y - from.y) * t0);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = mine ? 12 : 8;
        ctx.fillStyle = mine ? '#ffffff' : color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, mine ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        obstacles.push({ id: `packet-${message.id}`, x: p.x, y: p.y, r: mine ? 4 : 3 });
        if (mine) {
          labels.push({
            id: `packet-${message.id}`,
            text: `→ ${BODIES[packet.to].name} ${formatCountdown(message.visibleAt[packet.to]! - time)}`,
            font: PACKET_FONT,
            color: '#ffffff',
            x: p.x,
            y: p.y,
            gap: 7,
            priority: 1,
            optional: true,
          });
        }
      }

      // Labels last, placed so they don't overlap bodies or each other.
      labels.sort((a, b) => a.priority - b.priority);
      const requests = labels.map((l) => {
        ctx.font = l.font;
        const width = ctx.measureText(l.text).width;
        return { id: l.id, x: l.x, y: l.y, width, height: LABEL_HEIGHT, gap: l.gap, optional: l.optional };
      });
      const placed = placeLabels(requests, obstacles);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (const l of labels) {
        const rect = placed.get(l.id);
        if (!rect) continue;
        ctx.font = l.font;
        ctx.fillStyle = l.color;
        ctx.fillText(l.text, rect.x, rect.y + 1);
      }
      ctx.textBaseline = 'alphabetic';
    };

    draw();
    const unsubscribe = game.subscribeFrame(draw);
    const observer = new ResizeObserver(draw);
    observer.observe(wrap);
    return () => {
      unsubscribe();
      observer.disconnect();
    };
  }, [game]);

  const onClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: { id: BodyId; d: number } | null = null;
    for (const h of hits.current) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d <= HIT_RADIUS && (!best || d < best.d)) best = { id: h.id, d };
    }
    if (best) onSelect(best.id);
  };

  return (
    <section className="map" aria-label="Solar system map">
      <div className="map-canvas" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onClick={onClick}
          role="img"
          aria-label="Map of the solar system showing each location and the messages travelling between them. Select a location to open its room."
        />
      </div>
      <p className="map-caption">
        Each light is a message on its way. Not to scale: distances from the Sun are compressed and moons are drawn
        apart from their planets.
      </p>
    </section>
  );
}
