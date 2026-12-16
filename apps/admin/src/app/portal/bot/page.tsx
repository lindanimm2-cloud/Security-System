'use client';

import { ErrorAlert } from '@/components/ErrorAlert';
import { LoadingSpinner } from '@/components/LoadingSpinner';
import { PortalLayout } from '@/components/portal/PortalLayout';
import { TrackingBotChat } from '@/components/portal/TrackingBotChat';
import { useApi } from '@/hooks/useApi';
import { clientApi, type ApiResponse } from '@/lib/api-client';

type Overview = {
  user: { firstName: string };
  vehicles?: { id: string; registration: string; make: string; model: string; lastKnownLat?: number | null; lastKnownLng?: number | null; speed?: number | null }[];
};

export default function PortalBotPage() {
  return (
    <PortalLayout>
      <BotContent />
    </PortalLayout>
  );
}

function BotContent() {
  const { data, loading, error, reload } = useApi(
    () => clientApi.get<ApiResponse<Overview>>('/client/overview'),
    [],
  );

  if (loading && !data) return <LoadingSpinner label="Opening assistant…" fullScreen />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const ov = data!.data;
  const vehicles = (ov.vehicles ?? []).map((v) => ({
    id: v.id,
    label: `${v.make} ${v.model}`.trim() || v.registration,
    registration: v.registration,
    lat: v.lastKnownLat ?? undefined,
    lng: v.lastKnownLng ?? undefined,
    speed: v.speed ?? undefined,
  }));

  return (
    <div className="portal-bot-page">
      <TrackingBotChat vehicles={vehicles} userName={ov.user.firstName || 'there'} />
    </div>
  );
}
