import { buildPdf } from '@/lib/reports/pdf';
import { tripReportDoc } from '@/lib/reports/fleet-reports';
import { DEMO_VEHICLES } from '@/lib/nexus-demo/fleet';
import { reportFilename } from '@/lib/messaging/bot';

export const dynamic = 'force-dynamic';

export function GET(req: Request) {
  const u = new URL(req.url);
  const vehicleId = u.searchParams.get('vehicle') ?? DEMO_VEHICLES[0].id;
  const d = u.searchParams.get('date');
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date();
  const v = DEMO_VEHICLES.find((x) => x.id === vehicleId) ?? DEMO_VEHICLES[0];
  const pdf = buildPdf(tripReportDoc(v.id, date, u.searchParams.get('brand') ?? undefined));
  return new Response(pdf as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${u.searchParams.get('download') ? 'attachment' : 'inline'}; filename="${reportFilename(v, date)}"`,
      'Cache-Control': 'no-store',
    },
  });
}
