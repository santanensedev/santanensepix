import type { ChargeStatus } from './types';
import { formatPhoneBR } from './format';

function getWooviConfig() {
  const apiUrl = (process.env.WOOVI_API_URL || 'https://api.woovi.com').replace(/\/+$/, '');
  const appId = process.env.WOOVI_APP_ID || '';
  return { apiUrl, appId };
}

export interface WooviCreateChargeInput {
  correlationID: string;
  value: number; // integer in centavos
  phone: string;
  comment?: string;
  expiresIn: number; // seconds
}

export interface WooviNormalizedCharge {
  correlationID: string;
  identifier: string;
  status: ChargeStatus;
  value: number;
  brCode: string;
  qrCodeImage: string;
  paymentLinkUrl: string;
  createdAt: string;
  expiresDate: string;
  paidAt: string;
  payerName: string;
  payerTaxId: string;
  transactionId: string;
}

function normalizeStatus(raw?: string | null): ChargeStatus {
  const s = (raw || '').toUpperCase();
  if (s === 'REFUNDED') return 'REFUNDED';
  if (s === 'COMPLETED' || s === 'PAID') return 'COMPLETED';
  if (s === 'EXPIRED') return 'EXPIRED';
  return 'ACTIVE';
}

function readTaxId(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, unknown>;
    if (typeof obj.taxID === 'string') return obj.taxID;
    if (typeof obj.taxId === 'string') return obj.taxId;
  }
  return '';
}

export function extractWooviChargeData(payload: Record<string, unknown>): Partial<WooviNormalizedCharge> {
  const charge = (payload.charge && typeof payload.charge === 'object'
    ? payload.charge
    : payload) as Record<string, unknown>;
  const pix = (payload.pix && typeof payload.pix === 'object'
    ? payload.pix
    : charge.pix && typeof charge.pix === 'object'
      ? charge.pix
      : null) as Record<string, unknown> | null;

  const pixPayer = (pix?.payer && typeof pix.payer === 'object'
    ? pix.payer
    : null) as Record<string, unknown> | null;
  const chargePayer = (charge.payer && typeof charge.payer === 'object'
    ? charge.payer
    : null) as Record<string, unknown> | null;
  const customer = (charge.customer && typeof charge.customer === 'object'
    ? charge.customer
    : null) as Record<string, unknown> | null;

  const payerName =
    (typeof pixPayer?.name === 'string' && pixPayer.name) ||
    (typeof chargePayer?.name === 'string' && chargePayer.name) ||
    (typeof customer?.name === 'string' && customer.name) ||
    '';

  const payerTaxId =
    readTaxId(pixPayer?.taxID) ||
    readTaxId(chargePayer?.taxID) ||
    readTaxId(customer?.taxID) ||
    '';

  const transactionId =
    (typeof pix?.endToEndId === 'string' && pix.endToEndId) ||
    (typeof pix?.transactionID === 'string' && pix.transactionID) ||
    (typeof charge.transactionID === 'string' && charge.transactionID) ||
    '';

  const paidAt =
    (typeof charge.paidAt === 'string' && charge.paidAt) ||
    (typeof pix?.time === 'string' && pix.time) ||
    '';

  return {
    correlationID: typeof charge.correlationID === 'string' ? charge.correlationID : '',
    identifier: typeof charge.identifier === 'string' ? charge.identifier : '',
    status: charge.status ? normalizeStatus(String(charge.status)) : undefined,
    value: typeof charge.value === 'number' ? charge.value : undefined,
    brCode: typeof charge.brCode === 'string' ? charge.brCode : '',
    qrCodeImage: typeof charge.qrCodeImage === 'string' ? charge.qrCodeImage : '',
    paymentLinkUrl: typeof charge.paymentLinkUrl === 'string' ? charge.paymentLinkUrl : '',
    createdAt: typeof charge.createdAt === 'string' ? charge.createdAt : '',
    expiresDate: typeof charge.expiresDate === 'string' ? charge.expiresDate : '',
    paidAt,
    payerName,
    payerTaxId,
    transactionId,
  };
}

export async function createWooviCharge(input: WooviCreateChargeInput): Promise<WooviNormalizedCharge> {
  const { apiUrl, appId } = getWooviConfig();
  if (!appId) {
    throw new Error('WOOVI_APP_ID não configurado nas variáveis de ambiente do servidor.');
  }

  const formattedPhone = formatPhoneBR(input.phone);
  const trimmedComment = input.comment?.trim() || '';
  const wooviComment = trimmedComment
    ? `${formattedPhone} - ${trimmedComment}`
    : formattedPhone;

  const body: Record<string, unknown> = {
    correlationID: input.correlationID,
    value: input.value,
    expiresIn: input.expiresIn,
    comment: wooviComment.slice(0, 140),
    additionalInfo: [
      { key: 'Telefone', value: input.phone },
    ],
  };

  const res = await fetch(`${apiUrl}/api/v1/charge`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: appId,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Erro HTTP ${res.status} na API da Woovi`;
    throw new Error(errMsg);
  }

  const extracted = extractWooviChargeData(data);
  return {
    correlationID: extracted.correlationID || input.correlationID,
    identifier: extracted.identifier || '',
    status: extracted.status || 'ACTIVE',
    value: extracted.value || input.value,
    brCode: extracted.brCode || (typeof data.brCode === 'string' ? data.brCode : ''),
    qrCodeImage: extracted.qrCodeImage || '',
    paymentLinkUrl: extracted.paymentLinkUrl || '',
    createdAt: extracted.createdAt || new Date().toISOString(),
    expiresDate: extracted.expiresDate || new Date(Date.now() + input.expiresIn * 1000).toISOString(),
    paidAt: extracted.paidAt || '',
    payerName: extracted.payerName || '',
    payerTaxId: extracted.payerTaxId || '',
    transactionId: extracted.transactionId || '',
  };
}

export async function fetchWooviCharge(correlationID: string): Promise<Partial<WooviNormalizedCharge>> {
  const { apiUrl, appId } = getWooviConfig();
  if (!appId) {
    throw new Error('WOOVI_APP_ID não configurado nas variáveis de ambiente do servidor.');
  }

  const res = await fetch(`${apiUrl}/api/v1/charge/${encodeURIComponent(correlationID)}`, {
    method: 'GET',
    headers: {
      Authorization: appId,
    },
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Erro HTTP ${res.status} ao consultar cobrança na Woovi`;
    throw new Error(errMsg);
  }

  return extractWooviChargeData(data);
}

export interface WooviRefundSummary {
  isRefunded: boolean;
  totalRefundedValue: number;
  refundedAt: string;
}

export async function fetchWooviChargeRefunds(correlationID: string): Promise<WooviRefundSummary> {
  const { apiUrl, appId } = getWooviConfig();
  if (!appId) {
    return { isRefunded: false, totalRefundedValue: 0, refundedAt: '' };
  }

  try {
    const res = await fetch(`${apiUrl}/api/v1/charge/${encodeURIComponent(correlationID)}/refund`, {
      method: 'GET',
      headers: {
        Authorization: appId,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return { isRefunded: false, totalRefundedValue: 0, refundedAt: '' };
    }

    const data = (await res.json().catch(() => ({}))) as {
      refunds?: Array<{
        status?: string;
        value?: number;
        time?: string;
      }>;
    };

    const list = Array.isArray(data.refunds) ? data.refunds : [];
    const confirmed = list.filter(
      (r) => String(r.status || '').toUpperCase() === 'CONFIRMED'
    );

    if (confirmed.length === 0) {
      return { isRefunded: false, totalRefundedValue: 0, refundedAt: '' };
    }

    const totalRefundedValue = confirmed.reduce(
      (acc, r) => acc + (typeof r.value === 'number' ? Math.round(r.value) : 0),
      0
    );

    const sortedTimes = confirmed
      .map((r) => r.time || '')
      .filter(Boolean)
      .sort();
    const refundedAt = sortedTimes[sortedTimes.length - 1] || '';

    return {
      isRefunded: true,
      totalRefundedValue,
      refundedAt,
    };
  } catch {
    return { isRefunded: false, totalRefundedValue: 0, refundedAt: '' };
  }
}
