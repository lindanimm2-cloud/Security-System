'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { buildDashcamAlert, handleInbound, newSession } from '@/lib/messaging/bot';
import type { BotMessage, BotSession, InboundMessage } from '@/lib/messaging/types';
import type { DashcamEventType } from '@/lib/nexus-demo/fleet';
import { NxIcon, WaText, fmtClock } from './ui';

export type SimEntry = {
  id: string;
  from: 'user' | 'bot';
  msg: BotMessage;
  at: number;
  /** Interactive message already answered */
  answered?: boolean;
};

export type SimHandle = {
  send: (input: { text?: string; replyId?: string; replyTitle?: string; location?: { lat: number; lng: number } }) => Promise<void>;
  pushAlert: (vehicleId: string, type: DashcamEventType) => Promise<void>;
  pushBot: (msgs: BotMessage[]) => Promise<void>;
  reset: () => void;
  session: () => BotSession;
  entries: () => SimEntry[];
};

const PHONE = '+27 82 555 0199';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function tileFor(lat: number, lng: number, z = 15) {
  const n = 2 ** z;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x: Math.floor(x), y: Math.floor(y), fx: x % 1, fy: y % 1, z };
}

export const WhatsAppSimulator = forwardRef<
  SimHandle,
  { name?: string; email?: string; displayName?: string; onEntry?: (e: SimEntry) => void }
>(function WhatsAppSimulator({ name = 'Azo', email, displayName = '4DS Assistant', onEntry }, ref) {
  const [entries, setEntries] = useState<SimEntry[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<{ entryId: string; msg: Extract<BotMessage, { kind: 'list' }> } | null>(null);
  const sessionRef = useRef<BotSession>(newSession(PHONE, name));
  const entriesRef = useRef<SimEntry[]>([]);
  const threadRef = useRef<HTMLDivElement>(null);
  const busy = useRef(Promise.resolve());

  const push = useCallback(
    (e: Omit<SimEntry, 'id' | 'at'>) => {
      const entry: SimEntry = { ...e, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now() };
      entriesRef.current = [...entriesRef.current, entry];
      setEntries(entriesRef.current);
      onEntry?.(entry);
      return entry;
    },
    [onEntry],
  );

  const markAnswered = useCallback((id: string) => {
    entriesRef.current = entriesRef.current.map((e) => (e.id === id ? { ...e, answered: true } : e));
    setEntries(entriesRef.current);
  }, []);

  const deliver = useCallback(
    async (msgs: BotMessage[]) => {
      for (const m of msgs) {
        setTyping(true);
        await wait(m.kind === 'text' ? 520 + Math.min(900, m.text.length * 6) : 800);
        setTyping(false);
        push({ from: 'bot', msg: m });
        await wait(120);
      }
    },
    [push],
  );

  const ctx = useCallback(
    () => ({ baseUrl: typeof window !== 'undefined' ? window.location.origin : '', now: new Date(), email }),
    [email],
  );

  const send: SimHandle['send'] = useCallback(
    (input) => {
      const run = async () => {
        const label = input.text ?? input.replyTitle ?? (input.location ? '📍 Location shared' : '');
        if (label) push({ from: 'user', msg: { kind: 'text', text: label } });
        const inbound: InboundMessage = { from: PHONE, ...input };
        const { session, replies } = handleInbound(sessionRef.current, inbound, ctx());
        sessionRef.current = session;
        await wait(250);
        await deliver(replies);
      };
      busy.current = busy.current.then(run, run);
      return busy.current;
    },
    [ctx, deliver, push],
  );

  const pushAlert: SimHandle['pushAlert'] = useCallback(
    (vehicleId, type) => {
      const run = async () => {
        const alertId = `al-${Date.now().toString(36)}`;
        sessionRef.current = { ...sessionRef.current, pendingAlertId: alertId };
        await deliver([buildDashcamAlert(vehicleId, type, new Date(), alertId)]);
      };
      busy.current = busy.current.then(run, run);
      return busy.current;
    },
    [deliver],
  );

  const pushBot: SimHandle['pushBot'] = useCallback(
    (msgs) => {
      const run = () => deliver(msgs);
      busy.current = busy.current.then(run, run);
      return busy.current;
    },
    [deliver],
  );

  useImperativeHandle(
    ref,
    () => ({
      send,
      pushAlert,
      pushBot,
      reset: () => {
        sessionRef.current = newSession(PHONE, name);
        entriesRef.current = [];
        setEntries([]);
        setSheet(null);
      },
      session: () => sessionRef.current,
      entries: () => entriesRef.current,
    }),
    [name, pushAlert, pushBot, send],
  );

  // Driver confirm page (opened from the chat link) reports back over BroadcastChannel.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('nx-wa');
    ch.onmessage = (ev: MessageEvent<{ type: string; token: string; lat: number; lng: number }>) => {
      if (ev.data?.type === 'confirm' && ev.data.token === sessionRef.current.confirmToken) {
        void send({ replyId: 'confirm-at-vehicle', location: { lat: ev.data.lat, lng: ev.data.lng } });
      }
    };
    return () => ch.close();
  }, [send]);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, typing]);

  const submit = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    void send({ text: t });
  };

  return (
    <div className="nx-phone">
      <div className="nx-phone__screen" style={{ position: 'relative' }}>
        <div className="nx-phone__bar">
          <div className="nx-phone__avatar">4DS</div>
          <div style={{ minWidth: 0 }}>
            <div className="nx-phone__name">
              {displayName}
              <svg className="nx-phone__verified" viewBox="0 0 24 24" fill="currentColor" aria-label="Verified business">
                <path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.9-3.1 3.2.3z" />
                <path d="M8 12.5l2.7 2.7L16.5 9.5" stroke="#04130d" strokeWidth="2" fill="none" />
              </svg>
            </div>
            <div className="nx-phone__status">{typing ? 'typing…' : 'Business account · online'}</div>
          </div>
        </div>

        <div className="nx-phone__thread" ref={threadRef}>
          <div className="nx-phone__day">Today</div>
          {entries.length === 0 ? (
            <div className="nx-phone__day" style={{ maxWidth: 260, textAlign: 'center', lineHeight: 1.4 }}>
              🔒 Messages are end-to-end encrypted. Say <b>hi</b> or pick a scenario to start.
            </div>
          ) : null}
          {entries.map((e) => (
            <Bubble
              key={e.id}
              entry={e}
              onReply={(id, title) => {
                markAnswered(e.id);
                void send({ replyId: id, replyTitle: title });
              }}
              onOpenList={(msg) => setSheet({ entryId: e.id, msg })}
            />
          ))}
          {typing ? (
            <div className="nx-typing" aria-label="typing">
              <i />
              <i />
              <i />
            </div>
          ) : null}
        </div>

        <form
          className="nx-phone__compose"
          onSubmit={(ev) => {
            ev.preventDefault();
            submit();
          }}
        >
          <input value={draft} onChange={(ev) => setDraft(ev.target.value)} placeholder="Message" aria-label="Message" />
          <button type="submit" className="nx-phone__send" aria-label="Send">
            <NxIcon name="send" />
          </button>
        </form>

        {sheet ? (
          <div className="nx-sheet-backdrop" onClick={() => setSheet(null)}>
            <div className="nx-sheet" onClick={(ev) => ev.stopPropagation()}>
              <div className="nx-sheet__title">{sheet.msg.button}</div>
              {sheet.msg.rows.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    markAnswered(sheet.entryId);
                    setSheet(null);
                    void send({ replyId: r.id, replyTitle: r.title });
                  }}
                >
                  {r.title}
                  {r.description ? <small>{r.description}</small> : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
});

function Meta({ at, out }: { at: number; out: boolean }) {
  return (
    <div className="nx-bubble__meta">
      {fmtClock(new Date(at))}
      {out ? <span className="nx-bubble__ticks">✓✓</span> : null}
    </div>
  );
}

function Bubble({
  entry,
  onReply,
  onOpenList,
}: {
  entry: SimEntry;
  onReply: (id: string, title: string) => void;
  onOpenList: (m: Extract<BotMessage, { kind: 'list' }>) => void;
}) {
  const out = entry.from === 'user';
  const m = entry.msg;
  const cls = `nx-bubble ${out ? 'nx-bubble--out' : 'nx-bubble--in'}`;
  switch (m.kind) {
    case 'text':
      return (
        <div className={cls}>
          <WaText text={m.text} />
          {m.link ? (
            <>
              {'\n'}
              <a href={m.link.url} target="_blank" rel="noreferrer">
                🔗 {m.link.label}
              </a>
            </>
          ) : null}
          <Meta at={entry.at} out={out} />
        </div>
      );
    case 'buttons':
      return (
        <div className={cls}>
          {m.header ? <div className="nx-bubble__head">{m.header}</div> : null}
          <WaText text={m.text} />
          <Meta at={entry.at} out={out} />
          <div className="nx-bubble__actions">
            {m.buttons.map((b) => (
              <button key={b.id} type="button" disabled={entry.answered} onClick={() => onReply(b.id, b.title)}>
                {b.title}
              </button>
            ))}
          </div>
        </div>
      );
    case 'list':
      return (
        <div className={cls}>
          <WaText text={m.text} />
          <Meta at={entry.at} out={out} />
          <div className="nx-bubble__actions">
            <button type="button" disabled={entry.answered} onClick={() => onOpenList(m)}>
              ☰ {m.button}
            </button>
          </div>
        </div>
      );
    case 'image':
      return (
        <div className={cls}>
          <div className="nx-bubble__media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url} alt="" />
          </div>
          {m.caption ? <WaText text={m.caption} /> : null}
          <Meta at={entry.at} out={out} />
        </div>
      );
    case 'video':
      return (
        <div className={cls}>
          <div className="nx-bubble__media">
            <video src={m.url} poster={m.poster} controls playsInline autoPlay muted />
          </div>
          {m.caption ? <WaText text={m.caption} /> : null}
          <Meta at={entry.at} out={out} />
        </div>
      );
    case 'document':
      return (
        <div className={cls}>
          <a className="nx-bubble__doc" href={m.url} target="_blank" rel="noreferrer">
            <span className="nx-bubble__doc-icon">PDF</span>
            <span style={{ minWidth: 0 }}>
              <span className="nx-bubble__doc-name">{m.filename}</span>
              <br />
              <span className="nx-bubble__doc-meta">
                {m.pages ?? 1} pages · {m.sizeKb ?? 40} kB · PDF
              </span>
            </span>
          </a>
          {m.caption ? <WaText text={m.caption} /> : null}
          <Meta at={entry.at} out={out} />
        </div>
      );
    case 'location': {
      const t = tileFor(m.lat, m.lng);
      return (
        <div className={cls}>
          <a
            className="nx-bubble__map"
            style={{ display: 'block' }}
            href={`https://www.google.com/maps?q=${m.lat},${m.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            {[-1, 0, 1].flatMap((dy) =>
              [-1, 0, 1].map((dx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${dx}:${dy}`}
                  src={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${t.z}/${t.y + dy}/${t.x + dx}`}
                  alt=""
                  style={{
                    position: 'absolute',
                    width: 256,
                    height: 256,
                    maxWidth: 'none',
                    objectFit: 'fill',
                    left: `calc(50% + ${(dx - t.fx) * 256}px)`,
                    top: `calc(50% + ${(dy - t.fy) * 256}px)`,
                  }}
                />
              )),
            )}
            <span className="nx-bubble__pin" style={{ left: '50%', top: '50%' }}>
              <NxIcon name="pin" size={28} />
            </span>
          </a>
          <b>{m.name}</b>
          {'\n'}
          <span style={{ opacity: 0.7 }}>{m.address}</span>
          <Meta at={entry.at} out={out} />
        </div>
      );
    }
  }
}
