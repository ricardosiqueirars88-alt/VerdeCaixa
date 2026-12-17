'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  PiggyBank,
  Search,
  Trash2,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useTheme } from '@/context/ThemeContext';
import { Transaction } from '@/types/finance';
import { getMonthBounds } from '@/lib/calculations';
import { formatDateBR, formatYearMonthLabel } from '@/lib/format';
import { exportMonthlyCSV, exportMonthlyExcel } from '@/lib/export';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLASS, cn, INPUT_CLASS, SELECT_CLASS } from './ui';

interface TransactionsViewProps {
  onOpenNewTx: (type: 'income' | 'expense' | 'transfer') => void;
  onEditTx: (tx: Transaction) => void;
}

export function TransactionsView({ onOpenNewTx, onEditTx }: TransactionsViewProps) {
  const { formatMoney: formatCurrency } = useTheme();
  const {
    accounts,
    reserves,
    transactions,
    selectedYearMonth,
    accountSummaries,
    reserveSummaries,
    kpis,
    settlementsData,
    toggleTransactionStatus,
    deleteTransaction,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [periodMode, setPeriodMode] = useState<'month' | 'custom' | 'all'>('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const reserveMap = useMemo(() => new Map(reserves.map((r) => [r.id, r.name])), [reserves]);

  const { start, end } = getMonthBounds(selectedYearMonth);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (periodMode === 'month') {
          if (tx.date < start || tx.date > end) return false;
        } else if (periodMode === 'custom') {
          if (dateFrom && tx.date < dateFrom) return false;
          if (dateTo && tx.date > dateTo) return false;
        }

        if (typeFilter !== 'all') {
          if (typeFilter === 'reserve') {
            if (!tx.type.startsWith('reserve_')) return false;
          } else if (tx.type !== typeFilter) {
            return false;
          }
        }

        if (accountFilter !== 'all') {
          if (tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) return false;
        }

        if (statusFilter !== 'all' && tx.status !== statusFilter) return false;

        if (q) {
          const hay = `${tx.description} ${tx.category} ${tx.paymentMethod ?? ''} ${tx.notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [
    transactions,
    periodMode,
    start,
    end,
    dateFrom,
    dateTo,
    typeFilter,
    accountFilter,
    statusFilter,
    search,
  ]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfers = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer') transfers += tx.amount;
    }
    return { income, expense, transfers, net: income - expense };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Lançamentos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            {periodMode === 'month'
              ? `Movimentações de ${formatYearMonthLabel(selectedYearMonth)}`
              : periodMode === 'custom'
              ? 'Período personalizado'
              : 'Histórico completo'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenNewTx('income')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" /> Entrada
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTx('expense')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90 px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5" /> Saída
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTx('transfer')}
            className={BTN_SECONDARY}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Transferência
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className={`${CARD_CLASS} p-4 space-y-3`}>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <Filter className="h-3.5 w-3.5" /> Filtros
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportMonthlyExcel({
                  yearMonth: selectedYearMonth,
                  kpis,
                  accountSummaries,
                  reserveSummaries,
                  transactions: filtered,
                  settlementSummaries: settlementsData.items,
                  accounts,
                  reserves,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </button>
            <span className="text-zinc-300 dark:text-zinc-700">|</span>
            <button
              type="button"
              onClick={() =>
                exportMonthlyCSV({
                  yearMonth: selectedYearMonth,
                  transactions: filtered,
                  accounts,
                  reserves,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição, categoria, forma..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="all">Todos os tipos</option>
            <option value="income">Entradas</option>
            <option value="expense">Saídas</option>
            <option value="transfer">Transferências</option>
            <option value="reserve">Reservas / Cofrinhos</option>
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="all">Todas as contas</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="all">Pago + Pendente</option>
            <option value="paid">Apenas Pago / Recebido</option>
            <option value="pending">Apenas Pendente</option>
          </select>
        </div>

        {/* Período */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-[#0b0e0d] p-0.5 text-xs">
            {(
              [
                ['month', 'Mês selecionado'],
                ['custom', 'Período'],
                ['all', 'Tudo'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriodMode(key)}
                className={cn(
                  'rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer',
                  periodMode === key
                    ? 'bg-white dark:bg-[#19211d] text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {periodMode === 'custom' ? (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className={`${INPUT_CLASS} py-1.5 text-xs w-auto`}
              />
              <span className="text-xs text-zinc-400">até</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className={`${INPUT_CLASS} py-1.5 text-xs w-auto`}
              />
            </div>
          ) : null}

          <div className="ml-auto flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="text-zinc-500">
              {filtered.length} registro(s)
            </span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              +{formatCurrency(totals.income)}
            </span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-200">
              -{formatCurrency(totals.expense)}
            </span>
          </div>
        </div>
      </div>

      {/* Lista de Lançamentos */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Nenhum lançamento encontrado com esses filtros.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Ajuste os filtros ou adicione um novo lançamento.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewTx('expense')}
              className={`${BTN_PRIMARY} mt-4`}
            >
              + Novo Lançamento
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filtered.map((tx) => {
              const isIncome = tx.type === 'income';
              const isExpense = tx.type === 'expense';
              const isTransfer = tx.type === 'transfer';
              const isReserve = tx.type.startsWith('reserve_');

              const originLabel = tx.accountId ? accountMap.get(tx.accountId) ?? 'Conta' : '';
              const destLabel = tx.toAccountId
                ? accountMap.get(tx.toAccountId) ?? 'Conta'
                : tx.reserveId
                ? reserveMap.get(tx.reserveId) ?? 'Reserva'
                : '';

              return (
                <div
                  key={tx.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        isIncome
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                          : isExpense
                          ? 'bg-zinc-900/10 dark:bg-white/10 text-zinc-900 dark:text-zinc-100'
                          : isTransfer
                          ? 'bg-emerald-900/15 text-emerald-800 dark:text-emerald-300'
                          : 'bg-emerald-700/15 text-emerald-700 dark:text-emerald-300'
                      )}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : isExpense ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : isTransfer ? (
                        <ArrowLeftRight className="h-4 w-4" />
                      ) : (
                        <PiggyBank className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-zinc-950 dark:text-white">
                          {tx.description}
                        </p>
                        {tx.installment ? (
                          <span className="rounded-md bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                            Parcela {tx.installment}
                          </span>
                        ) : null}
                        {tx.settlementId ? (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                            Acerto
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>{formatDateBR(tx.date)}</span>
                        <span>•</span>
                        <span>{tx.category}</span>
                        <span>•</span>
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {isTransfer
                            ? `${originLabel} → ${destLabel}`
                            : isReserve
                            ? originLabel
                              ? `${originLabel} ↔ ${destLabel}`
                              : destLabel
                            : originLabel}
                        </span>
                        {tx.paymentMethod ? (
                          <>
                            <span>•</span>
                            <span>{tx.paymentMethod}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => toggleTransactionStatus(tx.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer',
                        tx.status === 'paid'
                          ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                      )}
                      title="Clique para alternar status Pago/Pendente"
                    >
                      {tx.status === 'paid' ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          {isIncome ? 'Recebido' : isExpense ? 'Pago' : 'Efetivado'}
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" />
                          Pendente
                        </>
                      )}
                    </button>

                    <span
                      className={cn(
                        'min-w-[100px] text-right text-sm font-extrabold tabular-nums',
                        isIncome || tx.type === 'reserve_yield'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isTransfer || isReserve
                          ? 'text-zinc-600 dark:text-zinc-300'
                          : 'text-zinc-950 dark:text-white'
                      )}
                    >
                      {isIncome || tx.type === 'reserve_yield'
                        ? '+'
                        : isExpense
                        ? '-'
                        : ''}
                      {formatCurrency(tx.amount)}
                    </span>

                    <div className="flex items-center gap-0.5">
                      {!isReserve ? (
                        <button
                          type="button"
                          onClick={() => onEditTx(tx)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white cursor-pointer"
                          title="Editar"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Excluir lançamento "${tx.description}"?`)) {
                            deleteTransaction(tx.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
