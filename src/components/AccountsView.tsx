'use client';

import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Building2,
  Edit3,
  Filter,
  LayoutGrid,
  List,
  PiggyBank,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useTheme } from '@/context/ThemeContext';
import { Account, AccountType, Reserve, ReserveType } from '@/types/finance';
import { ACCOUNT_COLOR_OPTIONS } from '@/lib/constants';
import {
  formatYearMonthLabel,
  getTodayISO,
  parseCurrencyInput,
} from '@/lib/format';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLASS, cn, INPUT_CLASS, SELECT_CLASS } from './ui';

export function AccountsView() {
  const { formatMoney: formatCurrency } = useTheme();
  const {
    accounts,
    selectedYearMonth,
    accountSummaries,
    reserveSummaries,
    kpis,
    saveAccount,
    deleteAccount,
    saveReserve,
    deleteReserve,
    saveTransaction,
  } = useFinance();

  // Estado Modal Conta
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accColor, setAccColor] = useState('#064E3B');
  const [accInitialBalance, setAccInitialBalance] = useState('0,00');
  const [accInitialDate, setAccInitialDate] = useState(`${selectedYearMonth}-01`);

  // Estado Modal Reserva
  const [reserveModalOpen, setReserveModalOpen] = useState(false);
  const [editingReserve, setEditingReserve] = useState<Reserve | null>(null);
  const [resName, setResName] = useState('');
  const [resInstitution, setResInstitution] = useState('');
  const [resType, setResType] = useState<ReserveType>('emergency');
  const [resInitialBalance, setResInitialBalance] = useState('0,00');
  const [resGoal, setResGoal] = useState('');
  const [resColor, setResColor] = useState('#064E3B');

  // Estado Modal Movimentação de Reserva (Aporte / Resgate / Rendimento)
  const [moveModal, setMoveModal] = useState<{
    reserve: Reserve;
    action: 'reserve_deposit' | 'reserve_withdraw' | 'reserve_yield';
  } | null>(null);
  const [moveAmount, setMoveAmount] = useState('');
  const [moveDate, setMoveDate] = useState('');
  const [moveAccountId, setMoveAccountId] = useState('');
  const [moveDescription, setMoveDescription] = useState('');
  const [hideZeroAccounts, setHideZeroAccounts] = useState(false);
  const [accountLayout, setAccountLayout] = useState<'cards' | 'list'>('cards');

  const activeAccounts = accounts.filter((a) => a.active);

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccName('');
    setAccType('bank');
    setAccColor('#064E3B');
    setAccInitialBalance('0,00');
    setAccInitialDate(`${selectedYearMonth}-01`);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccColor(acc.color);
    setAccInitialBalance(acc.initialBalance.toFixed(2).replace('.', ','));
    setAccInitialDate(acc.initialDate);
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    await saveAccount({
      id: editingAccount?.id,
      name: accName.trim(),
      type: accType,
      color: accColor,
      initialBalance: parseCurrencyInput(accInitialBalance),
      initialDate: accInitialDate,
      active: editingAccount?.active ?? true,
      order: editingAccount?.order,
    });
    setAccountModalOpen(false);
  };

  const openNewReserve = () => {
    setEditingReserve(null);
    setResName('');
    setResInstitution('');
    setResType('emergency');
    setResInitialBalance('0,00');
    setResGoal('');
    setResColor('#064E3B');
    setReserveModalOpen(true);
  };

  const openEditReserve = (res: Reserve) => {
    setEditingReserve(res);
    setResName(res.name);
    setResInstitution(res.institution);
    setResType(res.type);
    setResInitialBalance(res.initialBalance.toFixed(2).replace('.', ','));
    setResGoal(res.goalAmount ? res.goalAmount.toFixed(2).replace('.', ',') : '');
    setResColor(res.color);
    setReserveModalOpen(true);
  };

  const handleSaveReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    const parsedGoal = parseCurrencyInput(resGoal);
    await saveReserve({
      id: editingReserve?.id,
      name: resName.trim(),
      institution: resInstitution.trim(),
      type: resType,
      initialBalance: Math.max(0, parseCurrencyInput(resInitialBalance)),
      goalAmount: parsedGoal > 0 ? parsedGoal : null,
      color: resColor,
      active: true,
    });
    setReserveModalOpen(false);
  };

  const openReserveAction = (
    reserve: Reserve,
    action: 'reserve_deposit' | 'reserve_withdraw' | 'reserve_yield'
  ) => {
    const today = getTodayISO();
    setMoveModal({ reserve, action });
    setMoveAmount('');
    setMoveDate(today.startsWith(selectedYearMonth) ? today : `${selectedYearMonth}-10`);
    setMoveAccountId(activeAccounts[0]?.id ?? '');
    setMoveDescription(
      action === 'reserve_deposit'
        ? `Aporte em ${reserve.name}`
        : action === 'reserve_withdraw'
        ? `Resgate de ${reserve.name}`
        : `Rendimento ${reserve.name}`
    );
  };

  const handleSaveReserveMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveModal) return;
    const amount = parseCurrencyInput(moveAmount);
    if (!amount || amount <= 0) return;

    await saveTransaction({
      type: moveModal.action,
      description: moveDescription.trim() || moveModal.reserve.name,
      category:
        moveModal.action === 'reserve_deposit'
          ? 'Aporte em Reserva'
          : moveModal.action === 'reserve_withdraw'
          ? 'Resgate de Reserva'
          : 'Rendimentos',
      date: moveDate,
      amount,
      status: 'paid',
      accountId: moveModal.action === 'reserve_yield' ? null : moveAccountId || null,
      reserveId: moveModal.reserve.id,
      paymentMethod: moveModal.action === 'reserve_yield' ? '' : 'Transferência',
    });
    setMoveModal(null);
  };

  const totalMonthIn = accountSummaries
    .filter((s) => s.account.active)
    .reduce((sum, s) => sum + s.monthInflows, 0);
  const totalMonthOut = accountSummaries
    .filter((s) => s.account.active)
    .reduce((sum, s) => sum + s.monthOutflows, 0);

  const visibleAccountSummaries = hideZeroAccounts
    ? accountSummaries.filter(
        (s) =>
          Math.abs(s.currentBalance) > 0.005 ||
          s.monthInflows > 0 ||
          s.monthOutflows > 0 ||
          s.pendingInflows > 0 ||
          s.pendingOutflows > 0
      )
    : accountSummaries;
  const hiddenZeroCount = accountSummaries.length - visibleAccountSummaries.length;

  const totalPatrimony = Math.max(0, kpis.totalAccountsBalance) + Math.max(0, kpis.totalReservesBalance);
  const accountsSharePct =
    totalPatrimony > 0 ? Math.round((Math.max(0, kpis.totalAccountsBalance) / totalPatrimony) * 100) : 0;
  const reservesSharePct = totalPatrimony > 0 ? 100 - accountsSharePct : 0;

  return (
    <div className="space-y-8">
      {/* === SEÇÃO 1: CONTAS E CARTEIRAS === */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
              Contas & Carteiras
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Competência {formatYearMonthLabel(selectedYearMonth)} — saldo anterior transportado automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHideZeroAccounts((v) => !v)}
              className={cn(
                BTN_SECONDARY,
                hideZeroAccounts &&
                  'border-emerald-700/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              )}
              title="Mostrar apenas contas com saldo ou movimentação no mês"
            >
              <Filter className="h-3.5 w-3.5" />
              {hideZeroAccounts
                ? `Mostrando ativas (${hiddenZeroCount} zeradas ocultas)`
                : 'Ocultar zeradas'}
            </button>
            <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111513] p-0.5">
              <button
                type="button"
                onClick={() => setAccountLayout('cards')}
                className={cn(
                  'rounded-lg p-2 transition cursor-pointer',
                  accountLayout === 'cards'
                    ? 'bg-[#064E3B] text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
                title="Visualização em cards"
                aria-label="Visualização em cards"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAccountLayout('list')}
                className={cn(
                  'rounded-lg p-2 transition cursor-pointer',
                  accountLayout === 'list'
                    ? 'bg-[#064E3B] text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                )}
                title="Visualização em lista compacta"
                aria-label="Visualização em lista compacta"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
            <button type="button" onClick={openNewAccount} className={BTN_PRIMARY}>
              <Plus className="h-4 w-4" /> Nova Conta
            </button>
          </div>
        </div>

        {/* Card Consolidado Saldo Total Geral + Patrimônio */}
        <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#043629] to-[#09090B] p-5 sm:p-6 text-white shadow-lg border border-emerald-800/40 space-y-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                <Wallet className="h-3.5 w-3.5" /> Saldo Total Geral (Todas as Contas)
              </div>
              <p className="mt-3 text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight whitespace-nowrap">
                {formatCurrency(kpis.totalAccountsBalance)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/75">
                <span className="whitespace-nowrap">
                  Previsto (com pendentes):{' '}
                  <strong className="text-white">{formatCurrency(kpis.totalAccountsProjected)}</strong>
                </span>
                <span className="whitespace-nowrap">
                  Patrimônio Total (Contas + Cofrinhos):{' '}
                  <strong className="text-emerald-300">{formatCurrency(kpis.netWorth)}</strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-x-6 gap-y-3 rounded-xl bg-black/25 px-4 py-3.5 sm:px-5 sm:py-4 border border-white/10">
              <div className="min-w-[110px]">
                <p className="text-[11px] uppercase tracking-wider text-emerald-200/70 whitespace-nowrap">
                  Saldo Anterior
                </p>
                <p className="mt-1 text-sm sm:text-base font-bold tabular-nums whitespace-nowrap">
                  {formatCurrency(kpis.totalAccountsPrevious)}
                </p>
              </div>
              <div className="hidden sm:block w-px bg-white/10" />
              <div className="min-w-[115px]">
                <p className="text-[11px] uppercase tracking-wider text-emerald-200/70 whitespace-nowrap">
                  Entradas Mês
                </p>
                <p className="mt-1 text-sm sm:text-base font-bold tabular-nums text-emerald-300 whitespace-nowrap">
                  +{formatCurrency(totalMonthIn)}
                </p>
              </div>
              <div className="hidden sm:block w-px bg-white/10" />
              <div className="min-w-[115px]">
                <p className="text-[11px] uppercase tracking-wider text-emerald-200/70 whitespace-nowrap">
                  Saídas Mês
                </p>
                <p className="mt-1 text-sm sm:text-base font-bold tabular-nums text-zinc-200 whitespace-nowrap">
                  -{formatCurrency(totalMonthOut)}
                </p>
              </div>
            </div>
          </div>

          {/* Barra proporcional Em Conta vs Cofrinhos */}
          {totalPatrimony > 0 ? (
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px] text-emerald-100/80">
                <span>Em Conta ({accountsSharePct}%)</span>
                <span>Cofrinhos & Reservas ({reservesSharePct}%)</span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-black/35">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${accountsSharePct}%` }}
                />
                <div
                  className="h-full bg-emerald-700/80 transition-all"
                  style={{ width: `${reservesSharePct}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Lista Compacta OU Grid Multi-Contas */}
        {accountLayout === 'list' ? (
          <div className={`${CARD_CLASS} overflow-x-auto`}>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-4">Conta</th>
                  <th className="py-3 px-3 text-right">Inicial</th>
                  <th className="py-3 px-3 text-right">Entradas</th>
                  <th className="py-3 px-3 text-right">Saídas</th>
                  <th className="py-3 px-4 text-right">Saldo Atual</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {visibleAccountSummaries.map((item) => (
                  <tr
                    key={item.account.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-white/[0.02] transition"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: item.account.color }}
                        />
                        <div>
                          <p className="font-bold text-zinc-950 dark:text-white">
                            {item.account.name}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {item.account.type === 'cash'
                              ? 'Espécie'
                              : item.account.type === 'digital'
                              ? 'Digital'
                              : 'Banco'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-600 dark:text-zinc-400">
                      {formatCurrency(item.previousBalance)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatCurrency(item.monthInflows)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                      -{formatCurrency(item.monthOutflows)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <span
                        className={cn(
                          'text-sm font-extrabold',
                          item.currentBalance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-zinc-950 dark:text-white'
                        )}
                      >
                        {formatCurrency(item.currentBalance)}
                      </span>
                      {item.pendingOutflows > 0 || item.pendingInflows > 0 ? (
                        <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                          Prev.: {formatCurrency(item.projectedBalance)}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditAccount(item.account)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                          title="Editar conta"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Remover a conta "${item.account.name}"?`)) {
                              deleteAccount(item.account.id);
                            }
                          }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                          title="Remover conta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {visibleAccountSummaries.map((item) => {
              const Icon =
                item.account.type === 'cash'
                  ? Banknote
                  : item.account.type === 'digital'
                  ? Smartphone
                  : Building2;

              return (
                <div
                  key={item.account.id}
                  className={cn(
                    CARD_CLASS,
                    'overflow-hidden flex flex-col justify-between transition hover:border-emerald-700/40 hover:shadow-md',
                    !item.account.active && 'opacity-55'
                  )}
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: item.account.color }} />
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                          style={{ backgroundColor: item.account.color }}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-zinc-950 dark:text-white">
                            {item.account.name}
                          </h3>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.account.type === 'cash'
                              ? 'Espécie'
                              : item.account.type === 'digital'
                              ? 'Carteira Digital'
                              : 'Conta Bancária'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditAccount(item.account)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                          title="Editar conta"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Remover a conta "${item.account.name}"?`)) {
                              deleteAccount(item.account.id);
                            }
                          }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                          title="Remover conta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Saldo Atualizado */}
                    <div>
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Saldo Atualizado
                      </span>
                      <p
                        className={cn(
                          'text-xl font-extrabold tabular-nums',
                          item.currentBalance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-zinc-950 dark:text-white'
                        )}
                      >
                        {formatCurrency(item.currentBalance)}
                      </p>
                      {item.pendingOutflows > 0 || item.pendingInflows > 0 ? (
                        <p className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                          Previsto após pendentes: {formatCurrency(item.projectedBalance)}
                        </p>
                      ) : null}
                    </div>

                    {/* Detalhamento: Saldo Inicial + Entradas - Saídas */}
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 dark:bg-[#0b0e0d] p-2.5 text-[11px] border border-zinc-100 dark:border-zinc-800/70">
                      <div className="min-w-0">
                        <span className="block text-zinc-400">Inicial</span>
                        <span className="block truncate font-semibold tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {formatCurrency(item.previousBalance)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-zinc-400">Entradas</span>
                        <span className="block truncate font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          +{formatCurrency(item.monthInflows)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-zinc-400">Saídas</span>
                        <span className="block truncate font-semibold tabular-nums text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          -{formatCurrency(item.monthOutflows)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* === SEÇÃO 2: RESERVAS / COFRINHOS / INVESTIMENTOS === */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <PiggyBank className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                Reservas, Cofrinhos & Investimentos
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Separado das contas correntes — aportes e resgates não distorcem seus gastos ou receitas reais do mês.
            </p>
          </div>
          <button type="button" onClick={openNewReserve} className={BTN_SECONDARY}>
            <Plus className="h-4 w-4" /> Nova Reserva / Cofrinho
          </button>
        </div>

        {/* Barra Resumo Reservas */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`${CARD_CLASS} p-4`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Total em Reservas
            </span>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-800 dark:text-emerald-400">
              {formatCurrency(kpis.totalReservesBalance)}
            </p>
          </div>
          <div className={`${CARD_CLASS} p-4`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Aportes no Mês
            </span>
            <p className="mt-1 text-xl font-bold tabular-nums text-zinc-950 dark:text-white">
              +{formatCurrency(kpis.totalMonthReserveDeposits)}
            </p>
          </div>
          <div className={`${CARD_CLASS} p-4`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Resgates no Mês
            </span>
            <p className="mt-1 text-xl font-bold tabular-nums text-zinc-700 dark:text-zinc-300">
              -{formatCurrency(kpis.totalMonthReserveWithdrawals)}
            </p>
          </div>
          <div className={`${CARD_CLASS} p-4`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Rendimentos no Mês
            </span>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              +{formatCurrency(kpis.totalMonthReserveYields)}
            </p>
          </div>
        </div>

        {reserveSummaries.length === 0 ? (
          <div className={`${CARD_CLASS} p-8 text-center`}>
            <PiggyBank className="mx-auto h-8 w-8 text-zinc-400 mb-2" />
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Nenhuma reserva ou cofrinho cadastrado
            </p>
            <p className="text-xs text-zinc-500 mt-1 mb-4">
              Crie sua reserva de emergência, cofrinhos por objetivo ou investimentos.
            </p>
            <button type="button" onClick={openNewReserve} className={BTN_PRIMARY}>
              <Plus className="h-4 w-4" /> Criar Primeira Reserva
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reserveSummaries.map((item) => {
              const sharePct =
                kpis.totalReservesBalance > 0
                  ? Math.round((item.currentBalance / kpis.totalReservesBalance) * 100)
                  : 0;

              return (
                <div
                  key={item.reserve.id}
                  className={`${CARD_CLASS} overflow-hidden flex flex-col justify-between transition hover:border-emerald-700/40 hover:shadow-md`}
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: item.reserve.color }} />
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="inline-block rounded-md bg-emerald-950/10 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                              {item.reserve.type === 'emergency'
                                ? 'Emergência'
                                : item.reserve.type === 'piggybank'
                                ? 'Cofrinho'
                                : item.reserve.type === 'investment'
                                ? 'Investimento'
                                : 'Reserva'}
                            </span>
                            {sharePct > 0 ? (
                              <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300 tabular-nums">
                                {sharePct}% das reservas
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1.5 text-base font-bold text-zinc-950 dark:text-white">
                            {item.reserve.name}
                          </h3>
                          {item.reserve.institution ? (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {item.reserve.institution}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditReserve(item.reserve)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            title="Editar reserva"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Remover a reserva "${item.reserve.name}"?`)) {
                                deleteReserve(item.reserve.id);
                              }
                            }}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                            title="Remover reserva"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2">
                        <p className="text-2xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
                          {formatCurrency(item.currentBalance)}
                        </p>
                        {item.monthYields > 0 ? (
                          <span className="rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{formatCurrency(item.monthYields)}
                          </span>
                        ) : null}
                      </div>

                      {item.goalProgress !== null && item.reserve.goalAmount ? (
                        <div className="mt-2.5 space-y-1">
                          <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>Meta: {formatCurrency(item.reserve.goalAmount)}</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              {item.goalProgress}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#064E3B] to-[#10B981]"
                              style={{ width: `${item.goalProgress}%` }}
                            />
                          </div>
                        </div>
                      ) : sharePct > 0 ? (
                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${sharePct}%`,
                              backgroundColor: item.reserve.color,
                            }}
                          />
                        </div>
                      ) : null}

                      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-50 dark:bg-[#0b0e0d] p-2.5 text-[11px] border border-zinc-100 dark:border-zinc-800/70 text-zinc-500 dark:text-zinc-400">
                        <div>
                          <span className="block text-zinc-400">Aportes</span>
                          <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(item.monthDeposits)}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-zinc-400">Resgates</span>
                          <strong className="tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(item.monthWithdrawals)}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-zinc-400">Rendim.</span>
                          <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{formatCurrency(item.monthYields)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Ações rápidas da Reserva */}
                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <button
                        type="button"
                        onClick={() => openReserveAction(item.reserve, 'reserve_deposit')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#064E3B] hover:bg-[#047857] py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" /> Aportar
                      </button>
                      <button
                        type="button"
                        onClick={() => openReserveAction(item.reserve, 'reserve_withdraw')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        <ArrowUpFromLine className="h-3.5 w-3.5" /> Resgatar
                      </button>
                      <button
                        type="button"
                        onClick={() => openReserveAction(item.reserve, 'reserve_yield')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-700/30 bg-emerald-500/10 hover:bg-emerald-500/20 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Render
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Criar/Editar Conta */}
      {accountModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                {editingAccount ? 'Editar Conta' : 'Nova Conta / Carteira'}
              </h3>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Nome da Conta *
                </label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ex: Nubank, Mercado Pago, Carteira..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Tipo
                  </label>
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as AccountType)}
                    className={SELECT_CLASS}
                  >
                    <option value="bank">Banco</option>
                    <option value="digital">Carteira Digital</option>
                    <option value="cash">Dinheiro (Espécie)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Saldo Base Inicial (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={accInitialBalance}
                    onChange={(e) => setAccInitialBalance(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Cor de Identificação
                </label>
                <div className="flex flex-wrap gap-2">
                  {ACCOUNT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setAccColor(c.value)}
                      className={cn(
                        'h-7 w-7 rounded-full border-2 transition cursor-pointer',
                        accColor === c.value
                          ? 'border-emerald-400 scale-110'
                          : 'border-transparent'
                      )}
                      style={{ backgroundColor: c.value }}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className={BTN_SECONDARY}
                >
                  Cancelar
                </button>
                <button type="submit" className={BTN_PRIMARY}>
                  Salvar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Criar/Editar Reserva */}
      {reserveModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                {editingReserve ? 'Editar Reserva' : 'Nova Reserva / Cofrinho'}
              </h3>
              <button
                type="button"
                onClick={() => setReserveModalOpen(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <form onSubmit={handleSaveReserve} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Nome da Reserva *
                </label>
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="Ex: Reserva de Emergência, Cofrinho Carro..."
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Instituição / Local
                  </label>
                  <input
                    type="text"
                    value={resInstitution}
                    onChange={(e) => setResInstitution(e.target.value)}
                    placeholder="Ex: Itaú CDB, PicPay"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Tipo
                  </label>
                  <select
                    value={resType}
                    onChange={(e) => setResType(e.target.value as ReserveType)}
                    className={SELECT_CLASS}
                  >
                    <option value="emergency">Emergência</option>
                    <option value="piggybank">Cofrinho</option>
                    <option value="investment">Investimento</option>
                    <option value="other">Outro</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Saldo Inicial (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={resInitialBalance}
                    onChange={(e) => setResInitialBalance(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Meta (opcional, R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={resGoal}
                    onChange={(e) => setResGoal(e.target.value)}
                    placeholder="Ex: 20000,00"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReserveModalOpen(false)}
                  className={BTN_SECONDARY}
                >
                  Cancelar
                </button>
                <button type="submit" className={BTN_PRIMARY}>
                  Salvar Reserva
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Aporte / Resgate / Rendimento de Reserva */}
      {moveModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                  {moveModal.action === 'reserve_deposit'
                    ? 'Registrar Aporte'
                    : moveModal.action === 'reserve_withdraw'
                    ? 'Registrar Resgate'
                    : 'Registrar Rendimento'}
                </h3>
                <p className="text-xs text-zinc-500">{moveModal.reserve.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoveModal(null)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <form onSubmit={handleSaveReserveMove} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Valor (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={moveAmount}
                    onChange={(e) => setMoveAmount(e.target.value)}
                    placeholder="0,00"
                    className={`${INPUT_CLASS} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={moveDate}
                    onChange={(e) => setMoveDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {moveModal.action !== 'reserve_yield' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {moveModal.action === 'reserve_deposit'
                      ? 'Conta Corrente de Origem *'
                      : 'Conta Corrente de Destino *'}
                  </label>
                  <select
                    value={moveAccountId}
                    onChange={(e) => setMoveAccountId(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Descrição
                </label>
                <input
                  type="text"
                  value={moveDescription}
                  onChange={(e) => setMoveDescription(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveModal(null)}
                  className={BTN_SECONDARY}
                >
                  Cancelar
                </button>
                <button type="submit" className={BTN_PRIMARY}>
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
