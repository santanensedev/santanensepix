import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminPB, withPBRetry } from '@/lib/pb-server';
import { extractWooviChargeData, fetchWooviCharge } from '@/lib/woovi';
import type { ChargeRecord, ChargeStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(request: Request) {
  try {
    const expectedSecret = process.env.WOOVI_WEBHOOK_SECRET || '';
    if (expectedSecret) {
      const provided =
        request.headers.get('authorization') ||
        request.headers.get('x-webhook-secret') ||
        '';
      const cleanedProvided = provided.replace(/^Bearer\s+/i, '').trim();
      if (!cleanedProvided || !timingSafeEqualStr(cleanedProvided, expectedSecret)) {
        return NextResponse.json({ error: 'Webhook não autorizado.' }, { status: 401 });
      }
    }

    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload) {
      return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
    }

    // Woovi sends a test ping when configuring the webhook
    if (payload.evento === 'teste_webhook' || payload.event === 'teste_webhook') {
      return NextResponse.json({ ok: true, test: true });
    }

    const eventName = String(payload.event || '').toUpperCase();
    const extracted = extractWooviChargeData(payload);

    if (!extracted.correlationID) {
      return NextResponse.json({ ok: true, ignored: 'missing_correlation_id' });
    }

    let nextStatus: ChargeStatus | undefined = extracted.status;
    if (
      eventName === 'OPENPIX:CHARGE_COMPLETED' ||
      eventName === 'OPENPIX:CHARGE_COMPLETED_NOT_SAME_CUSTOMER_PAYER'
    ) {
      nextStatus = 'COMPLETED';
    } else if (eventName === 'OPENPIX:CHARGE_EXPIRED') {
      nextStatus = 'EXPIRED';
    }

    const pb = await getAdminPB();
    let existing: ChargeRecord | null = null;
    try {
      existing = await withPBRetry(() =>
        pb
          .collection('charges')
          .getFirstListItem<ChargeRecord>(
            pb.filter('correlation_id = {:cid}', { cid: extracted.correlationID })
          )
      );
    } catch {
      return NextResponse.json({ ok: true, ignored: 'charge_not_found' });
    }

    let payerName = extracted.payerName || '';
    let payerTaxId = extracted.payerTaxId || '';
    let paidAt = extracted.paidAt || '';
    let transactionId = extracted.transactionId || '';

    // Enrich payer Name & CPF via Woovi GET /api/v1/charge/{id} if paid and missing in webhook payload
    if (nextStatus === 'COMPLETED' && (!payerName || !payerTaxId) && process.env.WOOVI_APP_ID) {
      try {
        const enriched = await fetchWooviCharge(extracted.correlationID);
        payerName = payerName || enriched.payerName || '';
        payerTaxId = payerTaxId || enriched.payerTaxId || '';
        paidAt = paidAt || enriched.paidAt || '';
        transactionId = transactionId || enriched.transactionId || '';
      } catch (enrichErr) {
        console.warn('[webhook] Falha ao enriquecer pagador via API Woovi:', enrichErr);
      }
    }

    const updateData: Record<string, unknown> = {};
    if (nextStatus && nextStatus !== existing.status) {
      // Never regress a REFUNDED or COMPLETED charge back to ACTIVE/EXPIRED
      if (existing.status !== 'REFUNDED' && existing.status !== 'COMPLETED') {
        updateData.status = nextStatus;
      }
    }
    if (extracted.createdAt && !existing.woovi_created_at) {
      updateData.woovi_created_at = extracted.createdAt;
    }
    if (paidAt && !existing.paid_at) {
      updateData.paid_at = paidAt;
    } else if (nextStatus === 'COMPLETED' && !existing.paid_at) {
      updateData.paid_at = new Date().toISOString();
    }
    if (payerName) updateData.payer_name = payerName;
    if (payerTaxId) updateData.payer_tax_id = payerTaxId;
    if (transactionId) updateData.transaction_id = transactionId;

    if (Object.keys(updateData).length > 0) {
      await withPBRetry(() => pb.collection('charges').update(existing!.id, updateData));
    }

    return NextResponse.json({ ok: true, updated: Object.keys(updateData) });
  } catch (err: unknown) {
    console.error('[POST /server/woovi/webhook]', err);
    return NextResponse.json({ error: 'Erro interno ao processar webhook.' }, { status: 500 });
  }
}
