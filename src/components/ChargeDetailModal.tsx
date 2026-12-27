'use client';

import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  UserCheck,
  Clock,
  Phone,
  MessageSquare,
  User,
  Hash,
} from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import {
  formatBRL,
  formatDateTimeBR,
  formatDuration,
  formatPhoneBR,
  formatTaxIdBR,
  STATUS_META,
} from '@/lib/format';
import type { ChargeRecord } from '@/lib/types';

interface ChargeDetailModalProps {
  charge: ChargeRecord | null;
  onClose: () => void;
  onUpdated: (charge: ChargeRecord) => void;
}

export function ChargeDetailModal({ charge, onClose, onUpdated }: ChargeDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  if (!charge) return null;

  const meta = STATUS_META[charge.status] || STATUS_META.ACTIVE;

  async function handleCopy() {
    if (!charge?.br_code) return;
    try {
      await navigator.clipboard.writeText(charge.br_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  }

  async function handleSync() {
    if (!charge) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const pb = getPBClient();
      const res = await fetch(`/server/woovi/charges/${encodeURIComponent(charge.id)}/sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pb.authStore.token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        charge?: ChargeRecord;
        changed?: boolean;
        error?: string;
      };
      if (!res.ok || !data.charge) {
        throw new Error(data.error || 'Erro ao consultar na Woovi.');
      }
      onUpdated(data.charge);
      setSyncMessage(data.changed ? 'Dados atualizados com sucesso pela Woovi.' : 'Cobrança já está atualizada.');
    } catch (err: unknown) {
      setSyncMessage(err instanceof Error ? err.message : 'Falha ao sincronizar.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-ink/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl shadow-modal max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-brand-teal text-white rounded-t-2xl">
          <div>
            <h2 className="text-base font-bold">Detalhes da Cobrança</h2>
            <p className="text-[11px] text-white/80 font-mono truncate max-w-[260px]">
              {charge.correlation_id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Amount & Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F7F8] rounded-xl p-4 border border-brand-gray">
            <div>
              <p className="text-xs font-semibold text-brand-muted uppercase">Valor</p>
              <p className="text-2xl font-extrabold tabular-nums text-brand-ink">
                {formatBRL(charge.value)}
              </p>
            </div>
            <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border ${meta.badgeClass}`}>
              <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </span>
          </div>

          {/* Payer info (enriched via webhook or API sync) */}
          <div className="rounded-xl border border-brand-teal/25 bg-brand-teal-soft/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-brand-teal-deep inline-flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-brand-teal" />
                Dados do Pagador (Woovi)
              </h3>
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-teal hover:text-brand-teal-deep disabled:opacity-50 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Consultando...' : 'Atualizar na Woovi'}
              </button>
            </div>

            {charge.payer_name || charge.payer_tax_id ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="block text-[11px] font-semibold text-brand-muted uppercase">Nome</span>
                  <span className="font-bold text-brand-ink">{charge.payer_name || '—'}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-brand-muted uppercase">CPF / CNPJ</span>
                  <span className="font-bold tabular-nums text-brand-ink">{formatTaxIdBR(charge.payer_tax_id)}</span>
                </div>
                {charge.paid_at && (
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] font-semibold text-brand-muted uppercase">Pago em</span>
                    <span className="font-semibold tabular-nums text-emerald-700">{formatDateTimeBR(charge.paid_at)}</span>
                  </div>
                )}
                {charge.status === 'REFUNDED' && (
                  <div className="sm:col-span-2 pt-2 border-t border-brand-teal/20">
                    <span className="block text-[11px] font-semibold text-rose-700 uppercase">Estorno confirmado</span>
                    <span className="font-bold tabular-nums text-rose-800">
                      {charge.refunded_value ? formatBRL(charge.refunded_value) : formatBRL(charge.value)}
                      {charge.refunded_at ? ` · ${formatDateTimeBR(charge.refunded_at)}` : ''}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-brand-muted">
                {charge.status === 'COMPLETED'
                  ? 'Pagamento confirmado. Clique em "Atualizar na Woovi" para tentar recuperar Nome e CPF do pagador.'
                  : 'Nome e CPF do pagador serão registrados automaticamente assim que o Pix for pago.'}
              </p>
            )}

            {syncMessage && (
              <p className="mt-2.5 text-xs font-semibold text-brand-teal-deep">{syncMessage}</p>
            )}
          </div>

          {/* Metadata grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-xl border border-brand-gray">
              <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-brand-teal" /> Telefone
              </span>
              <p className="font-semibold tabular-nums text-brand-ink mt-0.5">{formatPhoneBR(charge.phone)}</p>
            </div>

            <div className="p-3 rounded-xl border border-brand-gray">
              <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-brand-teal" /> Criado por
              </span>
              <p className="font-semibold text-brand-ink mt-0.5 truncate">
                {charge.expand?.created_by?.name || charge.created_by_name || '—'}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-brand-gray">
              <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-brand-teal" /> Criada em
              </span>
              <p className="font-semibold tabular-nums text-brand-ink mt-0.5">
                {formatDateTimeBR(charge.woovi_created_at || charge.created)}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-brand-gray">
              <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-brand-orange" /> Expiração ({formatDuration(charge.expires_in)})
              </span>
              <p className="font-semibold tabular-nums text-brand-ink mt-0.5">{formatDateTimeBR(charge.expires_at)}</p>
            </div>

            {charge.comment && (
              <div className="sm:col-span-2 p-3 rounded-xl border border-brand-gray">
                <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5 text-brand-teal" /> Comentário
                </span>
                <p className="text-brand-ink mt-0.5">{charge.comment}</p>
              </div>
            )}

            {charge.transaction_id && (
              <div className="sm:col-span-2 p-3 rounded-xl border border-brand-gray">
                <span className="text-[11px] font-semibold text-brand-muted uppercase inline-flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-brand-teal" /> ID da Transação Pix
                </span>
                <p className="text-xs font-mono text-brand-ink mt-0.5 break-all">{charge.transaction_id}</p>
              </div>
            )}
          </div>

          {/* QR Code & Pix Copia e Cola */}
          {charge.status === 'ACTIVE' && (charge.qr_code_image || charge.br_code) && (
            <div className="space-y-3 pt-2 border-t border-brand-gray">
              {charge.qr_code_image && (
                <div className="flex justify-center p-3 bg-white rounded-xl border border-brand-gray">
                  <img src={charge.qr_code_image} alt="QR Code Pix" className="w-44 h-44 object-contain" />
                </div>
              )}

              {charge.br_code && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={charge.br_code}
                    className="flex-1 rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2.5 text-xs font-mono text-brand-ink truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-dark text-white text-xs font-bold transition shrink-0"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copiado!' : 'Copiar Pix'}
                  </button>
                </div>
              )}

              {charge.payment_link_url && (
                <a
                  href={charge.payment_link_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-brand-teal text-brand-teal hover:bg-brand-teal-soft text-xs font-bold transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Abrir link de pagamento Woovi
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
