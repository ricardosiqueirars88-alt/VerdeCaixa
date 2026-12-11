'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  X,
} from 'lucide-react';
import { PaymentMethod, Transaction, TransactionStatus } from '@/types/finance';
import { useFinance } from '@/context/FinanceContext';
import { PAYMENT_METHODS } from '@/lib/constants';
import { getTodayISO, parseCurrencyInput } from '@/lib/format';
import { BTN_PRIMARY, cn, INPUT_CLASS, SELECT_CLASS } from './ui';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: 'income' | 'expense' | 'transfer';
}

export function TransactionModal({
  open,
  onClose,
  editing,
  defaultType = 'expense',
}: TransactionModalProps) {
  const {
    accounts,
    settlementsData,
    allIncomeCategories,
    allExpenseCategories,
    selectedYearMonth,
    saveTransaction,
    addCustomCategory,
  } = useFinance();

  const activeAccounts = accounts.filter((a) => a.active);
  const openSettlements = settlementsData.items.filter((s) => !s.isSettled);

  const [txType, setTxType] = useState<'income' | 'expense' | 'transfer'>(defaultType);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [date, setDate] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [installment, setInstallment] = useState('');
  const [generateRemaining, setGenerateRemaining] = useState(false);
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [settlementId, setSettlementId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setError(null);
      setShowNewCategory(false);
      setNewCategoryName('');

      const firstAcc = activeAccounts[0]?.id ?? '';
      const secondAcc = activeAccounts[1]?.id ?? firstAcc;

      if (editing && (editing.type === 'income' || editing.type === 'expense' || editing.type === 'transfer')) {
        setTxType(editing.type);
        setDescription(editing.description);
        setCategory(editing.category);
        setDate(editing.date);
        setAmountRaw(editing.amount.toFixed(2).replace('.', ','));
        setAccountId(editing.accountId ?? firstAcc);
        setToAccountId(editing.toAccountId ?? secondAcc);
        setPaymentMethod(editing.paymentMethod ?? 'PIX');
        setInstallment(editing.installment ?? '');
        setGenerateRemaining(false);
        setStatus(editing.status);
        setSettlementId(editing.settlementId ?? '');
        setNotes(editing.notes ?? '');
      } else {
        const initialType = defaultType;
        setTxType(initialType);
        setDescription('');
        setCategory(
          initialType === 'income'
            ? allIncomeCategories[0] ?? 'Salário'
            : initialType === 'expense'
            ? allExpenseCategories[0] ?? 'Moradia / Aluguel'
            : 'Transferência entre Contas'
        );
        const today = getTodayISO();
        setDate(today.startsWith(selectedYearMonth) ? today : `${selectedYearMonth}-05`);
        setAmountRaw('');
        setAccountId(firstAcc);
        setToAccountId(secondAcc);
        setPaymentMethod('PIX');
        setInstallment('');
        setGenerateRemaining(false);
        setStatus('paid');
        setSettlementId('');
        setNotes('');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultType]);

  if (!open) return null;

  const categories = txType === 'income' ? allIncomeCategories : allExpenseCategories;

  const handleSwitchType = (next: 'income' | 'expense' | 'transfer') => {
    setTxType(next);
    setError(null);
    setSettlementId('');
    if (next === 'income') {
      setCategory(allIncomeCategories[0] ?? 'Salário');
    } else if (next === 'expense') {
      setCategory(allExpenseCategories[0] ?? 'Moradia / Aluguel');
    } else {
      setCategory('Transferência entre Contas');
      if (accountId === toAccountId && activeAccounts.length > 1) {
        const other = activeAccounts.find((a) => a.id !== accountId);
        if (other) setToAccountId(other.id);
      }
    }
  };

  const handleAddCategory = async () => {
    const clean = newCategoryName.trim();
    if (!clean || txType === 'transfer') return;
    await addCustomCategory(txType, clean);
    setCategory(clean);
    setNewCategoryName('');
    setShowNewCategory(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amount = parseCurrencyInput(amountRaw);
    if (!amount || amount <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }

    if (!accountId) {
      setError('Selecione uma conta.');
      return;
    }

    if (txType === 'transfer') {
      if (!toAccountId) {
        setError('Selecione a conta de destino.');
        return;
      }
      if (accountId === toAccountId) {
        setError('A conta de origem e a conta de destino devem ser diferentes.');
        return;
      }
    }

    const originName = activeAccounts.find((a) => a.id === accountId)?.name ?? 'Origem';
    const destName = activeAccounts.find((a) => a.id === toAccountId)?.name ?? 'Destino';
    const finalDescription =
      description.trim() ||
      (txType === 'transfer' ? `Transferência ${originName} → ${destName}` : '');

    if (!finalDescription) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }

    setSaving(true);
    try {
      await saveTransaction({
        id: editing?.id,
        type: txType,
        description: finalDescription,
        category: txType === 'transfer' ? 'Transferência entre Contas' : category,
        date,
        amount,
        status,
        accountId,
        toAccountId: txType === 'transfer' ? toAccountId : null,
        paymentMethod: txType === 'income' ? paymentMethod || 'PIX' : paymentMethod,
        installment: txType === 'expense' && installment.trim() ? installment.trim() : null,
        generateRemainingInstallments: txType === 'expense' && generateRemaining,
        settlementId: settlementId || null,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  const installmentLooksValid = /^\d+\s*\/\s*\d+$/.test(installment.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
            {editing ? 'Editar Lançamento' : 'Novo Lançamento Rápido'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 Abas: Entrada, Saída, Transferência */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-100 dark:bg-[#0b0e0d] p-1 mb-5">
          <button
            type="button"
            disabled={Boolean(editing)}
            onClick={() => handleSwitchType('income')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
              txType === 'income'
                ? 'bg-[#064E3B] text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />
            Entrada
          </button>
          <button
            type="button"
            disabled={Boolean(editing)}
            onClick={() => handleSwitchType('expense')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
              txType === 'expense'
                ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Saída
          </button>
          <button
            type="button"
            disabled={Boolean(editing)}
            onClick={() => handleSwitchType('transfer')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer',
              txType === 'transfer'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Transferência
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Valor & Data */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Valor (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                placeholder="0,00"
                className={`${INPUT_CLASS} font-mono text-base font-bold`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Data *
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

          {/* Descrição */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Descrição {txType === 'transfer' ? '(opcional)' : '*'}
            </label>
            <input
              type="text"
              required={txType !== 'transfer'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                txType === 'income'
                  ? 'Ex: Salário, Consultoria, IPTV...'
                  : txType === 'expense'
                  ? 'Ex: Aluguel, Fatura Cartão, Mercado...'
                  : 'Ex: Transferência para pagar fatura'
              }
              className={INPUT_CLASS}
            />
          </div>

          {/* Contas */}
          {txType === 'transfer' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Conta de Origem *
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Conta de Destino *
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {txType === 'income' ? 'Conta de Destino *' : 'Conta de Origem *'}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {txType === 'income' ? 'Fonte / Categoria *' : 'Categoria *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCategory((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Nova
                  </button>
                </div>
                {showNewCategory ? (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Nome da categoria"
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      className="rounded-xl bg-[#064E3B] px-3 text-xs font-semibold text-white cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Forma de Pagamento, Parcela e Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Status
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatus('paid')}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-semibold transition cursor-pointer',
                    status === 'paid'
                      ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  )}
                >
                  {txType === 'income' ? 'Recebido' : txType === 'expense' ? 'Pago' : 'Efetivada'}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('pending')}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-semibold transition cursor-pointer',
                    status === 'pending'
                      ? 'border-amber-600 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  )}
                >
                  Pendente
                </button>
              </div>
            </div>

            {txType !== 'transfer' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Forma de Pagamento
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className={SELECT_CLASS}
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-end">
                <p className="rounded-xl bg-emerald-950/5 dark:bg-emerald-950/30 border border-emerald-800/15 px-3 py-2 text-[11px] leading-snug text-emerald-900 dark:text-emerald-300">
                  Transferências ajustam os saldos das duas contas <strong>sem inflar</strong>{' '}
                  receita ou despesa real do mês.
                </p>
              </div>
            )}
          </div>

          {/* Parcela (somente Saída) */}
          {txType === 'expense' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Parcela (opcional, ex: 1/12)
                </label>
                <input
                  type="text"
                  value={installment}
                  onChange={(e) => setInstallment(e.target.value)}
                  placeholder="Ex: 1/12"
                  className={INPUT_CLASS}
                />
              </div>
              {!editing && installmentLooksValid ? (
                <label className="flex items-center gap-2 pt-4 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateRemaining}
                    onChange={(e) => setGenerateRemaining(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#064E3B]"
                  />
                  Gerar parcelas seguintes automaticamente nos próximos meses
                </label>
              ) : null}
            </div>
          ) : null}

          {/* Vínculo opcional com Acertos & Empréstimos */}
          {txType !== 'transfer' && openSettlements.length > 0 ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Abater de Acerto / Empréstimo (opcional)
              </label>
              <select
                value={settlementId}
                onChange={(e) => setSettlementId(e.target.value)}
                className={SELECT_CLASS}
              >
                <option value="">Nenhum vínculo</option>
                {openSettlements
                  .filter((s) =>
                    txType === 'income'
                      ? s.settlement.direction === 'receivable'
                      : s.settlement.direction === 'payable'
                  )
                  .map((s) => (
                    <option key={s.settlement.id} value={s.settlement.id}>
                      {s.settlement.personName} — {s.settlement.description} (Resta R${' '}
                      {s.remainingAmount.toFixed(2).replace('.', ',')})
                    </option>
                  ))}
              </select>
            </div>
          ) : null}

          {/* Observações */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Observações (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes adicionais..."
              className={INPUT_CLASS}
            />
          </div>

          {error ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Confirmar Lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
