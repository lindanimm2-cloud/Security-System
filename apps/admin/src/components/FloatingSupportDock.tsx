'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavIcon } from '@/components/nav/NavIcon';
import { useCallsOptional } from '@/components/calls/CallProvider';
import { openMiniChat, totalUnread, useUnifiedChat } from '@/lib/unified-chat-store';

export function FloatingSupportDock({
  chatHref,
  callPhone,
  className = '',
  miniChat = false,
}: {
  chatHref: string;
  callPhone?: string;
  className?: string;
  /** Portal: open the unified mini-chat popup instead of navigating to the chat page. */
  miniChat?: boolean;
}) {
  const calls = useCallsOptional();
  const pathname = usePathname();
  const chat = useUnifiedChat();
  const unread = miniChat ? totalUnread(chat.threads) : 0;
  const hideForActiveSection = /\/(chat|messages|internal-chat|calls|communications|documents)(\/|$)/.test(
    pathname,
  );

  if (calls?.activeCall || calls?.incomingCall || hideForActiveSection) {
    return null;
  }

  return (
    <div className={`support-fab-dock ${className}`.trim()} aria-label="Support shortcuts">
      {miniChat ? (
        <button
          type="button"
          className="support-fab support-fab--chat"
          aria-label={unread ? `Open chat, ${unread} unread` : 'Open chat'}
          onClick={() => openMiniChat()}
          data-chat-fab data-tour="chat"
        >
          <NavIcon name="chat" size={20} />
          <span>Chat</span>
          {unread ? <b className="support-fab__badge">{unread}</b> : null}
        </button>
      ) : (
        <Link href={chatHref} className="support-fab support-fab--chat" aria-label="Open chat">
          <NavIcon name="chat" size={20} />
          <span>Chat</span>
        </Link>
      )}
      {callPhone ? (
        <button
          type="button"
          className="support-fab support-fab--call"
          onClick={() => {
            window.location.href = `tel:${callPhone}`;
          }}
          aria-label="Call dispatch"
        >
          <NavIcon name="calls" size={20} />
          <span>Call</span>
        </button>
      ) : null}
    </div>
  );
}
