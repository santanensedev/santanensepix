import { NextResponse } from 'next/server';
import { getAdminPB, verifyUserFromRequest, withPBRetry } from '@/lib/pb-server';
import { fetchWooviCharge, fetchWooviChargeRefunds } from '@/lib/woovi';
import type { ChargeRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await verifyUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: 'ID da cobrança ausente.' }, { status: 400 });
    }

    const pb = await getAdminPB();
    const existing = await withPBRetry(() => pb.collection('charges').getOne<ChargeRecord>(id));

    if (user.role !== 'admin' && existing.created_by !== user.id) {
      return NextResponse.json({ error: 'Acesso negado a esta cobrança.' }, { status: 403 });
    }

    const lookupId = existing.correlation_id || existing.woovi_identifier;
    if (!lookupId) {
      return NextResponse.json({ error: 'Cobrança sem correlationID para consulta.' }, { status: 400 });
    }

    const [latest, refundSummary] = await Promise.all([
      fetchWooviCharge(lookupId),
      fetchWooviChargeRefunds(lookupId),
    ]);

    const updatePayload: Record<string, unknown> = {};
    const resolvedStatus = refundSummary.isRefunded ? 'REFUNDED' : latest.status;
    if (resolvedStatus && resolvedStatus !== existing.status) {
      updatePayload.status = resolvedStatus;
    }
    if (refundSummary.isRefunded) {
      if (refundSummary.totalRefundedValue && refundSummary.totalRefundedValue !== existing.refunded_value) {
        updatePayload.refunded_value = refundSummary.totalRefundedValue;
      }
      if (refundSummary.refundedAt && !existing.refunded_at) {
        updatePayload.refunded_at = refundSummary.refundedAt;
      } else if (!existing.refunded_at) {
        updatePayload.refunded_at = new Date().toISOString();
      }
    }
    if (latest.createdAt && latest.createdAt !== existing.woovi_created_at) {
      updatePayload.woovi_created_at = latest.createdAt;
    }
    if (latest.paidAt && !existing.paid_at) {
      updatePayload.paid_at = latest.paidAt;
    }
    if (latest.payerName && latest.payerName !== existing.payer_name) {
      updatePayload.payer_name = latest.payerName;
    }
    if (latest.payerTaxId && latest.payerTaxId !== existing.payer_tax_id) {
      updatePayload.payer_tax_id = latest.payerTaxId;
    }
    if (latest.transactionId && latest.transactionId !== existing.transaction_id) {
      updatePayload.transaction_id = latest.transactionId;
    }
    if (latest.brCode && !existing.br_code) {
      updatePayload.br_code = latest.brCode;
    }
    if (latest.qrCodeImage && !existing.qr_code_image) {
      updatePayload.qr_code_image = latest.qrCodeImage;
    }
    if (latest.paymentLinkUrl && !existing.payment_link_url) {
      updatePayload.payment_link_url = latest.paymentLinkUrl;
    }

    const updated =
      Object.keys(updatePayload).length > 0
        ? await withPBRetry(() => pb.collection('charges').update<ChargeRecord>(existing.id, updatePayload))
        : existing;

    return NextResponse.json({ charge: updated, changed: Object.keys(updatePayload).length > 0 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao sincronizar cobrança na Woovi.';
    console.error('[POST /server/woovi/charges/[id]/sync]', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
