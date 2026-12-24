'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MINI_CHAT_EVENT } from '@/lib/unified-chat-store';
import { UnifiedChat } from './UnifiedChat';

/** Floating mini-chat popup (over the Home map and other portal pages), opened by the floating Chat button. */
export function MiniChatHost() {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const owner = pathname.startsWith('/owner');

  useEffect(() => {
    const onEvt = (e: Event) => {
      const d = (e as CustomEvent<{ open: boolean; threadId?: string | null }>).detail;
      setOpen(Boolean(d?.open));
      setThreadId(d?.threadId ?? null);
    };
    window.addEventListener(MINI_CHAT_EVENT, onEvt);
    return () => window.removeEventListener(MINI_CHAT_EVENT, onEvt);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div className="mini-chat" role="dialog" aria-label="Chat" data-mini-chat>
      <UnifiedChat variant="mini" initialThreadId={threadId} fullHref={owner ? '/owner/p/chat' : '/portal/chat'} onClose={() => setOpen(false)} />
    </div>
  );
}
