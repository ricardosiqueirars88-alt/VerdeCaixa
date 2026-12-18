'use client';

import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Handshake,
  History,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useTheme } from '@/context/ThemeContext';
import { PaymentMethod, Settlement, SettlementDirection, TransactionStatus } from '@/types/finance';
import { PAYMENT_METHODS } from '@/lib/constants';
import { formatDateBR, getTodayISO, parseCurrencyInput } from '@/lib/format';
import { BTN_PRIMARY, BTN_SECONDARY, CARD_CLASS, cn, INPUT_CLASS, SELECT_CLASS } from './ui';

export function SettlementsView() {
  const { formatMoney: formatCurrency } = useTheme();
  const {
    accounts,
    settlementsData,
    saveSettlement,
    registerSettlementPayment,
    deleteSettlement,
  } = useFinance();

  const activeAccounts = accounts.filter((a) => a.active);
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const [viewMode, setViewMode] = useState<'records' | 'people'>('records');
  const [filterDir, setFilterDir] = useState<'all' | 'receivable' | 'payable'>('all');

  // Modal Novo Acerto / Empréstimo
  const [newOpen, setNewOpen] = useState(false);
  const [personName, setPersonName] = useState('');
  const [direction, setDirection] = useState<SettlementDirection>('receivable');
  const [description, setDescription] = useState('');
  const [originalAmount, setOriginalAmount] = useState('');
  const [date, setDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [createInitialCashFlow, setCreateInitialCashFlow] = useState(false);
  const [initialAccountId, setInitialAccountId] = useState('');

  // Modal Pagamento / Recebimento Parcial
  const [payingItem, setPayingItem] = useState<{
    settlement: Settlement;
    remaining: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('PIX');
  const [payStatus, setPayStatus] = useState<TransactionStatus>('paid');
  const [payNotes, setPayNotes] = useState('');

  const openNewModal = (dir: SettlementDirection = 'receivable') => {
    setDirection(dir);
    setPersonName('');
    setDescription('');
    setOriginalAmount('');
    setDate(getTodayISO());
    setDueDate('');
    setNotes('');
    setCreateInitialCashFlow(false);
    setInitialAccountId(activeAccounts[0]?.id ?? '');
    setNewOpen(true);
  };

  const handleCreateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseCurrencyInput(originalAmount);
    if (!personName.trim() || !description.trim() || !val || val <= 0) return;

    await saveSettlement({
      personName: personName.trim(),
      direction,
      description: description.trim(),
      originalAmount: val,
      date,
      dueDate: dueDate || null,
      notes: notes.trim() || null,
      archived: false,
      createInitialCashFlow,
      initialAccountId: createInitialCashFlow ? initialAccountId : undefined,
      initialPaymentMethod: 'PIX',
    });
    setNewOpen(false);
  };

  const openPayModal = (settlement: Settlement, remaining: number) => {
    setPayingItem({ settlement, remaining });
    setPayAmount(remaining.toFixed(2).replace('.', ','));
    setPayDate(getTodayISO());
    setPayAccountId(activeAccounts[0]?.id ?? '');
    setPayMethod('PIX');
    setPayStatus('paid');
    setPayNotes('');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingItem) return;
    const val = parseCurrencyInput(payAmount);
    if (!val || val <= 0 || !payAccountId) return;

    await registerSettlementPayment({
      settlement: payingItem.settlement,
      amount: val,
      date: payDate,
      accountId: payAccountId,
      paymentMethod: payMethod,
      status: payStatus,
      notes: payNotes,
    });
    setPayingItem(null);
  };

  const visibleItems = settlementsData.items.filter((i) =>
    filterDir === 'all' ? true : i.settlement.direction === filterDir
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Acertos & Empréstimos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Controle créditos a receber e dívidas com familiares ou amigos. Pagamentos parciais atualizam automaticamente o saldo e o fluxo de caixa.
          </p>
        </div>
        <button type="button" onClick={() => openNewModal('receivable')} className={BTN_PRIMARY}>
          <Plus className="h-4 w-4" /> Novo Acerto / Empréstimo
        </button>
      </div>

      {/* 3 KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Total a Receber
            </span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatCurrency(settlementsData.totalReceivableRemaining)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Emprestado / créditos com terceiros</p>
        </div>

        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Total a Pagar
            </span>
            <ArrowUpRight className="h-4 w-4 text-zinc-800 dark:text-zinc-200" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-zinc-950 dark:text-white">
            {formatCurrency(settlementsData.totalPayableRemaining)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Dívidas / acertos pendentes</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#09090B] p-4 sm:p-5 text-white border border-emerald-800/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200/80">
              Saldo Líquido Terceiros
            </span>
            <Handshake className="h-4 w-4 text-emerald-300" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">
            {settlementsData.netThirdPartyBalance >= 0 ? '+' : ''}
            {formatCurrency(settlementsData.netThirdPartyBalance)}
          </p>
          <p className="mt-1 text-xs text-emerald-100/75">
            {settlementsData.netThirdPartyBalance >= 0
              ? 'Você tem saldo credor com terceiros'
              : 'Você tem saldo devedor com terceiros'}
          </p>
        </div>
      </div>

      {/* Barra proporcional A Receber vs A Pagar */}
      {settlementsData.totalReceivableRemaining + settlementsData.totalPayableRemaining > 0 ? (
        <div className={`${CARD_CLASS} px-4 py-3 space-y-1.5`}>
          {(() => {
            const total =
              settlementsData.totalReceivableRemaining + settlementsData.totalPayableRemaining;
            const recPct = Math.round((settlementsData.totalReceivableRemaining / total) * 100);
            const payPct = 100 - recPct;
            return (
              <>
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    A Receber ({recPct}%)
                  </span>
                  <span className="text-amber-700 dark:text-amber-400">
                    A Pagar ({payPct}%)
                  </span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${recPct}%` }} />
                  <div className="h-full bg-amber-500/85 transition-all" style={{ width: `${payPct}%` }} />
                </div>
              </>
            );
          })()}
        </div>
      ) : null}

      {/* Controles de Visualização */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-[#111513] border border-zinc-200 dark:border-zinc-800 p-1 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('records')}
            className={cn(
              'rounded-lg px-3.5 py-1.5 font-semibold transition cursor-pointer',
              viewMode === 'records'
                ? 'bg-[#064E3B] text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            )}
          >
            Por Registro ({settlementsData.items.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('people')}
            className={cn(
              'rounded-lg px-3.5 py-1.5 font-semibold transition cursor-pointer',
              viewMode === 'people'
                ? 'bg-[#064E3B] text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            )}
          >
            Consolidado por Pessoa ({settlementsData.byPerson.length})
          </button>
        </div>

        {viewMode === 'records' ? (
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                ['all', 'Todos'],
                ['receivable', 'A Receber'],
                ['payable', 'A Pagar'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterDir(k)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 font-semibold transition cursor-pointer',
                  filterDir === k
                    ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-emerald-500 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Conteúdo */}
      {viewMode === 'people' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {settlementsData.byPerson.length === 0 ? (
            <div className={`${CARD_CLASS} p-10 text-center md:col-span-2`}>
              <p className="text-sm text-zinc-500">Nenhuma pessoa registrada ainda.</p>
            </div>
          ) : (
            settlementsData.byPerson.map((group) => {
              const initials = group.personName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? '')
                .join('');

              return (
                <div
                  key={group.personName}
                  className={`${CARD_CLASS} overflow-hidden transition hover:border-emerald-700/40 hover:shadow-md`}
                >
                  <div
                    className={cn(
                      'h-1.5 w-full',
                      group.netBalance > 0
                        ? 'bg-emerald-600'
                        : group.netBalance < 0
                        ? 'bg-amber-500'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    )}
                  />
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            'flex h-10 w-10 items-center justify-center rounded-xl text-white font-extrabold text-sm shadow-xs',
                            group.netBalance >= 0 ? 'bg-[#064E3B]' : 'bg-amber-600'
                          )}
                        >
                          {initials || <User className="h-5 w-5" />}
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                            {group.personName}
                          </h3>
                          <p className="text-xs text-zinc-500">
                            {group.items.length} registro(s) vinculados
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-zinc-500 block">Saldo Líquido</span>
                        <span
                          className={cn(
                            'text-lg font-extrabold tabular-nums',
                            group.netBalance > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : group.netBalance < 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-zinc-400'
                          )}
                        >
                          {group.netBalance > 0
                            ? `Te deve ${formatCurrency(group.netBalance)}`
                            : group.netBalance < 0
                            ? `Você deve ${formatCurrency(Math.abs(group.netBalance))}`
                            : 'Zerado'}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      {group.items.map((item) => (
                        <div key={item.settlement.id} className="flex items-center justify-between py-2 text-xs">
                          <div className="min-w-0 pr-2">
                            <p className="truncate font-semibold text-zinc-800 dark:text-zinc-200">
                              {item.settlement.description}
                            </p>
                            <p className="text-zinc-500">
                              {item.settlement.direction === 'receivable' ? 'A receber' : 'A pagar'} •{' '}
                              Original {formatCurrency(item.settlement.originalAmount)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold tabular-nums">
                              {item.isSettled ? 'Quitado' : formatCurrency(item.remainingAmount)}
                            </span>
                            {!item.isSettled ? (
                              <button
                                type="button"
                                onClick={() => openPayModal(item.settlement, item.remainingAmount)}
                                className="rounded-lg bg-[#064E3B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#047857] cursor-pointer"
                              >
                                Abater
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className={`${CARD_CLASS} p-10 text-center`}>
          <Handshake className="mx-auto h-8 w-8 text-zinc-400 mb-2" />
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Nenhum acerto ou empréstimo cadastrado
          </p>
          <p className="mt-1 text-xs text-zinc-500 mb-4">
            Registre valores emprestados a familiares/amigos ou acertos antigos para acompanhar abatimentos parciais.
          </p>
          <button type="button" onClick={() => openNewModal('receivable')} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" /> Registrar Primeiro Acerto
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const isReceivable = item.settlement.direction === 'receivable';
            const initials = item.settlement.personName
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <div
                key={item.settlement.id}
                className={`${CARD_CLASS} overflow-hidden flex flex-col justify-between transition hover:border-emerald-700/40 hover:shadow-md`}
              >
                <div
                  className={cn(
                    'h-1.5 w-full',
                    item.isSettled
                      ? 'bg-emerald-500'
                      : isReceivable
                      ? 'bg-[#064E3B]'
                      : 'bg-amber-500'
                  )}
                />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white font-extrabold text-sm shadow-xs',
                          isReceivable ? 'bg-[#064E3B]' : 'bg-amber-600'
                        )}
                      >
                        {initials || <User className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                              isReceivable
                                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            )}
                          >
                            {isReceivable ? 'A Receber' : 'A Pagar'}
                          </span>
                          {item.isSettled ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Quitado
                            </span>
                          ) : null}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-zinc-950 dark:text-white truncate">
                          {item.settlement.personName}
                        </h3>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          {item.settlement.description}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Excluir o acerto com "${item.settlement.personName}"?`)) {
                          deleteSettlement(item.settlement.id);
                        }
                      }}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer shrink-0"
                      title="Excluir registro"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Números + Barra de progresso */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 dark:bg-[#0b0e0d] p-3 border border-zinc-100 dark:border-zinc-800/70">
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">Original</span>
                      <span className="text-xs font-bold tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCurrency(item.settlement.originalAmount)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">
                        {isReceivable ? 'Recebido' : 'Pago'}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.paidAmount)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-zinc-400 block">Restante</span>
                      <span className="text-sm font-extrabold tabular-nums text-zinc-950 dark:text-white">
                        {formatCurrency(item.remainingAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-500">
                      <span>Progresso de quitação</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {item.progressPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#064E3B] to-[#10B981] transition-all"
                        style={{ width: `${item.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Histórico de pagamentos parciais */}
                  {item.linkedTransactions.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500">
                        <History className="h-3 w-3" /> Pagamentos registrados no fluxo de caixa:
                      </p>
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {item.linkedTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between text-xs rounded-lg bg-zinc-50/80 dark:bg-zinc-900/60 px-2.5 py-1.5"
                          >
                            <span className="text-zinc-600 dark:text-zinc-400">
                              {formatDateBR(tx.date)} •{' '}
                              {tx.accountId ? accountMap.get(tx.accountId) : 'Conta'}{' '}
                              {tx.status === 'pending' ? '(Pendente)' : ''}
                            </span>
                            <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(tx.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                {!item.isSettled ? (
                  <button
                    type="button"
                    onClick={() => openPayModal(item.settlement, item.remainingAmount)}
                    className={`${BTN_PRIMARY} w-full`}
                  >
                    {isReceivable
                      ? 'Registrar Recebimento Parcial / Total'
                      : 'Registrar Pagamento Parcial / Total'}
                  </button>
                ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Novo Acerto / Empréstimo */}
      {newOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                Novo Acerto / Empréstimo
              </h3>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleCreateSettlement} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-100 dark:bg-[#0b0e0d] p-1">
                <button
                  type="button"
                  onClick={() => setDirection('receivable')}
                  className={cn(
                    'rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
                    direction === 'receivable'
                      ? 'bg-[#064E3B] text-white'
                      : 'text-zinc-500'
                  )}
                >
                  A Receber (Emprestei)
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('payable')}
                  className={cn(
                    'rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
                    direction === 'payable'
                      ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                      : 'text-zinc-500'
                  )}
                >
                  A Pagar (Devo)
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Pessoa (Familiar / Amigo / Terceiro) *
                </label>
                <input
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Ex: Carlos (Irmão), Maria, Tio Marcos..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Motivo / Descrição *
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Empréstimo carro, Saldo antigo casa..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Valor Total (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={originalAmount}
                    onChange={(e) => setOriginalAmount(e.target.value)}
                    placeholder="0,00"
                    className={`${INPUT_CLASS} font-mono font-bold`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Data de Origem *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={createInitialCashFlow}
                  onChange={(e) => setCreateInitialCashFlow(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#064E3B]"
                />
                <span className="text-zinc-700 dark:text-zinc-300">
                  Movimentar o caixa agora?{' '}
                  <span className="block text-[11px] text-zinc-500">
                    Deixe desmarcado se for um crédito/débito antigo que você está apenas cadastrando.
                  </span>
                </span>
              </label>

              {createInitialCashFlow ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Conta envolvida
                  </label>
                  <select
                    value={initialAccountId}
                    onChange={(e) => setInitialAccountId(e.target.value)}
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
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Combinado de pagamento..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setNewOpen(false)} className={BTN_SECONDARY}>
                  Cancelar
                </button>
                <button type="submit" className={BTN_PRIMARY}>
                  Salvar Registro
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Registrar Pagamento / Recebimento Parcial */}
      {payingItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                  {payingItem.settlement.direction === 'receivable'
                    ? 'Registrar Recebimento'
                    : 'Registrar Pagamento'}
                </h3>
                <p className="text-xs text-zinc-500">
                  {payingItem.settlement.personName} • Restante:{' '}
                  {formatCurrency(payingItem.remaining)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingItem(null)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Valor Abatido (R$) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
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
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {payingItem.settlement.direction === 'receivable'
                      ? 'Conta de Destino *'
                      : 'Conta de Origem *'}
                  </label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {activeAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Forma
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className={SELECT_CLASS}
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPayStatus('paid')}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-semibold cursor-pointer',
                    payStatus === 'paid'
                      ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-emerald-500 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  )}
                >
                  Já Efetivado
                </button>
                <button
                  type="button"
                  onClick={() => setPayStatus('pending')}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-semibold cursor-pointer',
                    payStatus === 'pending'
                      ? 'border-amber-600 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  )}
                >
                  Agendado / Pendente
                </button>
              </div>

              <p className="rounded-xl bg-emerald-950/5 dark:bg-emerald-950/30 p-3 text-[11px] text-emerald-900 dark:text-emerald-300">
                Este valor será lançado automaticamente no <strong>Fluxo de Caixa</strong> e abaterá o saldo restante de{' '}
                <strong>{payingItem.settlement.personName}</strong>.
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayingItem(null)}
                  className={BTN_SECONDARY}
                >
                  Cancelar
                </button>
                <button type="submit" className={BTN_PRIMARY}>
                  Confirmar Abatimento
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
