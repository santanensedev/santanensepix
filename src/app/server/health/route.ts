import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'santanense-pix',
    wooviConfigured: Boolean(process.env.WOOVI_APP_ID),
    webhookSecretConfigured: Boolean(process.env.WOOVI_WEBHOOK_SECRET),
    pbConfigured: Boolean(process.env.PB_SUPERUSER_EMAIL && process.env.PB_SUPERUSER_PASSWORD),
  });
}
