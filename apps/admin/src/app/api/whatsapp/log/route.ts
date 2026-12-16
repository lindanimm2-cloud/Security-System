import { NextResponse } from 'next/server';
import { whatsappConfigured } from '@/lib/messaging';
import { readLog } from '@/lib/messaging/store';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({
    configured: whatsappConfigured(),
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ? `…${process.env.WHATSAPP_PHONE_NUMBER_ID.slice(-4)}` : null,
    signatureCheck: Boolean(process.env.WHATSAPP_APP_SECRET),
    entries: readLog(),
  });
}
