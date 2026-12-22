import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminPB, verifyUserFromRequest, withPBRetry } from '@/lib/pb-server';
import { createWooviCharge } from '@/lib/woovi';
import type { ChargeRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const user = await verifyUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { error: 'Sessão expirada ou não autorizada. Faça login novamente.' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      value?: number;
      phone?: string;
      comment?: string;
      expiresIn?: number;
    } | null;

    if (!body) {
      return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 });
    }

    const value = Math.round(Number(body.value));
    const phone = String(body.phone || '').trim();
    const comment = String(body.comment || '').trim().slice(0, 255);
    const expiresIn = Math.round(Number(body.expiresIn));

    if (!Number.isFinite(value) || value < 1) {
      return NextResponse.json({ error: 'Informe um valor válido maior que R$ 0,00.' }, { status: 400 });
    }
    if (!phone || phone.replace(/\D/g, '').length < 8) {
      return NextResponse.json({ error: 'Informe um número de telefone válido.' }, { status: 400 });
    }
    if (!Number.isFinite(expiresIn) || expiresIn < 60 || expiresIn > 2592000) {
      return NextResponse.json(
        { error: 'Prazo de expiração deve estar entre 1 minuto e 30 dias.' },
        { status: 400 }
      );
    }

    const correlationID = `stn-${crypto.randomUUID()}`;

    const wooviCharge = await createWooviCharge({
      correlationID,
      value,
      phone,
      comment,
      expiresIn,
    });

    const pb = await getAdminPB();
    const createdByName = user.name?.trim() || user.email;
    const userAgencia = user.agencia?.trim() || '';

    const record = await withPBRetry(() =>
      pb.collection('charges').create<ChargeRecord>({
        correlation_id: wooviCharge.correlationID,
        woovi_identifier: wooviCharge.identifier,
        status: wooviCharge.status,
        value: wooviCharge.value,
        phone,
        comment,
        expires_in: expiresIn,
        woovi_created_at: wooviCharge.createdAt,
        expires_at: wooviCharge.expiresDate,
        created_by: user.id,
        created_by_name: createdByName,
        agencia: userAgencia,
        br_code: wooviCharge.brCode,
        qr_code_image: wooviCharge.qrCodeImage,
        payment_link_url: wooviCharge.paymentLinkUrl,
      })
    );

    return NextResponse.json({ charge: record }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro interno ao criar cobrança.';
    console.error('[POST /server/woovi/charges]', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
