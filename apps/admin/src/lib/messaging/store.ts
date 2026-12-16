import type { BotMessage, BotSession } from './types';
import { newSession } from './bot';

/**
 * In-memory session + message log for the WhatsApp webhook.
 * Fine for a single Node instance / demo. For production run several
 * instances behind Redis or the API database (swap these four functions).
 */
export type LogEntry = {
  id: string;
  at: string;
  phone: string;
  direction: 'in' | 'out';
  message: BotMessage | { kind: 'text'; text: string };
  status?: 'sent' | 'failed';
  error?: string;
};

const g = globalThis as unknown as { __nxWa?: { sessions: Map<string, BotSession>; log: LogEntry[] } };
const state = (g.__nxWa ??= { sessions: new Map<string, BotSession>(), log: [] as LogEntry[] });

export function getSession(phone: string, name?: string) {
  return state.sessions.get(phone) ?? newSession(phone, name);
}

export function saveSession(s: BotSession) {
  state.sessions.set(s.phone, s);
}

export function appendLog(e: Omit<LogEntry, 'id' | 'at'>) {
  state.log.push({ ...e, id: `${Date.now()}-${state.log.length}`, at: new Date().toISOString() });
  if (state.log.length > 500) state.log.splice(0, state.log.length - 500);
}

export function readLog(limit = 200) {
  return state.log.slice(-limit);
}

export function findSessionByToken(token: string) {
  for (const s of state.sessions.values()) if (s.confirmToken === token) return s;
  return null;
}
