import { buildPdf } from '@/lib/reports/pdf';
import { fleetReportDoc, type FleetReportKind } from '@/lib/reports/fleet-reports';

export const dynamic = 'force-dynamic';

const KINDS: FleetReportKind[] = ['distance-week', 'fuel-week', 'safety', 'dashcam'];

export function GET(req: Request) {
  const u = new URL(req.url);
  const raw = u.searchParams.get('kind') as FleetReportKind | null;
  const kind = raw && KINDS.includes(raw) ? raw : 'distance-week';
  const pdf = buildPdf(fleetReportDoc(kind, u.searchParams.get('brand') ?? undefined));
  const name = `4DS-${kind}-${new Date().toISOString().slice(0, 10)}.pdf`;
  return new Response(pdf as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${u.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}
