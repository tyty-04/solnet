import { BODIES, lightTime, type BodyId } from '@solnet/core';
import { formatLocalTime, type ChatMessage } from '@solnet/engine';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { LocalUniverse } from '../game/LocalUniverse';
import { useGameVersion, useSimTime } from '../game/hooks';
import { formatCountdown, formatDate, formatDelay, formatHM } from '../format';
import { LOCATIONS, locationColor } from '../locations';

const MINUTE = 60_000;
/** Distance from the bottom (px) within which new messages keep the list scrolled down. */
const STICK_TO_BOTTOM_PX = 120;

export function RoomView({ game, room }: { game: LocalUniverse; room: BodyId }) {
  const version = useGameVersion(game);
  const home = game.player.home;
  const messages = game.room(room);

  useEffect(() => {
    game.markRead(room);
  }, [game, room, version]);

  return (
    <section className="room-view" style={{ '--loc': locationColor(room) } as CSSProperties}>
      <RoomHeader game={game} room={room} />
      <MessageList game={game} room={room} home={home} messages={messages} />
      <Composer game={game} room={room} />
    </section>
  );
}

function RoomHeader({ game, room }: { game: LocalUniverse; room: BodyId }) {
  const time = useSimTime(game, MINUTE);
  const home = game.player.home;
  const residents = game.residentsAt(room);

  return (
    <header className="room-header">
      <div className="room-title">
        <h2>{BODIES[room].name}</h2>
        <p className="room-distance">
          {room === home
            ? 'You are here. Messages here arrive instantly.'
            : `${formatDelay(lightTime(home, room, time))} away at light speed, each way.`}
        </p>
      </div>
      <p className="room-blurb">{LOCATIONS[room]?.blurb}</p>
      <ul className="residents" aria-label="People here">
        {residents.map(({ resident, awake }) => (
          <li key={resident.id} className={awake ? 'resident awake' : 'resident asleep'} title={resident.role}>
            <span className="presence" aria-hidden="true" />
            <span className="resident-name">{resident.name}</span>
            <span className="resident-meta">
              {awake ? 'awake' : 'asleep'}
              {resident.location !== 'voyager1' && ` · ${formatLocalTime(resident, time)}`}
            </span>
          </li>
        ))}
      </ul>
    </header>
  );
}

function MessageList({
  game,
  room,
  home,
  messages,
}: {
  game: LocalUniverse;
  room: BodyId;
  home: BodyId;
  messages: ChatMessage[];
}) {
  const ref = useRef<HTMLOListElement>(null);
  const stick = useRef(true);

  // Keep the newest message in view unless the player has scrolled up to read.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, room]);

  useLayoutEffect(() => {
    stick.current = true;
  }, [room]);

  // Stay at the bottom when the list changes size (window resize, header wrapping).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [messages.length === 0]);

  const onScroll = () => {
    const el = ref.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_TO_BOTTOM_PX;
  };

  if (messages.length === 0) {
    return (
      <div className="messages empty">
        <p>
          {room === home
            ? 'Nothing here yet. Say hello to your neighbours.'
            : `Nothing from ${BODIES[room].name} has reached you yet.`}
        </p>
      </div>
    );
  }

  let lastDay = '';
  return (
    <ol className="messages" ref={ref} onScroll={onScroll}>
      {messages.map((m) => {
        const arrived = m.visibleAt[home]!;
        const day = formatDate(arrived);
        const divider = day !== lastDay ? <li className="day">{day}</li> : null;
        lastDay = day;
        return (
          <MessageGroup key={m.id} divider={divider}>
            <Message game={game} message={m} room={room} home={home} />
          </MessageGroup>
        );
      })}
    </ol>
  );
}

function MessageGroup({ divider, children }: { divider: ReactNode; children: ReactNode }) {
  return (
    <>
      {divider}
      {children}
    </>
  );
}

const Message = memo(function Message({
  game,
  message: m,
  room,
  home,
}: {
  game: LocalUniverse;
  message: ChatMessage;
  room: BodyId;
  home: BodyId;
}) {
  const mine = m.authorKind === 'player';
  const local = m.origin === home;
  const received = m.visibleAt[home]!;
  const parent = m.replyTo ? game.getMessage(m.replyTo) : undefined;

  return (
    <li className={mine ? 'message mine' : 'message'} style={{ '--from': locationColor(m.origin) } as CSSProperties}>
      <div className="message-meta">
        <span className="author">{mine ? 'You' : m.author}</span>
        {!local && <span className="origin">({BODIES[m.origin].name})</span>}
        <span className="when">
          Sent <time>{formatTimeNear(m.sentAt, received)}</time>
          {!local && (
            <>
              {' · '}Received <time>{formatHM(received)}</time>
            </>
          )}
        </span>
      </div>
      {parent && (
        <p className="reply-to">
          ↩ {parent.authorKind === 'player' ? 'you' : parent.author.split(' ')[0]}: {truncate(parent.text, 80)}
        </p>
      )}
      <p className="text">{m.text}</p>
      {local && room !== home && <DeliveryStatus game={game} message={m} room={room} />}
    </li>
  );
});

/** For messages sent from the player's location to another location's room: when they arrive there. */
function DeliveryStatus({ game, message, room }: { game: LocalUniverse; message: ChatMessage; room: BodyId }) {
  const time = useSimTime(game, 1000);
  const arrival = message.visibleAt[room]!;
  const where = BODIES[room].name;
  if (time < arrival) {
    return (
      <p className="delivery pending">
        <span className="pulse" aria-hidden="true" /> Arrives at {where} in {formatCountdown(arrival - time)}
      </p>
    );
  }
  return <p className="delivery done">Arrived at {where} {formatHM(arrival)}</p>;
}

function Composer({ game, room }: { game: LocalUniverse; room: BodyId }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const time = useSimTime(game, MINUTE);
  const home = game.player.home;
  const where = BODIES[room].name;
  const hint =
    room === home
      ? `Everyone on ${where} sees this right away. Name someone to get their attention.`
      : `Reaches ${where} in about ${formatDelay(lightTime(home, room, time))}. Name someone to get their attention.`;

  const send = () => {
    if (!text.trim()) return;
    try {
      game.send(room, text);
      setText('');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        id={`composer-${room}`}
        value={text}
        rows={2}
        maxLength={1000}
        placeholder={`Message ${where}`}
        aria-label={`Message ${where}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button className="primary" type="submit" disabled={!text.trim()}>
        Send
      </button>
      <p className={error ? 'composer-hint error' : 'composer-hint'}>{error ?? hint}</p>
    </form>
  );
}

/** "14:05", or "Wed 30 Dec 23:10" if `t` falls on a different UTC day from `reference`. */
function formatTimeNear(t: number, reference: number): string {
  const sameDay = Math.floor(t / 86_400_000) === Math.floor(reference / 86_400_000);
  if (sameDay) return formatHM(t);
  const day = new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${day} ${formatHM(t)}`;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
