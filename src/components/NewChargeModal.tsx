'use client';

import React, { useState } from 'react';
import {
  X,
  Loader2,
  Copy,
  Check,
  ExternalLink,
  QrCode,
  Clock,
  Phone,
  MessageSquare,
  DollarSign,
} from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import {
  formatBRL,
  formatDateTimeBR,
  formatPhoneBR,
  parseBRLToCentavos,
  STATUS_META,
} from '@/lib/format';
import type { ChargeRecord } from '@/lib/types';

interface NewChargeModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (charge: ChargeRecord) => void;
}

const EXPIRATION_PRESETS = [
  { label: '15 min', seconds: 900 },
  { label: '30 min', seconds: 1800 },
  { label: '1 hora', seconds: 3600 },
  { label: '24 horas', seconds: 86400 },
];

function maskPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function maskPhoneIntl(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 15);
  if (!digits) return '';
  const groups: string[] = [];
  if (digits.length <= 3) {
    groups.push(digits);
  } else {
    groups.push(digits.slice(0, 3));
    let i = 3;
    while (i < digits.length) {
      groups.push(digits.slice(i, i + 3));
      i += 3;
    }
  }
  return `+${groups.join(' ')}`;
}

export function NewChargeModal({ open, onClose, onCreated }: NewChargeModalProps) {
  const [valorStr, setValorStr] = useState('');
  const [phone, setPhone] = useState('');
  const [isInternational, setIsInternational] = useState(false);
  const [comment, setComment] = useState('');
  const [expiresIn, setExpiresIn] = useState<number>(900);
  const [customMinutes, setCustomMinutes] = useState('');
  const [useCustomExpiry, setUseCustomExpiry] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCharge, setCreatedCharge] = useState<ChargeRecord | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  function resetAndClose() {
    setValorStr('');
    setPhone('');
    setIsInternational(false);
    setComment('');
    setExpiresIn(900);
    setCustomMinutes('');
    setUseCustomExpiry(false);
    setError(null);
    setCreatedCharge(null);
    setCopied(false);
    onClose();
  }

  function handleToggleInternational() {
    setIsInternational((prev) => {
      const next = !prev;
      setPhone((current) => (next ? maskPhoneIntl(current) : maskPhoneBR(current)));
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const centavos = parseBRLToCentavos(valorStr);
    if (centavos < 1) {
      setError('Informe um valor válido maior que R$ 0,00.');
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (isInternational) {
      if (phoneDigits.length < 8 || phoneDigits.length > 15) {
        setError('Informe um telefone internacional válido com código do país (8 a 15 dígitos).');
        return;
      }
    } else if (phoneDigits.length < 10) {
      setError('Informe um telefone brasileiro válido com DDD.');
      return;
    }
    const normalizedPhone = isInternational ? `+${phoneDigits}` : phoneDigits;

    const finalExpiresIn = useCustomExpiry
      ? Math.round(Number(customMinutes) * 60)
      : expiresIn;

    if (!Number.isFinite(finalExpiresIn) || finalExpiresIn < 60) {
      setError('O prazo de expiração deve ser de pelo menos 1 minuto.');
      return;
    }

    setSubmitting(true);
    try {
      const pb = getPBClient();
      const res = await fetch('/server/woovi/charges', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pb.authStore.token}`,
        },
        body: JSON.stringify({
          value: centavos,
          phone: normalizedPhone,
          comment: comment.trim(),
          expiresIn: finalExpiresIn,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { charge?: ChargeRecord; error?: string };
      if (!res.ok || !data.charge) {
        throw new Error(data.error || 'Não foi possível gerar a cobrança.');
      }

      setCreatedCharge(data.charge);
      onCreated(data.charge);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar cobrança.');
    } finally {
      setSubmitting(false);
    }
  }

  async function copyBrCode() {
    if (!createdCharge?.br_code) return;
    try {
      await navigator.clipboard.writeText(createdCharge.br_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-ink/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-modal max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-brand-teal text-white rounded-t-2xl">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-white" />
            <h2 className="text-base font-bold">
              {createdCharge ? 'Cobrança Pix gerada' : 'Nova Cobrança Pix'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {!createdCharge ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium"
                >
                  {error}
                </div>
              )}

              {/* Valor */}
              <div>
                <label htmlFor="charge-value" className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5">
                  Valor (R$) *
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-brand-teal absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="charge-value"
                    type="text"
                    inputMode="decimal"
                    required
                    autoFocus
                    value={valorStr}
                    onChange={(e) => setValorStr(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-4 py-3 text-lg font-bold tabular-nums text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                  />
                </div>
              </div>

              {/* Telefone */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="charge-phone" className="block text-xs font-bold uppercase tracking-wide text-brand-muted">
                    Telefone *
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isInternational}
                    onClick={handleToggleInternational}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-brand-muted hover:text-brand-ink transition select-none"
                  >
                    <span className={isInternational ? 'text-brand-teal-deep font-bold' : ''}>
                      Internacional
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        isInternational ? 'bg-brand-teal' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          isInternational ? 'translate-x-4' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                </div>
                <div className="relative">
                  <Phone className="w-4 h-4 text-brand-teal absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="charge-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) =>
                      setPhone(isInternational ? maskPhoneIntl(e.target.value) : maskPhoneBR(e.target.value))
                    }
                    placeholder={isInternational ? '+594 694 123 456' : '(96) 99167-1400'}
                    className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-4 py-3 text-sm font-medium tabular-nums text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                  />
                </div>
              </div>

              {/* Comentário */}
              <div>
                <label htmlFor="charge-comment" className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5">
                  Comentário
                </label>
                <div className="relative">
                  <MessageSquare className="w-4 h-4 text-brand-teal absolute left-3.5 top-3.5 pointer-events-none" />
                  <textarea
                    id="charge-comment"
                    rows={2}
                    maxLength={140}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Ex.: Passagem Macapá x Santana, encomenda..."
                    className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-4 py-2.5 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition resize-none"
                  />
                </div>
                <p className="text-[11px] text-brand-muted mt-1 text-right tabular-nums">
                  {comment.length}/140
                </p>
              </div>

              {/* Prazo de expiração */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-brand-teal" />
                    Prazo de expiração *
                  </span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EXPIRATION_PRESETS.map((preset) => {
                    const active = !useCustomExpiry && expiresIn === preset.seconds;
                    return (
                      <button
                        key={preset.seconds}
                        type="button"
                        onClick={() => {
                          setUseCustomExpiry(false);
                          setExpiresIn(preset.seconds);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                          active
                            ? 'bg-brand-teal text-white border-brand-teal shadow-sm'
                            : 'bg-white text-brand-ink border-brand-gray hover:border-brand-teal/50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUseCustomExpiry((v) => !v)}
                    className={`text-xs font-semibold underline underline-offset-2 ${
                      useCustomExpiry ? 'text-brand-orange' : 'text-brand-teal'
                    }`}
                  >
                    {useCustomExpiry ? 'Usar prazo rápido' : 'Definir em minutos personalizados'}
                  </button>
                </div>

                {useCustomExpiry && (
                  <div className="mt-2">
                    <input
                      type="number"
                      min={1}
                      max={43200}
                      required={useCustomExpiry}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(e.target.value)}
                      placeholder="Ex.: 45 (minutos)"
                      className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-4 py-2.5 text-sm tabular-nums text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl border border-brand-gray text-sm font-semibold text-brand-muted hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-orange hover:bg-brand-orange-dark disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Gerando Pix...
                    </>
                  ) : (
                    'Gerar Cobrança Pix'
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between bg-brand-teal-soft rounded-xl p-4">
                <div>
                  <p className="text-xs font-semibold text-brand-teal-deep uppercase">Valor da cobrança</p>
                  <p className="text-2xl font-extrabold tabular-nums text-brand-ink mt-0.5">
                    {formatBRL(createdCharge.value)}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${
                    STATUS_META[createdCharge.status].badgeClass
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${STATUS_META[createdCharge.status].dotClass}`} />
                  {STATUS_META[createdCharge.status].shortLabel}
                </span>
              </div>

              {createdCharge.qr_code_image && (
                <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl border border-brand-gray">
                  <img
                    src={createdCharge.qr_code_image}
                    alt="QR Code Pix"
                    className="w-52 h-52 object-contain"
                  />
                  <p className="text-xs text-brand-muted mt-2">
                    Telefone: <span className="font-semibold text-brand-ink tabular-nums">{formatPhoneBR(createdCharge.phone)}</span>
                    {' · '}Expira em <span className="font-semibold text-brand-ink tabular-nums">{formatDateTimeBR(createdCharge.expires_at)}</span>
                  </p>
                </div>
              )}

              {createdCharge.br_code && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5">
                    Pix Copia e Cola
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdCharge.br_code}
                      className="flex-1 rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2.5 text-xs font-mono text-brand-ink truncate"
                    />
                    <button
                      type="button"
                      onClick={copyBrCode}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-orange hover:bg-brand-orange-dark text-white text-xs font-bold transition shrink-0"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copiar Pix
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                {createdCharge.payment_link_url && (
                  <a
                    href={createdCharge.payment_link_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-brand-teal text-brand-teal hover:bg-brand-teal-soft text-sm font-bold transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir link de pagamento
                  </a>
                )}
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-brand-teal hover:bg-brand-teal-dark text-white text-sm font-bold transition"
                >
                  Concluir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
