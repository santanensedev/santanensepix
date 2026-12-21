'use client';

import React, { useState } from 'react';
import { Lock, Mail, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import type { UserRecord } from '@/lib/types';
import { BrandLogo, BrandWatermark } from './BrandLogo';

interface LoginViewProps {
  onSuccess: (user: UserRecord) => void;
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const pb = getPBClient();
      const authData = await pb
        .collection('users')
        .authWithPassword<UserRecord>(email.trim(), password);
      onSuccess(authData.record);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 400) {
        setError('E-mail ou senha inválidos. Verifique suas credenciais.');
      } else {
        setError('Não foi possível conectar ao servidor. Tente novamente em instantes.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center bg-brand-teal px-4 py-10 overflow-hidden">
      {/* Subtle institutional watermark inspired by Santanense stationery */}
      <BrandWatermark className="pointer-events-none absolute -right-24 -bottom-24 w-[460px] h-[460px] text-white/10" />
      <BrandWatermark className="pointer-events-none absolute -left-32 -top-32 w-[360px] h-[360px] text-white/[0.07]" />

      {/* Top accent bar in Santanense Orange */}
      <div className="fixed top-0 inset-x-0 h-1.5 bg-brand-orange z-10" />

      <div className="relative z-10 w-full max-w-md">
        <div className="flex justify-center mb-6">
          <BrandLogo variant="light" size="lg" />
        </div>

        <div className="bg-white rounded-2xl shadow-modal p-6 sm:p-8 border border-white/20">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-brand-ink">Acesso restrito</h1>
            <p className="text-sm text-brand-muted mt-1">
              Entre com sua conta interna da Santanense para gerar e acompanhar cobranças Pix.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wide text-brand-muted mb-1.5">
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@santanense.net"
                  className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-4 py-3 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wide text-brand-muted mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-11 py-3 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-teal transition"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange hover:bg-brand-orange-dark active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm py-3.5 px-5 shadow-sm transition"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Entrando...
                </>
              ) : (
                'Entrar no Santanense Pix'
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-brand-gray flex items-center gap-2 text-xs text-brand-muted">
            <ShieldCheck className="w-4 h-4 text-brand-teal shrink-0" />
            <span>Uso exclusivo de colaboradores autorizados.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
