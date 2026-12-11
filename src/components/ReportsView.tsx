'use client';

import React, { useRef, useState } from 'react';
import {
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileUp,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { getMonthBounds } from '@/lib/calculations';
import {
  exportBackupJSON,
  exportMonthlyCSV,
  exportMonthlyExcel,
  parseImportedCSV,
  validateBackupJSON,
} from '@/lib/export';
import { formatCurrency, formatYearMonthLabel } from '@/lib/format';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLASS, cn } from './ui';

export function ReportsView() {
  const {
    accounts,
    reserves,
    transactions,
    settlements,
    settings,
    selectedYearMonth,
    accountSummaries,
    reserveSummaries,
    kpis,
    settlementsData,
    importTransactionsBatch,
    restoreBackup,
    resetToCleanDefault,
    loadDemoData,
  } = useFinance();

  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { start, end } = getMonthBounds(selectedYearMonth);
  const monthTransactions = transactions.filter((t) => t.date >= start && t.date <= end);

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const text = await file.text();
      const { transactions: parsed, skipped } = parseImportedCSV(text, accounts);
      if (parsed.length === 0) {
        setFeedback({
          type: 'err',
          text: 'Nenhum lançamento válido encontrado no CSV. Use o mesmo formato da exportação CSV.',
        });
      } else {
        await importTransactionsBatch(parsed);
        setFeedback({
          type: 'ok',
          text: `${parsed.length} lançamento(s) importado(s) com sucesso!${skipped > 0 ? ` (${skipped} linha(s) ignorada(s))` : ''}`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Erro ao ler o arquivo CSV.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleRestoreJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const text = await file.text();
      const validated = validateBackupJSON(text);
      if (!validated) {
        setFeedback({ type: 'err', text: 'Arquivo de backup JSON inválido.' });
      } else {
        await restoreBackup(validated);
        setFeedback({
          type: 'ok',
          text: `Backup restaurado com sucesso (${validated.accounts.length} contas, ${validated.transactions.length} lançamentos).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? `Erro ao restaurar backup JSON: ${err.message}` : 'Erro ao restaurar backup JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
          Fechamento Mensal, Exportação & Backup
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Demonstrativo consolidado de {formatYearMonthLabel(selectedYearMonth)} com exportação completa em Excel (.xlsx) e CSV.
        </p>
      </div>

      {feedback ? (
        <div
          className={cn(
            'rounded-xl border px-4 py-3 text-xs font-medium',
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Cards de Exportação e Importação */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`${CARD_CLASS} p-5 space-y-4`}>
          <div>
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Exportar Relatório Mensal
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Gere planilhas prontas para impressão, conferência familiar ou contador.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportMonthlyExcel({
                  yearMonth: selectedYearMonth,
                  kpis,
                  accountSummaries,
                  reserveSummaries,
                  transactions: monthTransactions,
                  settlementSummaries: settlementsData.items,
                  accounts,
                  reserves,
                })
              }
              className={BTN_PRIMARY}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Exportar Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={() =>
                exportMonthlyCSV({
                  yearMonth: selectedYearMonth,
                  transactions: monthTransactions,
                  accounts,
                  reserves,
                })
              }
              className={BTN_SECONDARY}
            >
              <Download className="h-4 w-4" />
              Exportar CSV (.csv)
            </button>
          </div>
          <p className="text-[11px] text-zinc-400">
            O arquivo Excel (.xlsx) inclui 4 abas: Resumo & Contas, Lançamentos do Mês, Reservas e Acertos/Empréstimos.
          </p>
        </div>

        <div className={`${CARD_CLASS} p-5 space-y-4`}>
          <div>
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Importação & Backup Completo
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Importe lançamentos de CSV ou salve/restaure todo o histórico em JSON.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportCSV}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className={BTN_SECONDARY}
            >
              <FileUp className="h-4 w-4" /> Importar CSV
            </button>

            <button
              type="button"
              onClick={() =>
                exportBackupJSON({ accounts, transactions, reserves, settlements, settings })
              }
              className={BTN_SECONDARY}
            >
              <DatabaseBackup className="h-4 w-4" /> Baixar Backup JSON
            </button>

            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreJSON}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className={BTN_SECONDARY}
            >
              <Upload className="h-4 w-4" /> Restaurar JSON
            </button>
          </div>
        </div>
      </div>

      {/* Demonstrativo de Fechamento Mensal (DRE Simplificado) */}
      <div className={`${CARD_CLASS} p-5 space-y-4`}>
        <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
          Demonstrativo de Fechamento — {formatYearMonthLabel(selectedYearMonth)}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
              Resultado Operacional Real
            </p>
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Receita Real (Recebida)</span>
              <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                +{formatCurrency(kpis.realIncomePaid)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Despesa Real (Paga)</span>
              <span className="font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                -{formatCurrency(kpis.realExpensePaid)}
              </span>
            </div>
            <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2">
              <span className="font-bold text-zinc-950 dark:text-white">Balanço Mensal Real</span>
              <span
                className={cn(
                  'font-extrabold tabular-nums',
                  kpis.monthlyBalancePaid >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                )}
              >
                {kpis.monthlyBalancePaid >= 0 ? '+' : ''}
                {formatCurrency(kpis.monthlyBalancePaid)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Movimentações Patrimoniais (Neutras no Resultado)
            </p>
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Transferências entre Contas</span>
              <span className="font-semibold tabular-nums">{formatCurrency(kpis.totalMonthTransfers)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Aportes em Reservas</span>
              <span className="font-semibold tabular-nums">{formatCurrency(kpis.totalMonthReserveDeposits)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Resgates de Reservas</span>
              <span className="font-semibold tabular-nums">{formatCurrency(kpis.totalMonthReserveWithdrawals)}</span>
            </div>
            <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2">
              <span className="font-bold text-zinc-950 dark:text-white">Patrimônio Consolidado</span>
              <span className="font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCurrency(kpis.netWorth)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Utilitários de Inicialização */}
      <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
        <div>
          <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
            Gerenciar Dados Iniciais
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Comece com as 8 contas padrão zeradas (PicPay, Itaú, Bradesco, Bradesco Ana, Santander, PagBank, Caixa e Dinheiro) ou recarregue exemplos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              if (confirm('Carregar a base real de Dezembro 2026 (contas, lançamentos, cofrinhos PicPay e acertos)? Isso substituirá os dados atuais.')) {
                await loadDemoData();
                setFeedback({ type: 'ok', text: 'Base real de Dezembro 2026 carregada com sucesso!' });
              }
            }}
            className={BTN_SECONDARY}
          >
            <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Carregar Base Dez/2026
          </button>
          <button
            type="button"
            onClick={async () => {
              if (
                confirm(
                  'Isso apagará os lançamentos atuais e deixará as 8 contas padrão zeradas para você começar sua planilha do zero. Deseja continuar?'
                )
              ) {
                await resetToCleanDefault();
                setFeedback({
                  type: 'ok',
                  text: 'Planilha zerada com as 8 contas padrão prontas para uso!',
                });
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Zerar e Começar do Zero
          </button>
        </div>
      </div>
    </div>
  );
}
