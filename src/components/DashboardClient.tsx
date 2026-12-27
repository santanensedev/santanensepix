'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  LogOut,
  Copy,
  Check,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Wallet,
  Download,
  SlidersHorizontal,
  ChevronRight,
  KeyRound,
} from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import {
  formatBRL,
  formatDateShortBR,
  formatDateTimeBR,
  formatPhoneBR,
  formatTaxIdBR,
  formatTimeBR,
  STATUS_META,
} from '@/lib/format';
import type { ChargeRecord, ChargeStatus, UserRecord } from '@/lib/types';
import { BrandLogo } from './BrandLogo';
import { NewChargeModal } from './NewChargeModal';
import { ChargeDetailModal } from './ChargeDetailModal';
import { ChangePasswordModal } from './ChangePasswordModal';

interface DashboardClientProps {
  currentUser: UserRecord;
  onLogout: () => void;
}

export function DashboardClient({ currentUser, onLogout }: DashboardClientProps) {
  const isAdmin = currentUser.role === 'admin';
  const [charges, setCharges] = useState<ChargeRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [realtimeLive, setRealtimeLive] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | ChargeStatus>('ALL');
  const [agenciaFilter, setAgenciaFilter] = useState<string>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Modals & UI feedback
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [selectedCharge, setSelectedCharge] = useState<ChargeRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const pb = getPBClient();
      const chargesPromise = pb.collection('charges').getList<ChargeRecord>(1, 200, {
        sort: '-woovi_created_at,-created',
        expand: 'created_by',
        ...(isAdmin ? {} : { filter: pb.filter('created_by = {:uid}', { uid: currentUser.id }) }),
      });

      if (isAdmin) {
        const [chargesRes, usersRes] = await Promise.all([
          chargesPromise,
          pb.collection('users').getFullList<UserRecord>({ sort: 'name,email' }),
        ]);
        setCharges(chargesRes.items);
        setUsers(usersRes);
      } else {
        const chargesRes = await chargesPromise;
        setCharges(chargesRes.items);
        setUsers([currentUser]);
      }
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time PocketBase SSE subscription for instant webhook status updates
  useEffect(() => {
    const pb = getPBClient();
    let active = true;

    pb.collection('charges')
      .subscribe<ChargeRecord>(
        '*',
        (e) => {
          if (!active) return;
          if (!isAdmin && e.record.created_by !== currentUser.id) return;
          if (e.action === 'create') {
            setCharges((prev) => {
              if (prev.some((c) => c.id === e.record.id)) return prev;
              return [e.record, ...prev];
            });
          } else if (e.action === 'update') {
            setCharges((prev) =>
              prev.map((c) => (c.id === e.record.id ? { ...c, ...e.record } : c))
            );
            setSelectedCharge((prev) =>
              prev && prev.id === e.record.id ? { ...prev, ...e.record } : prev
            );
          } else if (e.action === 'delete') {
            setCharges((prev) => prev.filter((c) => c.id !== e.record.id));
          }
        },
        { expand: 'created_by' }
      )
      .then(() => {
        if (active) setRealtimeLive(true);
      })
      .catch(() => {
        if (active) setRealtimeLive(false);
      });

    return () => {
      active = false;
      pb.collection('charges').unsubscribe('*').catch(() => {});
    };
  }, [currentUser.id, isAdmin]);

  // Unique agencies for admin filter
  const agencies = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.agencia?.trim()) set.add(u.agencia.trim());
    }
    for (const c of charges) {
      const ag = (c.agencia || c.expand?.created_by?.agencia || '').trim();
      if (ag) set.add(ag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [users, charges]);

  // Filtered charges
  const filteredCharges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    return charges.filter((c) => {
      if (!isAdmin && c.created_by !== currentUser.id) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (isAdmin && agenciaFilter !== 'ALL') {
        const chargeAgencia = (c.agencia || c.expand?.created_by?.agencia || '').trim();
        if (chargeAgencia !== agenciaFilter) return false;
      }
      if (isAdmin && userFilter !== 'ALL' && c.created_by !== userFilter) return false;

      const createdTimestamp = c.woovi_created_at || c.created;
      if (dateFrom) {
        const start = new Date(`${dateFrom}T00:00:00-03:00`);
        if (new Date(createdTimestamp) < start) return false;
      }
      if (dateTo) {
        const end = new Date(`${dateTo}T23:59:59.999-03:00`);
        if (new Date(createdTimestamp) > end) return false;
      }

      if (q) {
        const haystacks = [
          c.comment || '',
          c.payer_name || '',
          c.created_by_name || '',
          c.agencia || c.expand?.created_by?.agencia || '',
          c.correlation_id || '',
          c.phone || '',
          c.payer_tax_id || '',
        ]
          .join(' ')
          .toLowerCase();

        const matchesText = haystacks.includes(q);
        const matchesDigits =
          qDigits.length >= 3 &&
          ((c.phone || '').replace(/\D/g, '').includes(qDigits) ||
            (c.payer_tax_id || '').replace(/\D/g, '').includes(qDigits));

        if (!matchesText && !matchesDigits) return false;
      }

      return true;
    });
  }, [charges, currentUser.id, isAdmin, statusFilter, agenciaFilter, userFilter, dateFrom, dateTo, searchQuery]);

  // KPI metrics computed over filtered list
  const kpis = useMemo(() => {
    let paidCount = 0;
    let paidSum = 0;
    let activeCount = 0;
    let activeSum = 0;
    let expiredCount = 0;

    for (const c of filteredCharges) {
      if (c.status === 'COMPLETED') {
        paidCount++;
        paidSum += c.value;
      } else if (c.status === 'ACTIVE') {
        activeCount++;
        activeSum += c.value;
      } else if (c.status === 'EXPIRED') {
        expiredCount++;
      }
    }

    return { paidCount, paidSum, activeCount, activeSum, expiredCount };
  }, [filteredCharges]);

  const activeFiltersCount = [
    statusFilter !== 'ALL',
    isAdmin && agenciaFilter !== 'ALL',
    isAdmin && userFilter !== 'ALL',
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(searchQuery.trim()),
  ].filter(Boolean).length;

  function clearFilters() {
    setStatusFilter('ALL');
    setAgenciaFilter('ALL');
    setUserFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  }

  async function quickCopyPix(e: React.MouseEvent, charge: ChargeRecord) {
    e.stopPropagation();
    if (!charge.br_code) return;
    try {
      await navigator.clipboard.writeText(charge.br_code);
      setCopiedId(charge.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  }

  function exportCSV() {
    const header = [
      'Data/Hora',
      'Status',
      'Valor (R$)',
      'Telefone',
      'Comentario',
      'Criado por',
      'Agencia',
      'Pagador Nome',
      'Pagador CPF/CNPJ',
      'Pago em',
      'CorrelationID',
    ];
    const rows = filteredCharges.map((c) => [
      formatDateTimeBR(c.woovi_created_at || c.created),
      STATUS_META[c.status]?.label || c.status,
      (c.value / 100).toFixed(2).replace('.', ','),
      formatPhoneBR(c.phone),
      (c.comment || '').replace(/"/g, '""'),
      (c.expand?.created_by?.name || c.created_by_name || '').replace(/"/g, '""'),
      (c.agencia || c.expand?.created_by?.agencia || '').replace(/"/g, '""'),
      (c.payer_name || '').replace(/"/g, '""'),
      formatTaxIdBR(c.payer_tax_id),
      formatDateTimeBR(c.paid_at),
      c.correlation_id,
    ]);
    const csv =
      '\uFEFF' +
      [header, ...rows].map((r) => r.map((v) => `"${v}"`).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `santanense-pix-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7F8]">
      {/* Sticky Brand Header */}
      <header className="sticky top-0 z-30 bg-brand-teal text-white shadow-sm">
        <div className="h-1 bg-brand-orange" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="light" size="sm" />
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold bg-white/15 px-2.5 py-1 rounded-full"
              title={realtimeLive ? 'Atualizações em tempo real ativas' : 'Conectando tempo real'}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  realtimeLive ? 'bg-emerald-300 animate-pulse' : 'bg-amber-300'
                }`}
              />
              {realtimeLive ? 'Tempo real' : 'Sincronizando'}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-orange hover:bg-brand-orange-dark text-white text-sm font-bold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              Nova Cobrança
            </button>

            <div className="hidden md:flex flex-col text-right leading-tight">
              <span className="text-xs font-bold truncate max-w-[160px]">
                {currentUser.name || currentUser.email}
              </span>
              <span className="text-[11px] text-white/75 truncate max-w-[160px]">
                {currentUser.email}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
              title="Alterar minha senha"
              aria-label="Alterar minha senha"
            >
              <KeyRound className="w-4 h-4" />
              <span className="hidden lg:inline">Senha</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              title="Sair"
              aria-label="Sair da conta"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5 pb-24 sm:pb-10">
        {/* Mobile primary CTA */}
        <div className="sm:hidden">
          <button
            type="button"
            onClick={() => setNewModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-brand-orange hover:bg-brand-orange-dark active:scale-[0.99] text-white text-sm font-bold shadow-card transition"
          >
            <Plus className="w-5 h-5" />
            Nova Cobrança Pix
          </button>
        </div>

        {/* KPI Grid */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl p-4 shadow-card border border-brand-gray/70">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-brand-muted">
                Total Recebido
              </span>
              <Wallet className="w-4 h-4 text-brand-teal" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-brand-teal-deep mt-2">
              {formatBRL(kpis.paidSum)}
            </p>
            <p className="text-[11px] text-brand-muted mt-1 tabular-nums">
              {kpis.paidCount} {kpis.paidCount === 1 ? 'cobrança paga' : 'cobranças pagas'}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-card border border-brand-gray/70">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-brand-muted">
                Aguardando
              </span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-brand-ink mt-2">
              {kpis.activeCount}
            </p>
            <p className="text-[11px] text-brand-muted mt-1 tabular-nums">
              {formatBRL(kpis.activeSum)} em aberto
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-card border border-brand-gray/70">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-brand-muted">
                Pagas
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-700 mt-2">
              {kpis.paidCount}
            </p>
            <p className="text-[11px] text-brand-muted mt-1">
              Confirmadas via Pix
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-card border border-brand-gray/70">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-brand-muted">
                Expiradas
              </span>
              <XCircle className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-slate-600 mt-2">
              {kpis.expiredCount}
            </p>
            <p className="text-[11px] text-brand-muted mt-1">
              Sem pagamento no prazo
            </p>
          </div>
        </section>

        {/* Filters Card */}
        <section className="bg-white rounded-2xl p-4 shadow-card border border-brand-gray/70 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar telefone, pagador, CPF, comentário..."
                className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] pl-10 pr-4 py-2.5 text-sm text-brand-ink placeholder:text-slate-400 focus:bg-white focus:border-brand-teal focus:outline-none focus:ring-2 focus:ring-brand-teal/20 transition"
              />
            </div>

            {/* Mobile toggle filters */}
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-brand-gray text-xs font-bold text-brand-ink hover:bg-slate-50"
            >
              <SlidersHorizontal className="w-4 h-4 text-brand-teal" />
              Filtros
              {activeFiltersCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-brand-orange text-white text-[10px]">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {/* Refresh & Export */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                className="p-2.5 rounded-xl border border-brand-gray text-brand-muted hover:text-brand-teal hover:border-brand-teal/40 transition"
                title="Recarregar lista"
                aria-label="Recarregar lista"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-brand-teal' : ''}`} />
              </button>
              <button
                type="button"
                onClick={exportCSV}
                disabled={filteredCharges.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-brand-gray text-xs font-bold text-brand-ink hover:border-brand-teal/40 hover:text-brand-teal disabled:opacity-40 transition"
                title="Exportar cobranças filtradas em CSV"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">CSV</span>
              </button>
            </div>
          </div>

          {/* Filter controls */}
          <div
            className={`${
              showMobileFilters ? 'grid' : 'hidden md:grid'
            } grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-6' : 'lg:grid-cols-4'} gap-2.5 pt-2 border-t border-brand-gray/60`}
          >
            {/* Status */}
            <div>
              <label htmlFor="filter-status" className="block text-[10px] font-bold uppercase tracking-wide text-brand-muted mb-1">
                Status
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ChargeStatus)}
                className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none"
              >
                <option value="ALL">Todos os status</option>
                <option value="ACTIVE">Aguardando pagamento</option>
                <option value="COMPLETED">Pago</option>
                <option value="EXPIRED">Expirado</option>
                <option value="REFUNDED">Estornado</option>
              </select>
            </div>

            {/* Agency (admin only) */}
            {isAdmin && (
              <div>
                <label htmlFor="filter-agencia" className="block text-[10px] font-bold uppercase tracking-wide text-brand-muted mb-1">
                  Agência
                </label>
                <select
                  id="filter-agencia"
                  value={agenciaFilter}
                  onChange={(e) => setAgenciaFilter(e.target.value)}
                  className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none"
                >
                  <option value="ALL">Todas as agências</option>
                  {agencies.map((ag) => (
                    <option key={ag} value={ag}>
                      {ag}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Creator user (admin only) */}
            {isAdmin && (
              <div>
                <label htmlFor="filter-user" className="block text-[10px] font-bold uppercase tracking-wide text-brand-muted mb-1">
                  Usuário criador
                </label>
                <select
                  id="filter-user"
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none"
                >
                  <option value="ALL">Todos os usuários</option>
                  {users
                    .filter((u) => agenciaFilter === 'ALL' || (u.agencia?.trim() || '') === agenciaFilter)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name || u.email}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Date From */}
            <div>
              <label htmlFor="filter-from" className="block text-[10px] font-bold uppercase tracking-wide text-brand-muted mb-1">
                Data inicial
              </label>
              <input
                id="filter-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2 text-xs font-semibold tabular-nums text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none"
              />
            </div>

            {/* Date To */}
            <div>
              <label htmlFor="filter-to" className="block text-[10px] font-bold uppercase tracking-wide text-brand-muted mb-1">
                Data final
              </label>
              <input
                id="filter-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl border border-brand-gray bg-[#FAFAFA] px-3 py-2 text-xs font-semibold tabular-nums text-brand-ink focus:bg-white focus:border-brand-teal focus:outline-none"
              />
            </div>

            {/* Clear filters */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={clearFilters}
                disabled={activeFiltersCount === 0}
                className="w-full py-2 px-3 rounded-xl border border-brand-gray text-xs font-bold text-brand-muted hover:text-brand-orange hover:border-brand-orange/40 disabled:opacity-40 transition"
              >
                Limpar filtros {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}
              </button>
            </div>
          </div>
        </section>

        {/* Charges List / Table */}
        <section className="bg-white rounded-2xl shadow-card border border-brand-gray/70 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-brand-gray flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-brand-teal" />
              <h2 className="text-sm font-bold text-brand-ink">Cobranças</h2>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-teal-soft text-brand-teal-deep tabular-nums">
                {filteredCharges.length}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-brand-muted gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-brand-teal" />
              <span className="text-sm font-medium">Carregando cobranças...</span>
            </div>
          ) : filteredCharges.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <p className="text-sm font-bold text-brand-ink">Nenhuma cobrança encontrada</p>
              <p className="text-xs text-brand-muted mt-1">
                {activeFiltersCount > 0
                  ? 'Tente ajustar ou limpar os filtros aplicados.'
                  : 'Clique em "Nova Cobrança" para gerar o primeiro Pix.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="md:hidden divide-y divide-brand-gray">
                {filteredCharges.map((charge) => {
                  const meta = STATUS_META[charge.status] || STATUS_META.ACTIVE;
                  return (
                    <div
                      key={charge.id}
                      onClick={() => setSelectedCharge(charge)}
                      className="p-4 hover:bg-[#FAFAFA] active:bg-brand-teal-soft/30 transition cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-lg font-extrabold tabular-nums text-brand-ink">
                            {formatBRL(charge.value)}
                          </p>
                          <p className="text-xs text-brand-muted tabular-nums">
                            {formatDateShortBR(charge.woovi_created_at || charge.created)} às{' '}
                            {formatTimeBR(charge.woovi_created_at || charge.created)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${meta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.shortLabel}
                        </span>
                      </div>

                      <div className="text-xs text-brand-ink space-y-0.5">
                        <p className="font-semibold tabular-nums">{formatPhoneBR(charge.phone)}</p>
                        {charge.comment && (
                          <p className="text-brand-muted line-clamp-1">{charge.comment}</p>
                        )}
                        {charge.payer_name && (
                          <p className="text-emerald-700 font-semibold">
                            Pagador: {charge.payer_name}
                            {charge.payer_tax_id ? ` · ${formatTaxIdBR(charge.payer_tax_id)}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-brand-muted truncate max-w-[60%]">
                          Por: <strong className="text-brand-ink">{charge.expand?.created_by?.name || charge.created_by_name || '—'}</strong>
                        </span>

                        <div className="flex items-center gap-2">
                          {charge.status === 'ACTIVE' && charge.br_code && (
                            <button
                              type="button"
                              onClick={(e) => quickCopyPix(e, charge)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-orange/10 text-brand-orange text-[11px] font-bold"
                            >
                              {copiedId === charge.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedId === charge.id ? 'Copiado' : 'Pix'}
                            </button>
                          )}
                          <ChevronRight className="w-4 h-4 text-brand-muted" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9FBFC] border-b border-brand-gray text-[11px] font-bold uppercase tracking-wide text-brand-muted">
                      <th className="py-3 px-4">Data / Hora</th>
                      <th className="py-3 px-4">Valor</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Telefone / Comentário</th>
                      <th className="py-3 px-4">Pagador (Woovi)</th>
                      <th className="py-3 px-4">Criado por</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-gray/70 text-sm">
                    {filteredCharges.map((charge) => {
                      const meta = STATUS_META[charge.status] || STATUS_META.ACTIVE;
                      return (
                        <tr
                          key={charge.id}
                          onClick={() => setSelectedCharge(charge)}
                          className="hover:bg-brand-teal-soft/30 transition cursor-pointer"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                            <div className="font-semibold text-brand-ink">
                              {formatDateShortBR(charge.woovi_created_at || charge.created)}
                            </div>
                            <div className="text-xs text-brand-muted">
                              {formatTimeBR(charge.woovi_created_at || charge.created)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap font-extrabold tabular-nums text-brand-ink">
                            {formatBRL(charge.value)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${meta.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                              {meta.shortLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 max-w-[240px]">
                            <div className="font-semibold tabular-nums text-brand-ink">
                              {formatPhoneBR(charge.phone)}
                            </div>
                            {charge.comment && (
                              <div className="text-xs text-brand-muted truncate" title={charge.comment}>
                                {charge.comment}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 max-w-[220px]">
                            {charge.payer_name || charge.payer_tax_id ? (
                              <>
                                <div className="font-semibold text-brand-ink truncate">
                                  {charge.payer_name || '—'}
                                </div>
                                <div className="text-xs text-brand-muted tabular-nums">
                                  {formatTaxIdBR(charge.payer_tax_id)}
                                </div>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                            <div className="font-semibold text-brand-ink">
                              {charge.expand?.created_by?.name || charge.created_by_name || '—'}
                            </div>
                            {(charge.agencia || charge.expand?.created_by?.agencia) && (
                              <div className="text-[11px] text-brand-muted">
                                {charge.agencia || charge.expand?.created_by?.agencia}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {charge.status === 'ACTIVE' && charge.br_code && (
                                <button
                                  type="button"
                                  onClick={(e) => quickCopyPix(e, charge)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-orange/10 hover:bg-brand-orange hover:text-white text-brand-orange text-xs font-bold transition"
                                >
                                  {copiedId === charge.id ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  {copiedId === charge.id ? 'Copiado' : 'Pix'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCharge(charge);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-brand-gray hover:border-brand-teal text-xs font-bold text-brand-teal transition"
                              >
                                Detalhes
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Modals */}
      <NewChargeModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreated={(charge) => {
          setCharges((prev) => {
            if (prev.some((c) => c.id === charge.id)) return prev;
            return [charge, ...prev];
          });
        }}
      />

      <ChargeDetailModal
        charge={selectedCharge}
        onClose={() => setSelectedCharge(null)}
        onUpdated={(updated) => {
          setCharges((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
          setSelectedCharge((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
        }}
      />
      <ChangePasswordModal
        open={passwordModalOpen}
        currentUser={currentUser}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
}
