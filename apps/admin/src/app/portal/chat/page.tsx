'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { UnifiedChat } from '@/components/chat/UnifiedChat';

export default function PortalChatHubPage() {
  return (
    <PortalLayout>
      <Suspense fallback={null}>
        <ChatHub />
      </Suspense>
    </PortalLayout>
  );
}

function ChatHub() {
  const params = useSearchParams();
  const thread = params.get('thread');
  return (
    <div className="page-content page-content--chat uchat-page">
      <UnifiedChat variant="page" initialThreadId={thread} />
    </div>
  );
}
