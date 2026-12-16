'use client';

import { CallMiniPlayer } from './CallMiniPlayer';
import { CallProvider } from './CallProvider';
import { CctvMiniPlayer } from '@/components/cctv/CctvMiniPlayer';
import { VoiceCallClient } from '@/components/voice/VoiceCallClient';

export function CallShell({ children }: { children: React.ReactNode }) {
  return (
    <CallProvider>
      {children}
      <CallMiniPlayer />
      <CctvMiniPlayer />
      <VoiceCallClient />
    </CallProvider>
  );
}
