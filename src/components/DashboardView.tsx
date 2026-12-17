'use client';

import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  PiggyBank,
  Scale,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '@/context/FinanceContext';
import { useTheme } from '@/context/ThemeContext';
import { ActiveTab } from '@/types/finance';
import {
  formatDateBR,
  formatYearMonthLabel,
} from '@/lib/format';
import { getMonthBounds } from '@/lib/calculations';
import { exportMonthlyCSV, exportMonthlyExcel } from '@/lib/export';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLASS, cn } from './ui';

interface DashboardViewProps {
  onOpenNewTx: (type: 'income' | 'expense' | 'transfer') => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function DashboardView({ onOpenNewTx, onNavigate }: DashboardViewProps) {
  const { formatMoney: formatCurrency, formatCompactMoney: formatCompactCurrency } = useTheme();
  const {
    accounts,
    reserves,
    transactions,
    selectedYearMonth,
    accountSummaries,
    reserveSummaries,
    kpis,
    expenseBreakdown,
    incomeBreakdown,
    sixMonthTrend,
    settlementsData,
    toggleTransactionStatus,
  } = useFinance();

  const { start, end } = getMonthBounds(selectedYearMonth);
  const monthTransactions = transactions.filter((t) => t.date >= start && t.date <= end);
  const pendingTransactions = monthTransactions
    .filter((t) => t.status === 'pending')
    .sort((a, b) => a.date.localeCompare(b.date));

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const activeAccounts = accountSummaries.filter((s) => s.account.active);

  const handleExportExcel = () => {
    exportMonthlyExcel({
      yearMonth: selectedYearMonth,
      kpis,
      accountSummaries,
      reserveSummaries,
      transactions: monthTransactions,
      settlementSummaries: settlementsData.items,
      accounts,
      reserves,
    });
  };

  const handleExportCSV = () => {
    exportMonthlyCSV({
      yearMonth: selectedYearMonth,
      transactions: monthTransactions,
      accounts,
      reserves,
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho contextual e ações rápidas */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Visão Mensal — {formatYearMonthLabel(selectedYearMonth)}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Transferências e movimentações de reserva ajustam os saldos sem inflar receita ou despesa real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className={BTN_SECONDARY}
            title="Exportar fechamento mensal em Excel (.xlsx)"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className={BTN_SECONDARY}
            title="Exportar lançamentos em CSV"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenNewTx('expense')}
            className={BTN_PRIMARY}
          >
            + Lançamento Rápido
          </button>
        </div>
      </div>

      {/* 4 KPIs Principais do Mês */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Receita Real */}
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Receita Real
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-emerald-800 dark:text-emerald-400">
            {formatCurrency(kpis.realIncomePaid)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              {kpis.realIncomePending > 0
                ? `+ ${formatCurrency(kpis.realIncomePending)} pendente`
                : 'Tudo recebido no mês'}
            </span>
          </div>
        </div>

        {/* KPI 2: Despesa Real */}
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Despesa Real
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900/10 dark:bg-white/10 text-zinc-900 dark:text-zinc-100">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
            {formatCurrency(kpis.realExpensePaid)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              {kpis.realExpensePending > 0
                ? `+ ${formatCurrency(kpis.realExpensePending)} a pagar`
                : 'Tudo pago no mês'}
            </span>
          </div>
        </div>

        {/* KPI 3: Balanço Mensal */}
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Balanço Mensal
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#064E3B]/15 text-[#064E3B] dark:text-emerald-400">
              <Scale className="h-4 w-4" />
            </span>
          </div>
          <p
            className={cn(
              'mt-2.5 text-2xl font-extrabold tabular-nums',
              kpis.monthlyBalancePaid >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            )}
          >
            {kpis.monthlyBalancePaid >= 0 ? '+' : ''}
            {formatCurrency(kpis.monthlyBalancePaid)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Previsto: {formatCurrency(kpis.monthlyBalanceProjected)}</span>
            {kpis.realIncomePaid > 0 ? (
              <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 font-semibold text-emerald-800 dark:text-emerald-300">
                {kpis.savingsRate}% saldo
              </span>
            ) : null}
          </div>
        </div>

        {/* KPI 4: Saldo Consolidado em Contas (destaque Verde Escuro) */}
        <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#053b2d] to-[#09090B] p-4 sm:p-5 text-white shadow-md border border-emerald-800/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200/80">
              Saldo Consolidado Contas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-emerald-200">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-white">
            {formatCurrency(kpis.totalAccountsBalance)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-emerald-100/75">
            <span>Anterior: {formatCurrency(kpis.totalAccountsPrevious)}</span>
            <span className="font-semibold text-emerald-300">
              + Reservas: {formatCompactCurrency(kpis.totalReservesBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Atalhos Rápidos + Patrimônio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Atalhos de Lançamento Rápido */}
        <div className={`${CARD_CLASS} p-4 flex flex-col justify-between gap-3`}>
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Ações Rápidas
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onOpenNewTx('income')}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-emerald-800/20 bg-emerald-950/5 dark:bg-emerald-950/30 hover:bg-emerald-950/10 dark:hover:bg-emerald-950/50 py-3 px-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 transition cursor-pointer"
            >
              <ArrowDownLeft className="h-4 w-4" />
              Entrada
            </button>
            <button
              type="button"
              onClick={() => onOpenNewTx('expense')}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 py-3 px-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 transition cursor-pointer"
            >
              <ArrowUpRight className="h-4 w-4" />
              Saída
            </button>
            <button
              type="button"
              onClick={() => onOpenNewTx('transfer')}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 py-3 px-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 transition cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Transferir
            </button>
          </div>
        </div>

        {/* Reservas / Cofrinhos */}
        <button
          type="button"
          onClick={() => onNavigate('accounts')}
          className={`${CARD_CLASS} p-4 text-left hover:border-emerald-700/50 transition cursor-pointer`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Reservas & Cofrinhos
            </span>
            <PiggyBank className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
            {formatCurrency(kpis.totalReservesBalance)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Patrimônio Total (Contas + Reservas):{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatCurrency(kpis.netWorth)}
            </strong>
          </p>
        </button>

        {/* Acertos & Empréstimos */}
        <button
          type="button"
          onClick={() => onNavigate('settlements')}
          className={`${CARD_CLASS} p-4 text-left hover:border-emerald-700/50 transition cursor-pointer`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Acertos & Empréstimos
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">A receber</span>
              <p className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCurrency(settlementsData.totalReceivableRemaining)}
              </p>
            </div>
            <div className="h-6 w-px bg-zinc-200 dark:bg-zinc-800" />
            <div>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">A pagar</span>
              <p className="text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                {formatCurrency(settlementsData.totalPayableRemaining)}
              </p>
            </div>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {settlementsData.byPerson.length} pessoa(s) com histórico ativo
          </p>
        </button>
      </div>

      {/* Gráficos: Evolução 6 meses + Gastos por Categoria */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Evolução Mensal */}
        <div className={`${CARD_CLASS} p-5 lg:col-span-7`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                Evolução Mensal (Receita Real × Despesa Real)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Últimos 6 meses até {formatYearMonthLabel(selectedYearMonth)}
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sixMonthTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.18)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#71717a' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#71717a' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v))}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(6,78,59,0.25)',
                    backgroundColor: '#111513',
                    color: '#fafafa',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="income" name="Receita Real" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expense" name="Despesa Real" fill="#3f3f46" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gastos por Categoria */}
        <div className={`${CARD_CLASS} p-5 lg:col-span-5`}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                Gastos por Categoria
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: {formatCurrency(kpis.realExpenseTotal)}
              </p>
            </div>
          </div>

          {expenseBreakdown.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-zinc-500">
              Nenhuma despesa lançada neste mês.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseBreakdown}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={46}
                      outerRadius={74}
                      paddingAngle={2}
                    >
                      {expenseBreakdown.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value))}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid rgba(6,78,59,0.25)',
                        backgroundColor: '#111513',
                        color: '#fafafa',
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {expenseBreakdown.slice(0, 6).map((item) => (
                  <div key={item.category} className="space-y-0.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="flex items-center gap-1.5 truncate font-medium text-zinc-800 dark:text-zinc-200">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.category}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-zinc-950 dark:text-white">
                        {item.percentage}%
                      </span>
                    </div>
                    <p className="pl-4 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatCurrency(item.amount)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Entradas por Fonte + Resumo Multi-Contas + Pendências */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Entradas por Fonte */}
        <div className={`${CARD_CLASS} p-5 lg:col-span-5`}>
          <h2 className="text-sm font-bold text-zinc-950 dark:text-white mb-1">
            Entradas por Fonte
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
            Total no mês: {formatCurrency(kpis.realIncomeTotal)}
          </p>

          {incomeBreakdown.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              Nenhuma entrada registrada neste mês.
            </p>
          ) : (
            <div className="space-y-3">
              {incomeBreakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {item.category}
                    </span>
                    <span className="font-semibold tabular-nums text-emerald-800 dark:text-emerald-400">
                      {formatCurrency(item.amount)}{' '}
                      <span className="text-zinc-400 font-normal">({item.percentage}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#064E3B] to-[#10B981]"
                      style={{ width: `${Math.max(4, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Saldo por Conta (Mini-Planilha Multi-Contas) */}
        <div className={`${CARD_CLASS} p-5 lg:col-span-7`}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                Saldos Multi-Contas (Fechamento do Mês)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Saldo Anterior + Entradas − Saídas = Saldo Atualizado
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Gerenciar contas →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                  <th className="py-2 pr-2 font-semibold">Conta</th>
                  <th className="py-2 px-2 text-right font-semibold">Anterior</th>
                  <th className="py-2 px-2 text-right font-semibold">Entradas</th>
                  <th className="py-2 px-2 text-right font-semibold">Saídas</th>
                  <th className="py-2 pl-2 text-right font-semibold">Atualizado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {activeAccounts.map((row) => (
                  <tr key={row.account.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-2 font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: row.account.color }}
                        />
                        {row.account.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatCurrency(row.previousBalance)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.monthInflows > 0 ? `+${formatCurrency(row.monthInflows)}` : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                      {row.monthOutflows > 0 ? `-${formatCurrency(row.monthOutflows)}` : '—'}
                    </td>
                    <td
                      className={cn(
                        'py-2.5 pl-2 text-right font-bold tabular-nums',
                        row.currentBalance < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-zinc-950 dark:text-white'
                      )}
                    >
                      {formatCurrency(row.currentBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 dark:border-zinc-700 font-bold">
                  <td className="pt-2.5 pr-2 text-zinc-950 dark:text-white">TOTAL GERAL</td>
                  <td className="pt-2.5 px-2 text-right tabular-nums text-zinc-600 dark:text-zinc-300">
                    {formatCurrency(kpis.totalAccountsPrevious)}
                  </td>
                  <td className="pt-2.5 px-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{formatCurrency(activeAccounts.reduce((s, r) => s + r.monthInflows, 0))}
                  </td>
                  <td className="pt-2.5 px-2 text-right tabular-nums text-zinc-800 dark:text-zinc-200">
                    -{formatCurrency(activeAccounts.reduce((s, r) => s + r.monthOutflows, 0))}
                  </td>
                  <td className="pt-2.5 pl-2 text-right tabular-nums text-emerald-800 dark:text-emerald-400">
                    {formatCurrency(kpis.totalAccountsBalance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Lançamentos Pendentes do Mês */}
      {pendingTransactions.length > 0 ? (
        <div className={`${CARD_CLASS} p-5`}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                Pendentes neste Mês ({pendingTransactions.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Ver todos os lançamentos →
            </button>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {pendingTransactions.slice(0, 5).map((tx) => (
              <div
                key={tx.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {tx.description}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {formatDateBR(tx.date)} • {tx.category} •{' '}
                    {tx.accountId ? accountMap.get(tx.accountId) : '—'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={cn(
                      'text-sm font-bold tabular-nums',
                      tx.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-zinc-900 dark:text-white'
                    )}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleTransactionStatus(tx.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#064E3B] hover:bg-[#047857] px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {tx.type === 'income' ? 'Receber' : 'Pagar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
