import { notFound } from 'next/navigation';

/**
 * Owner copies of client portal pages (/owner/p/<path> renders /portal/<path>) so links
 * opened from the owner's More page stay inside the owner section and keep the owner tab bar.
 */
type Loader = () => Promise<{ default: React.ComponentType<Record<string, unknown>> }>;

const PAGES: Record<string, Loader> = {
  more: () => import('@/app/portal/more/page'),
  settings: () => import('@/app/portal/settings/page'),
  profile: () => import('@/app/portal/profile/page'),
  updates: () => import('@/app/portal/updates/page'),
  subscription: () => import('@/app/portal/subscription/page'),
  'subscription/upgrade': () => import('@/app/portal/subscription/upgrade/page'),
  billing: () => import('@/app/portal/billing/page'),
  family: () => import('@/app/portal/family/page'),
  medical: () => import('@/app/portal/medical/page'),
  vehicles: () => import('@/app/portal/vehicles/page'),
  home: () => import('@/app/portal/home/page'),
  'home-security': () => import('@/app/portal/home-security/page'),
  incidents: () => import('@/app/portal/incidents/page'),
  security: () => import('@/app/portal/security/page'),
  contacts: () => import('@/app/portal/contacts/page'),
  'safe-zones': () => import('@/app/portal/safe-zones/page'),
  location: () => import('@/app/portal/location/page'),
  overview: () => import('@/app/portal/overview/page'),
  dashboard: () => import('@/app/portal/dashboard/page'),
  'job-details': () => import('@/app/portal/job-details/page'),
  protect: () => import('@/app/portal/protect/page'),
  requests: () => import('@/app/portal/requests/page'),
  messages: () => import('@/app/portal/messages/page'),
  bot: () => import('@/app/portal/bot/page'),
  assistant: () => import('@/app/portal/assistant/page'),
  chat: () => import('@/app/portal/chat/page'),
  emergency: () => import('@/app/portal/emergency/page'),
  evidence: () => import('@/app/portal/evidence/page'),
  'family/chat': () => import('@/app/portal/family/chat/page'),
  personal: () => import('@/app/portal/personal/page'),
  communications: () => import('@/app/portal/communications/page'),
  theft: () => import('@/app/portal/theft/page'),
  documents: () => import('@/app/portal/documents/page'),
  policies: () => import('@/app/portal/policies/page'),
  'documents/terms/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/privacy/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/devices/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/membership/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/home-installation/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/vehicle-fitment/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/emergency-protection/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/policies/view': () => import('@/app/portal/documents/[kind]/view/page'),
  'documents/evidence/view': () => import('@/app/portal/documents/[kind]/view/page'),
};

export default async function OwnerPortalCopyPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const load = PAGES[slug.join('/')];
  if (!load) notFound();
  const mod = await load();
  const Page = mod.default;
  return <Page />;
}
