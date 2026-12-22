'use client';

import React, { useState } from 'react';
import { X, Lock, Eye, EyeOff, Loader2, CheckCircle2, KeyRound } from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import type { UserRecord } from '@/lib/types';

interface ChangePasswordModalProps {
  open: boolean;
  currentUser: UserRecord;
  onClose: () => void;
}

export function ChangePasswordModal({ open, currentUser, onClose }: ChangePasswordModalProps) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  const passwordsMatch = newPassword.length > 0 && confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  function resetAndClose() {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowOld(false);
    setShowNew(false);
    setShowConfirm(false);
    setError(null);
    setSuccess(false);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!oldPassword) {
      setError('Informe sua senha atual.');
      return;
    }

    if (newPassword.length < 8) {
      setError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Os campos da nova senha não são idênticos.');
      return;
    }

    if (oldPassword === newPassword) {
      setError('A nova senha deve ser diferente da senha atual.');
      return;
    }

    setSubmitting(true);
    try {
      const pb = getPBClient();
      await pb.collection('users').update(currentUser.id, {
        oldPassword,
        password: newPassword,
        passwordConfirm: confirmPassword,
      });

      // Re-authenticate seamlessly since PocketBase rotates the auth token on password change
      await pb.collection('users').authWithPassword(currentUser.email, newPassword);

      setSuccess(true);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const data = (err as { response?: { data?: Record<string, { code?: string; message?: string }> } })
        ?.response?.data;

      if (data?.oldPassword) {
        setError('A senha atual informada está incorreta.');
      } else if (data?.passwordConfirm) {
        setError('Os campos da nova senha não são idênticos.');
      } else if (data?.password) {
        setError(data.password.message || 'A nova senha não atende aos requisitos mínimos (mínimo 8 caracteres).');
      } else {
        setError('Não foi possível alterar a senha. Verifique a senha atual e tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-ink/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-modal max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-brand-teal text-white rounded-t-2xl">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-white" />
            <h2 className="text-base font-bold">Alterar minha senha</h2>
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
          {success ? (
            <div className="py-4 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-brand-ink">Senha alterada com sucesso!</h3>
                <p className="text-sm text-brand-muted mt-1">
                  Sua nova senha já está ativa para os próximos logins em{' '}
                  <span className="font-semibold text-brand-ink">{currentUser.email}</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-3 px-5 rounded-xl bg-brand-teal hover:bg-brand-teal-dark text-white text-sm font-bold transition"
              >
                Concluir
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-brand-muted">
                Conta: <strong className="text-brand-ink">{currentUser.email}</strong>
              </p>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium"
                >
                  {error}
                </div>
              )}

              {/* Senha atual */}
              <div>
                <label
                  htmlFor="cp-old"
                  className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5"
                >
                  Senha atual *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-brand-teal absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="cp-old"
                    type={showOld ? 'text' : 'password'}
                    required
                    autoFocus
                    autoComplete="current-password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Digite sua senha atual"
                    className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-11 py-3 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOld((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-teal transition"
                    aria-label={showOld ? 'Ocultar senha atual' : 'Mostrar senha atual'}
                  >
                    {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="border-t border-brand-gray/70 pt-3 space-y-4">
                {/* Nova senha */}
                <div>
                  <label
                    htmlFor="cp-new"
                    className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5"
                  >
                    Nova senha *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-brand-teal absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="cp-new"
                      type={showNew ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo de 8 caracteres"
                      className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-11 py-3 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-teal transition"
                      aria-label={showNew ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                    >
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirmar nova senha */}
                <div>
                  <label
                    htmlFor="cp-confirm"
                    className="block text-xs font-bold uppercase tracking-wide text-brand-muted mb-1.5"
                  >
                    Confirmar nova senha *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-brand-teal absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="cp-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a nova senha"
                      className={`w-full rounded-xl border bg-[#FAFAFA] pl-10 pr-11 py-3 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition ${
                        passwordsMismatch
                          ? 'border-red-300 focus:border-red-400 focus:ring-red-200'
                          : passwordsMatch
                            ? 'border-emerald-300 focus:border-emerald-500 focus:ring-emerald-200'
                            : 'border-brand-gray focus:border-brand-teal focus:ring-brand-teal/20'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-teal transition"
                      aria-label={showConfirm ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {passwordsMismatch && (
                    <p className="text-[11px] font-semibold text-red-600 mt-1">
                      As senhas digitadas não conferem.
                    </p>
                  )}
                  {passwordsMatch && (
                    <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                      As senhas conferem.
                    </p>
                  )}
                </div>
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
                  disabled={submitting || passwordsMismatch}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-orange hover:bg-brand-orange-dark disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    'Salvar nova senha'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
