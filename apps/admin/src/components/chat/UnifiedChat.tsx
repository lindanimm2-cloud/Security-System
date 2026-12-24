'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';
import { FAMILY_HOME, type FamilyApiMember } from '@/lib/family-map-data';
import { startControlRoomVoiceCall } from '@/lib/voice-call/signal';
import {
  CONTROL_ROOM_ID,
  chatContacts,
  chatTime,
  createGroupThread,
  formatBytes,
  markThreadRead,
  sendChatMessage,
  sortThreads,
  syncFamilyThreads,
  useUnifiedChat,
  type ChatAttachment,
  type ChatContact,
  type UnifiedMessage,
  type UnifiedThread,
} from '@/lib/unified-chat-store';
import { ChatCallOverlay } from './ChatCallOverlay';

type FamilyApi = { members?: (FamilyApiMember & { userId?: string; phone?: string | null })[]; ownerUserId?: string };

export function chatInitials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function Icon({ name, size = 20 }: { name: 'phone' | 'plus' | 'back' | 'close' | 'expand' | 'send' | 'photo' | 'pin' | 'camera' | 'group' | 'people'; size?: number }) {
  const p = { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'phone':
      return (<svg {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>);
    case 'plus':
      return (<svg {...p}><path d="M12 5v14M5 12h14" /></svg>);
    case 'back':
      return (<svg {...p}><path d="M15 5l-7 7 7 7" /></svg>);
    case 'close':
      return (<svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>);
    case 'expand':
      return (<svg {...p}><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>);
    case 'send':
      return (<svg {...p} fill="currentColor" stroke="none"><path d="M3.4 20.6 21.6 12.8c.7-.3.7-1.3 0-1.6L3.4 3.4c-.7-.3-1.4.3-1.2 1l1.9 6.1c.1.4.4.6.8.7l8.3 1-8.3 1c-.4 0-.7.3-.8.7l-1.9 6.1c-.2.7.5 1.3 1.2 1z" /></svg>);
    case 'photo':
      return (<svg {...p}><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8.5 8" /></svg>);
    case 'pin':
      return (<svg {...p}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg>);
    case 'camera':
      return (<svg {...p}><rect x="3" y="7" width="13" height="10" rx="2" /><path d="M16 10.5l5-2.5v8l-5-2.5" /></svg>);
    case 'group':
      return (<svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="16.5" cy="9" r="2.6" /><path d="M15.5 14.2c2.6 0 4.4 1.6 5 4.3" /></svg>);
    case 'people':
      return (<svg {...p}><path d="M12 5v14M5 12h14" /><circle cx="12" cy="12" r="9" /></svg>);
  }
}

function Avatar({ thread, size = 44 }: { thread: UnifiedThread; size?: number }) {
  return (
    <span className={`uchat-avatar uchat-avatar--${thread.kind}`} style={{ width: size, height: size }} aria-hidden>
      {thread.kind === 'control' ? (
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      ) : thread.kind === 'group' ? (
        <Icon name="group" size={size * 0.52} />
      ) : (
        chatInitials(thread.title)
      )}
    </span>
  );
}

function preview(m: UnifiedMessage | undefined) {
  if (!m) return 'No messages yet';
  const who = m.from === 'me' ? 'You: ' : '';
  if (m.attachment?.type === 'image') return `${who}📷 Photo`;
  if (m.attachment?.type === 'file') return `${who}📎 ${m.attachment.name}`;
  if (m.attachment?.type === 'location') return `${who}📍 Live location`;
  if (m.attachment?.type === 'snapshot') return `${who}📹 Camera snapshot`;
  if (m.attachment?.type === 'doc') return `${who}📄 ${m.attachment.title}`;
  return `${who}${m.text ?? ''}`;
}

const INTERNAL_DOCS: { slug: string; title: string; code: string; kind: string }[] = [
  { slug: 'emergency-protection', title: 'Emergency protection file', code: 'SEC-PROT-4DS-001', kind: 'Protection file' },
  { slug: 'evidence', title: 'Evidence vault file', code: '4DS-EVD-01', kind: 'Evidence vault' },
  { slug: 'policies', title: 'Policies & regulations', code: '4DS-POL-01', kind: 'Policies' },
  { slug: 'terms', title: 'Terms & Conditions', code: '4DS-TC-01', kind: 'Agreement' },
  { slug: 'privacy', title: 'Privacy notice (POPIA)', code: '4DS-PN-01', kind: 'Privacy notice' },
  { slug: 'devices', title: 'Trusted devices record', code: '4DS-DEV-01', kind: 'Device record' },
  { slug: 'membership', title: 'Membership certificate', code: '4DS-MEM-01', kind: 'Certificate' },
  { slug: 'home-installation', title: 'Home security installation record', code: '4DS-INS-01', kind: 'Installation record' },
  { slug: 'vehicle-fitment', title: 'Vehicle tracking & immobiliser fitment certificate', code: '4DS-FIT-01', kind: 'Certificate' },
];

function DocIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}

function AttachmentView({ a, owner }: { a: ChatAttachment; owner: boolean }) {
  if (a.type === 'doc') {
    return (
      <span className="uchat-att uchat-att--doc" data-doc-card>
        <span className="uchat-att__doc-ic" aria-hidden><DocIcon size={22} /></span>
        <span className="uchat-att__meta">
          <strong>{a.title}</strong>
          <small>{a.code} · {a.kind}</small>
        </span>
        <Link className="uchat-att__view" href={`${owner ? '/owner/p' : '/portal'}/documents/${a.slug}/view`}>View</Link>
      </span>
    );
  }
  if (a.type === 'image') {
    return (
      <span className="uchat-att uchat-att--image">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.dataUrl} alt={a.name} />
      </span>
    );
  }
  if (a.type === 'file') {
    return (
      <span className="uchat-att uchat-att--file">
        <span className="uchat-att__ic" aria-hidden>📎</span>
        <span className="uchat-att__meta">
          <strong>{a.name}</strong>
          <small>{formatBytes(a.size)}</small>
        </span>
      </span>
    );
  }
  if (a.type === 'location') {
    return (
      <a className="uchat-att uchat-att--loc" href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noopener noreferrer">
        <span className="uchat-att__map" aria-hidden>
          <Icon name="pin" size={22} />
        </span>
        <span className="uchat-att__meta">
          <strong>Live location</strong>
          <small>{a.label}</small>
          <small>{a.lat.toFixed(4)}, {a.lng.toFixed(4)}</small>
        </span>
      </a>
    );
  }
  return (
    <span className="uchat-att uchat-att--snap">
      <span className="uchat-att__snap" aria-hidden>
        <span className="uchat-att__live"><i /> LIVE</span>
        <Icon name="camera" size={26} />
      </span>
      <span className="uchat-att__meta">
        <strong>Camera snapshot</strong>
        <small>{a.camera} · CH {a.channel} · {a.site}</small>
      </span>
    </span>
  );
}

/** The one chat hub: list (Control Room, family 1:1, groups, + New group) and conversations. */
export function UnifiedChat({
  variant = 'page',
  initialThreadId = null,
  fullHref,
  onClose,
}: {
  variant?: 'page' | 'mini';
  initialThreadId?: string | null;
  fullHref?: string;
  onClose?: () => void;
}) {
  const chat = useUnifiedChat();
  const { data: famData } = useApi(() => clientApi.get<ApiResponse<FamilyApi>>('/client/family'), []);
  const contacts = useMemo(() => chatContacts(famData?.data), [famData]);
  useEffect(() => {
    syncFamilyThreads(contacts);
  }, [contacts]);

  const [activeId, setActiveId] = useState<string | null>(initialThreadId);
  const [newGroup, setNewGroup] = useState(false);
  const threads = useMemo(() => sortThreads(chat.threads), [chat.threads]);
  const active = activeId ? chat.threads.find((t) => t.id === activeId) ?? null : null;

  useEffect(() => {
    if (initialThreadId) setActiveId(initialThreadId);
  }, [initialThreadId]);

  useEffect(() => {
    if (active?.unread) markThreadRead(active.id);
  }, [active?.id, active?.unread]);

  const contactFor = (t: UnifiedThread): ChatContact | undefined => (t.kind === 'direct' ? contacts.find((c) => c.id === t.memberIds[0]) : undefined);

  return (
    <div className={`uchat uchat--${variant}`} data-unified-chat={variant}>
      {active ? (
        <Conversation
          thread={active}
          contact={contactFor(active)}
          contacts={contacts}
          variant={variant}
          fullHref={fullHref}
          onBack={() => setActiveId(null)}
          onClose={onClose}
        />
      ) : (
        <>
          <div className="uchat-head">
            <div className="uchat-head__title">
              <strong>Chats</strong>
              <small>Control room, family and groups</small>
            </div>
            <button type="button" className="uchat-newgroup" onClick={() => setNewGroup(true)} data-new-group>
              <Icon name="plus" size={15} /> New group
            </button>
            {variant === 'mini' && fullHref ? (
              <Link href={fullHref} className="uchat-iconbtn" aria-label="Open full chat" onClick={onClose}>
                <Icon name="expand" size={17} />
              </Link>
            ) : null}
            {variant === 'mini' && onClose ? (
              <button type="button" className="uchat-iconbtn" aria-label="Close chat" onClick={onClose} data-mini-chat-close>
                <Icon name="close" size={18} />
              </button>
            ) : null}
          </div>
          <ul className="uchat-list" aria-label="Chats">
            {threads.map((t) => {
              const last = t.messages[t.messages.length - 1];
              const c = contactFor(t);
              return (
                <li key={t.id}>
                  <button type="button" className={`uchat-row${t.pinned ? ' is-pinned' : ''}`} onClick={() => setActiveId(t.id)} data-thread={t.id}>
                    <span className="uchat-row__avatar">
                      <Avatar thread={t} />
                      {c?.online ? <i className="uchat-row__online" aria-label="Online" /> : null}
                    </span>
                    <span className="uchat-row__body">
                      <span className="uchat-row__top">
                        <strong>{t.title}</strong>
                        <time>{last ? chatTime(last.at) : ''}</time>
                      </span>
                      <span className="uchat-row__bottom">
                        <small>
                          {t.kind === 'control' && !last ? '24/7 dispatch & armed response' : preview(last)}
                        </small>
                        {t.unread ? <b className="uchat-badge">{t.unread}</b> : null}
                      </span>
                      {t.kind === 'control' ? <em className="uchat-row__tag">Pinned · 24/7 dispatch &amp; armed response</em> : null}
                      {t.kind === 'group' ? <em className="uchat-row__tag">{t.memberIds.length + 1} participants</em> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {newGroup ? (
        <NewGroupSheet
          contacts={contacts}
          onCancel={() => setNewGroup(false)}
          onCreate={(name, ids, cr) => {
            const id = createGroupThread(name, ids, cr);
            setNewGroup(false);
            setActiveId(id);
          }}
        />
      ) : null}
    </div>
  );
}

function NewGroupSheet({
  contacts,
  onCancel,
  onCreate,
}: {
  contacts: ChatContact[];
  onCancel: () => void;
  onCreate: (name: string, ids: string[], includeControlRoom: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [cr, setCr] = useState(false);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const canCreate = name.trim().length > 0 && (picked.length > 0 || cr);
  return (
    <div className="uchat-modal" role="dialog" aria-modal="true" aria-label="New group" data-new-group-sheet>
      <button type="button" className="uchat-modal__scrim" aria-label="Cancel" onClick={onCancel} />
      <div className="uchat-modal__card">
        <div className="uchat-modal__head">
          <strong>New group</strong>
          <button type="button" className="uchat-iconbtn" aria-label="Cancel" onClick={onCancel}>
            <Icon name="close" size={17} />
          </button>
        </div>
        <label className="uchat-modal__field">
          <span>Group name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend plans" maxLength={40} autoFocus data-group-name />
        </label>
        <p className="uchat-modal__label">Add members</p>
        <ul className="uchat-modal__members">
          <li>
            <button type="button" role="checkbox" aria-checked={cr} className={`uchat-member${cr ? ' is-on' : ''}`} onClick={() => setCr((v) => !v)}>
              <span className="uchat-avatar uchat-avatar--control" style={{ width: 34, height: 34 }} aria-hidden>CR</span>
              <span className="uchat-member__meta"><strong>Control Room</strong><small>24/7 dispatch</small></span>
              <i className="uchat-check" aria-hidden />
            </button>
          </li>
          {contacts.map((c) => {
            const on = picked.includes(c.id);
            return (
              <li key={c.id}>
                <button type="button" role="checkbox" aria-checked={on} className={`uchat-member${on ? ' is-on' : ''}`} onClick={() => toggle(c.id)}>
                  <span className="uchat-avatar uchat-avatar--direct" style={{ width: 34, height: 34 }} aria-hidden>{chatInitials(c.name)}</span>
                  <span className="uchat-member__meta"><strong>{c.name}</strong><small>{c.relationship ?? 'Family member'}</small></span>
                  <i className="uchat-check" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="uchat-modal__create" disabled={!canCreate} onClick={() => onCreate(name, picked, cr)} data-create-group>
          Create group
        </button>
      </div>
    </div>
  );
}

function Conversation({
  thread,
  contact,
  contacts,
  variant,
  fullHref,
  onBack,
  onClose,
}: {
  thread: UnifiedThread;
  contact?: ChatContact;
  contacts: ChatContact[];
  variant: 'page' | 'mini';
  fullHref?: string;
  onBack: () => void;
  onClose?: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [call, setCall] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [docPick, setDocPick] = useState(false);
  const pathname = usePathname() ?? '';
  const owner = pathname.startsWith('/owner');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length, thread.id]);

  const subtitle =
    thread.kind === 'control'
      ? 'Online · 24/7 dispatch & armed response'
      : thread.kind === 'direct'
        ? contact?.status ?? 'Family member'
        : [
            'You',
            ...thread.memberIds.map((id) => (id === 'control' ? 'Control Room' : contacts.find((c) => c.id === id)?.name ?? 'Member')),
          ].join(', ');

  function send() {
    const text = draft.trim();
    if (!text) return;
    sendChatMessage(thread.id, { text });
    setDraft('');
  }

  function onFiles(list: FileList | null) {
    if (!list) return;
    Array.from(list).forEach((f) => {
      if (f.type.startsWith('image/') && f.size < 1_500_000) {
        const reader = new FileReader();
        reader.onload = () => sendChatMessage(thread.id, { attachment: { type: 'image', name: f.name, size: f.size, dataUrl: String(reader.result) } });
        reader.readAsDataURL(f);
      } else if (f.type.startsWith('image/')) {
        // Large image: keep a smaller preview.
        const url = URL.createObjectURL(f);
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, 900 / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
          sendChatMessage(thread.id, { attachment: { type: 'image', name: f.name, size: f.size, dataUrl: canvas.toDataURL('image/jpeg', 0.8) } });
          URL.revokeObjectURL(url);
        };
        img.onerror = () => {
          sendChatMessage(thread.id, { attachment: { type: 'file', name: f.name, size: f.size } });
          URL.revokeObjectURL(url);
        };
        img.src = url;
      } else {
        sendChatMessage(thread.id, { attachment: { type: 'file', name: f.name, size: f.size } });
      }
    });
    setAttachOpen(false);
  }

  function shareLocation() {
    setAttachOpen(false);
    const drop = (lat: number, lng: number) =>
      sendChatMessage(thread.id, { attachment: { type: 'location', lat, lng, label: '12 Jacaranda Close, Sunnyvale Estate' } });
    if (navigator.geolocation) {
      let done = false;
      const once = (lat: number, lng: number) => {
        if (done) return;
        done = true;
        drop(lat, lng);
      };
      const t = window.setTimeout(() => once(FAMILY_HOME.lat, FAMILY_HOME.lng), 4000);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(t);
          once(pos.coords.latitude, pos.coords.longitude);
        },
        () => {
          window.clearTimeout(t);
          once(FAMILY_HOME.lat, FAMILY_HOME.lng);
        },
        { timeout: 3500, maximumAge: 60_000 },
      );
    } else drop(FAMILY_HOME.lat, FAMILY_HOME.lng);
  }

  function snapshot() {
    setAttachOpen(false);
    sendChatMessage(thread.id, { attachment: { type: 'snapshot', camera: 'Front gate', channel: 1, site: 'Home' } });
  }

  function startCall() {
    if (thread.kind === 'control') {
      startControlRoomVoiceCall();
      return;
    }
    setCall(true);
  }

  const callLabel = thread.kind === 'group' ? 'Start group voice call' : `Call ${thread.title}`;

  return (
    <>
      <div className="uchat-head uchat-head--conv">
        <button type="button" className="uchat-iconbtn" aria-label="Back to chats" onClick={onBack} data-chat-back>
          <Icon name="back" size={20} />
        </button>
        <Avatar thread={thread} size={36} />
        <div className="uchat-head__title">
          <strong>{thread.title}</strong>
          <small>{subtitle}</small>
        </div>
        <button type="button" className="uchat-iconbtn uchat-iconbtn--call" aria-label={callLabel} title={callLabel} onClick={startCall} data-chat-call-btn>
          <Icon name="phone" size={19} />
        </button>
        {variant === 'mini' && fullHref ? (
          <Link href={`${fullHref}?thread=${encodeURIComponent(thread.id)}`} className="uchat-iconbtn" aria-label="Open full chat" onClick={onClose}>
            <Icon name="expand" size={17} />
          </Link>
        ) : null}
        {variant === 'mini' && onClose ? (
          <button type="button" className="uchat-iconbtn" aria-label="Close chat" onClick={onClose} data-mini-chat-close>
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>

      <div className="uchat-msgs" role="log" aria-live="polite">
        {thread.messages.map((m) =>
          m.from === 'system' ? (
            <p key={m.id} className="uchat-system">{m.text}</p>
          ) : (
            <div key={m.id} className={`uchat-msg${m.from === 'me' ? ' is-me' : ''}`}>
              {thread.kind === 'group' && m.from !== 'me' ? <span className="uchat-msg__sender">{m.senderName}</span> : null}
              {m.attachment ? <AttachmentView a={m.attachment} owner={owner} /> : null}
              {m.text ? <span className="uchat-msg__text">{m.text}</span> : null}
              <time>{chatTime(m.at)}</time>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      <div className="uchat-compose">
        {attachOpen ? (
          <div className="uchat-attach" role="menu" aria-label="Attach" data-attach-menu>
            <button type="button" role="menuitem" onClick={() => fileRef.current?.click()}>
              <span className="uchat-attach__ic uchat-attach__ic--photo"><Icon name="photo" size={20} /></span>
              Photo / File
            </button>
            <button type="button" role="menuitem" onClick={shareLocation}>
              <span className="uchat-attach__ic uchat-attach__ic--pin"><Icon name="pin" size={20} /></span>
              Share live location
            </button>
            <button type="button" role="menuitem" onClick={snapshot}>
              <span className="uchat-attach__ic uchat-attach__ic--cam"><Icon name="camera" size={20} /></span>
              Camera snapshot
            </button>
            <button type="button" role="menuitem" onClick={() => { setAttachOpen(false); setDocPick(true); }} data-attach-doc>
              <span className="uchat-attach__ic uchat-attach__ic--doc"><DocIcon size={20} /></span>
              <span className="uchat-attach__lbl">Internal document<small>From your Documents or Evidence vault</small></span>
            </button>
          </div>
        ) : null}
        <input ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} data-attach-input />
        <button type="button" className={`uchat-iconbtn uchat-compose__attach${attachOpen ? ' is-open' : ''}`} aria-label="Attach" aria-expanded={attachOpen} onClick={() => setAttachOpen((v) => !v)} data-attach-btn>
          <Icon name="plus" size={22} />
        </button>
        <input
          className="uchat-compose__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          onFocus={() => setAttachOpen(false)}
          placeholder="Message"
          aria-label="Message"
        />
        <button type="button" className="uchat-compose__send" aria-label="Send" onClick={send} disabled={!draft.trim()} data-chat-send>
          <Icon name="send" size={18} />
        </button>
      </div>

      {docPick ? (
        <div className="uchat-modal" role="dialog" aria-modal="true" aria-label="Send an internal document" data-doc-picker>
          <button type="button" className="uchat-modal__scrim" aria-label="Cancel" onClick={() => setDocPick(false)} />
          <div className="uchat-modal__card">
            <div className="uchat-modal__head">
              <strong>Internal document</strong>
              <button type="button" className="uchat-iconbtn" aria-label="Cancel" onClick={() => setDocPick(false)}>
                <Icon name="close" size={17} />
              </button>
            </div>
            <p className="uchat-modal__label">Send a file from your Documents or Evidence vault</p>
            <ul className="uchat-modal__members uchat-doclist">
              {INTERNAL_DOCS.map((d) => (
                <li key={d.slug}>
                  <button
                    type="button"
                    className="uchat-member"
                    data-doc-option={d.slug}
                    onClick={() => {
                      sendChatMessage(thread.id, { attachment: { type: 'doc', slug: d.slug, title: d.title, code: d.code, kind: d.kind } });
                      setDocPick(false);
                    }}
                  >
                    <span className="uchat-doclist__ic" aria-hidden><DocIcon size={18} /></span>
                    <span className="uchat-member__meta"><strong>{d.title}</strong><small>{d.code} · {d.kind}</small></span>
                    <span className="uchat-doclist__send">Send</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {call ? (
        <ChatCallOverlay
          title={thread.title}
          subtitle={thread.kind === 'group' ? subtitle : contact?.relationship ?? 'Family member'}
          initials={chatInitials(thread.title)}
          group={thread.kind === 'group'}
          phone={contact?.phone ?? null}
          onClose={() => setCall(false)}
        />
      ) : null}
    </>
  );
}
