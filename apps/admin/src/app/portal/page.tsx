import { redirect } from 'next/navigation';

/** /portal is the live map. The old classic dashboard is gone. */
export default function PortalIndexPage() {
  redirect('/portal/live');
}
