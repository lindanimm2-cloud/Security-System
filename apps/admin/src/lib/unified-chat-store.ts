'use client';

import { useSyncExternalStore } from 'react';
import { familyAgo, type FamilyApiMember } from '@/lib/family-map-data';

/** One chat system for the client: Control Room, family 1:1 chats and groups. Persisted in localStorage. */

export type ChatKind = 'control' | 'direct' | 'group';

export type ChatAttachment =
  | { type: 'image'; name: string; size: number; dataUrl: string }
  | { type: 'file'; name: string; size: number }
  | { type: 'location'; lat: number; lng: number; label: string }
  | { type: 'snapshot'; camera: string; channel: number; site: string }
  | { type: 'doc'; slug: string; title: string; code: string; kind: string };

export type UnifiedMessage = {
  id: string;
  from: 'me' | string;
  senderName: string;
  text?: string;
  attachment?: ChatAttachment;
  at: number;
};

export type UnifiedThread = {
  id: string;
  kind: ChatKind;
  title: string;
  memberIds: string[];
  pinned?: boolean;
  createdAt: number;
  unread: number;
  messages: UnifiedMessage[];
};

export type ChatContact = {
  id: string;
  name: string;
  relationship?: string | null;
  online: boolean;
  status: string;
  phone?: string | null;
};

type ChatState = { threads: UnifiedThread[]; seeded: boolean };

const KEY = 'unified-chat-v1';
export const CONTROL_ROOM_ID = 'control-room';
export const FAMILY_GROUP_ID = 'group-family-safety';
const EVENT = 'unified-chat-change';

let state: ChatState | null = null;
const listeners = new Set<() => void>();

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function seed(): ChatState {
  const now = Date.now();
  const min = 60_000;
  return {
    seeded: true,
    threads: [
      {
        id: CONTROL_ROOM_ID,
        kind: 'control',
        title: 'Control Room',
        memberIds: [],
        pinned: true,
        createdAt: now - 3 * 24 * 60 * min,
        unread: 1,
        messages: [
          { id: 'cr-1', from: 'control', senderName: 'Control Room', text: 'Good evening. The control room is online 24/7 for dispatch and armed response.', at: now - 95 * min },
          { id: 'cr-2', from: 'control', senderName: 'Control Room', text: 'Your home alarm was armed at 18:42. All zones normal.', at: now - 22 * min },
        ],
      },
      {
        id: FAMILY_GROUP_ID,
        kind: 'group',
        title: 'Family safety',
        memberIds: [],
        createdAt: now - 2 * 24 * 60 * min,
        unread: 0,
        messages: [
          { id: 'fg-1', from: 'demo-fam-1', senderName: 'Thandi', text: 'Reached school safely 👍', at: now - 140 * min },
          { id: 'fg-2', from: 'me', senderName: 'You', text: 'Thanks for letting us know.', at: now - 136 * min },
        ],
      },
    ],
  };
}

function load(): ChatState {
  if (state) return state;
  if (typeof window === 'undefined') return { threads: [], seeded: false };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatState;
      if (parsed && Array.isArray(parsed.threads)) {
        state = parsed;
        return state;
      }
    }
  } catch {
    /* ignore */
  }
  state = seed();
  save();
  return state;
}

function save() {
  if (!state || typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Quota: drop inline image data from older messages and retry once.
    try {
      const slim: ChatState = {
        ...state,
        threads: state.threads.map((t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.attachment?.type === 'image' ? { ...m, attachment: { type: 'file', name: m.attachment.name, size: m.attachment.size } } : m,
          ),
        })),
      };
      localStorage.setItem(KEY, JSON.stringify(slim));
    } catch {
      /* ignore */
    }
  }
}

function commit(next: ChatState) {
  state = next;
  save();
  listeners.forEach((l) => l());
  try {
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* ignore */
  }
}

function update(fn: (s: ChatState) => ChatState) {
  commit(fn(load()));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = null;
      cb();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

const EMPTY: ChatState = { threads: [], seeded: false };

export function useUnifiedChat(): ChatState {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

export function getChatState() {
  return load();
}

/** Build chat contacts from the same /client/family members as Family Tracking (excluding the account holder). */
export function chatContacts(data: { members?: (FamilyApiMember & { userId?: string; phone?: string | null })[]; ownerUserId?: string } | null | undefined): ChatContact[] {
  const members = data?.members ?? [];
  return members
    .filter((m) => m.relationship !== 'Account holder' && (!data?.ownerUserId || (m.userId ?? m.id) !== data.ownerUserId))
    .map((m, idx) => ({
      id: m.id,
      name: m.nickname ?? m.name,
      relationship: m.relationship,
      online: m.trackingEnabled && idx === 0,
      status: m.trackingEnabled && idx === 0 ? 'Online' : m.trackingEnabled ? `Last seen ${familyAgo(m.lastLocationAt, 12)}` : 'Last seen yesterday',
      phone: m.phone ?? null,
    }));
}

/** Make sure each family member has a 1:1 thread and the default family group lists them. */
export function syncFamilyThreads(contacts: ChatContact[]) {
  if (!contacts.length) return;
  const s = load();
  let changed = false;
  const threads = [...s.threads];
  const now = Date.now();
  contacts.forEach((c, idx) => {
    const id = `dm-${c.id}`;
    const existing = threads.find((t) => t.id === id);
    if (!existing) {
      changed = true;
      threads.push({
        id,
        kind: 'direct',
        title: c.name,
        memberIds: [c.id],
        createdAt: now - (idx + 1) * 60_000,
        unread: 0,
        messages:
          idx === 0
            ? [{ id: `${id}-m1`, from: c.id, senderName: c.name, text: 'Hi! Are we still on for dinner tonight?', at: now - 48 * 60_000 }]
            : [{ id: `${id}-m1`, from: c.id, senderName: c.name, text: 'Call me when you get home.', at: now - 5 * 60 * 60_000 }],
      });
    } else if (existing.title !== c.name) {
      changed = true;
      threads[threads.indexOf(existing)] = { ...existing, title: c.name };
    }
  });
  const group = threads.find((t) => t.id === FAMILY_GROUP_ID);
  if (group && group.memberIds.length === 0) {
    changed = true;
    threads[threads.indexOf(group)] = { ...group, memberIds: contacts.map((c) => c.id) };
  }
  if (changed) commit({ ...s, threads });
}

export function sendChatMessage(threadId: string, msg: { text?: string; attachment?: ChatAttachment }) {
  update((s) => ({
    ...s,
    threads: s.threads.map((t) =>
      t.id === threadId
        ? { ...t, messages: [...t.messages, { id: uid('m'), from: 'me', senderName: 'You', text: msg.text, attachment: msg.attachment, at: Date.now() }] }
        : t,
    ),
  }));
}

export function markThreadRead(threadId: string) {
  const s = load();
  const t = s.threads.find((x) => x.id === threadId);
  if (!t || !t.unread) return;
  update((st) => ({ ...st, threads: st.threads.map((x) => (x.id === threadId ? { ...x, unread: 0 } : x)) }));
}

export function createGroupThread(name: string, memberIds: string[], includeControlRoom: boolean): string {
  const id = uid('group');
  const now = Date.now();
  const ids = includeControlRoom ? ['control', ...memberIds] : [...memberIds];
  update((s) => ({
    ...s,
    threads: [
      ...s.threads,
      {
        id,
        kind: 'group',
        title: name.trim() || 'New group',
        memberIds: ids,
        createdAt: now,
        unread: 0,
        messages: [{ id: uid('m'), from: 'system', senderName: '', text: 'You created this group.', at: now }],
      },
    ],
  }));
  return id;
}

export function sortThreads(threads: UnifiedThread[]) {
  const last = (t: UnifiedThread) => t.messages[t.messages.length - 1]?.at ?? t.createdAt;
  const rank = (t: UnifiedThread) => (t.pinned ? 0 : t.kind === 'direct' ? 1 : 2);
  return [...threads].sort((a, b) => rank(a) - rank(b) || last(b) - last(a));
}

export function totalUnread(threads: UnifiedThread[]) {
  return threads.reduce((n, t) => n + (t.unread || 0), 0);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function chatTime(at: number) {
  const d = new Date(at);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const yest = new Date(now.getTime() - 86_400_000);
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/* Mini-chat popup open/close (shared by the floating Chat button and the Home map). */
export const MINI_CHAT_EVENT = 'unified-mini-chat';
export function openMiniChat(threadId?: string) {
  window.dispatchEvent(new CustomEvent(MINI_CHAT_EVENT, { detail: { open: true, threadId: threadId ?? null } }));
}
export function closeMiniChat() {
  window.dispatchEvent(new CustomEvent(MINI_CHAT_EVENT, { detail: { open: false } }));
}
