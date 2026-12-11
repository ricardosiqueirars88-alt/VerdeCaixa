import {
  Account,
  CategoryBreakdownItem,
  MonthlyAccountSummary,
  MonthlyKPIs,
  MonthlyReserveSummary,
  MonthlyTrendItem,
  PersonSettlementGroup,
  Reserve,
  Settlement,
  SettlementSummary,
  Transaction,
} from '@/types/finance';
import { CHART_PALETTE } from './constants';
import { formatYearMonthShort, roundMoney, shiftYearMonth } from './format';

/**
 * Retorna os limites ISO do mês (YYYY-MM-01 até YYYY-MM-31).
 */
export function getMonthBounds(yearMonth: string): { start: string; end: string } {
  const [yStr, mStr] = yearMonth.split('-');
  const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
  return {
    start: `${yearMonth}-01`,
    end: `${yearMonth}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * Calcula o impacto líquido de uma transação em uma conta específica.
 */
function getAccountDeltaForTx(tx: Transaction, accountId: string): number {
  switch (tx.type) {
    case 'income':
    case 'reserve_withdraw':
      return tx.accountId === accountId ? tx.amount : 0;
    case 'expense':
    case 'reserve_deposit':
      return tx.accountId === accountId ? -tx.amount : 0;
    case 'transfer': {
      let delta = 0;
      if (tx.accountId === accountId) delta -= tx.amount;
      if (tx.toAccountId === accountId) delta += tx.amount;
      return delta;
    }
    case 'reserve_yield':
    default:
      return 0;
  }
}

/**
 * Calcula o resumo mensal de todas as contas com carry-over automático:
 * Saldo Inicial do Mês = Saldo Inicial Base + soma líquida das movimentações efetivadas antes do mês.
 * Saldo Atualizado = Saldo Inicial + Entradas no Mês - Saídas no Mês.
 */
export function calculateMonthlyAccountSummaries(
  accounts: Account[],
  transactions: Transaction[],
  yearMonth: string
): MonthlyAccountSummary[] {
  const { start, end } = getMonthBounds(yearMonth);
  const sortedAccounts = [...accounts].sort((a, b) => a.order - b.order);

  return sortedAccounts.map((account) => {
    let previousBalance = account.initialBalance;
    let monthInflows = 0;
    let monthOutflows = 0;
    let pendingInflows = 0;
    let pendingOutflows = 0;

    for (const tx of transactions) {
      const delta = getAccountDeltaForTx(tx, account.id);
      if (delta === 0) continue;

      if (tx.date < start) {
        // Apenas movimentações efetivadas (paid) transportam o fechamento para o saldo inicial do mês seguinte
        if (tx.status === 'paid') {
          previousBalance += delta;
        }
      } else if (tx.date >= start && tx.date <= end) {
        if (tx.status === 'paid') {
          if (delta > 0) monthInflows += delta;
          else monthOutflows += Math.abs(delta);
        } else {
          if (delta > 0) pendingInflows += delta;
          else pendingOutflows += Math.abs(delta);
        }
      }
    }

    const roundedPrev = roundMoney(previousBalance);
    const roundedIn = roundMoney(monthInflows);
    const roundedOut = roundMoney(monthOutflows);
    const currentBalance = roundMoney(roundedPrev + roundedIn - roundedOut);
    const projectedBalance = roundMoney(currentBalance + pendingInflows - pendingOutflows);

    return {
      account,
      previousBalance: roundedPrev,
      monthInflows: roundedIn,
      monthOutflows: roundedOut,
      currentBalance,
      pendingInflows: roundMoney(pendingInflows),
      pendingOutflows: roundMoney(pendingOutflows),
      projectedBalance,
    };
  });
}

/**
 * Calcula o resumo de todas as Reservas / Cofrinhos / Investimentos até o mês selecionado.
 */
export function calculateMonthlyReserveSummaries(
  reserves: Reserve[],
  transactions: Transaction[],
  yearMonth: string
): MonthlyReserveSummary[] {
  const { start, end } = getMonthBounds(yearMonth);

  return reserves.map((reserve) => {
    let previousBalance = reserve.initialBalance;
    let monthDeposits = 0;
    let monthWithdrawals = 0;
    let monthYields = 0;
    let totalDeposits = 0;
    let totalWithdrawals = 0;
    let totalYields = 0;

    for (const tx of transactions) {
      if (tx.reserveId !== reserve.id || tx.status !== 'paid') continue;

      if (tx.date <= end) {
        if (tx.type === 'reserve_deposit') totalDeposits += tx.amount;
        if (tx.type === 'reserve_withdraw') totalWithdrawals += tx.amount;
        if (tx.type === 'reserve_yield') totalYields += tx.amount;
      }

      if (tx.date < start) {
        if (tx.type === 'reserve_deposit' || tx.type === 'reserve_yield') {
          previousBalance += tx.amount;
        } else if (tx.type === 'reserve_withdraw') {
          previousBalance -= tx.amount;
        }
      } else if (tx.date >= start && tx.date <= end) {
        if (tx.type === 'reserve_deposit') monthDeposits += tx.amount;
        else if (tx.type === 'reserve_withdraw') monthWithdrawals += tx.amount;
        else if (tx.type === 'reserve_yield') monthYields += tx.amount;
      }
    }

    const prevRounded = roundMoney(previousBalance);
    const currentBalance = roundMoney(
      prevRounded + monthDeposits + monthYields - monthWithdrawals
    );
    const goalProgress =
      reserve.goalAmount && reserve.goalAmount > 0
        ? Math.min(100, Math.round((currentBalance / reserve.goalAmount) * 100))
        : null;

    return {
      reserve,
      previousBalance: prevRounded,
      monthDeposits: roundMoney(monthDeposits),
      monthWithdrawals: roundMoney(monthWithdrawals),
      monthYields: roundMoney(monthYields),
      currentBalance,
      totalDeposits: roundMoney(totalDeposits),
      totalWithdrawals: roundMoney(totalWithdrawals),
      totalYields: roundMoney(totalYields),
      goalProgress,
    };
  });
}

/**
 * Calcula todos os KPIs reais do mês:
 * - Receita Real exclui transferências e resgates de reserva.
 * - Despesa Real exclui transferências e aportes em reserva.
 */
export function calculateMonthlyKPIs(
  accountSummaries: MonthlyAccountSummary[],
  reserveSummaries: MonthlyReserveSummary[],
  transactions: Transaction[],
  yearMonth: string
): MonthlyKPIs {
  const { start, end } = getMonthBounds(yearMonth);

  let realIncomePaid = 0;
  let realIncomePending = 0;
  let realExpensePaid = 0;
  let realExpensePending = 0;
  let totalMonthTransfers = 0;
  let totalMonthReserveDeposits = 0;
  let totalMonthReserveWithdrawals = 0;
  let totalMonthReserveYields = 0;

  for (const tx of transactions) {
    if (tx.date < start || tx.date > end) continue;

    switch (tx.type) {
      case 'income':
        if (tx.status === 'paid') realIncomePaid += tx.amount;
        else realIncomePending += tx.amount;
        break;
      case 'expense':
        if (tx.status === 'paid') realExpensePaid += tx.amount;
        else realExpensePending += tx.amount;
        break;
      case 'transfer':
        if (tx.status === 'paid') totalMonthTransfers += tx.amount;
        break;
      case 'reserve_deposit':
        if (tx.status === 'paid') totalMonthReserveDeposits += tx.amount;
        break;
      case 'reserve_withdraw':
        if (tx.status === 'paid') totalMonthReserveWithdrawals += tx.amount;
        break;
      case 'reserve_yield':
        if (tx.status === 'paid') totalMonthReserveYields += tx.amount;
        break;
    }
  }

  const activeAccountSummaries = accountSummaries.filter((s) => s.account.active);
  const totalAccountsPrevious = roundMoney(
    activeAccountSummaries.reduce((acc, s) => acc + s.previousBalance, 0)
  );
  const totalAccountsBalance = roundMoney(
    activeAccountSummaries.reduce((acc, s) => acc + s.currentBalance, 0)
  );
  const totalAccountsProjected = roundMoney(
    activeAccountSummaries.reduce((acc, s) => acc + s.projectedBalance, 0)
  );
  const totalReservesBalance = roundMoney(
    reserveSummaries
      .filter((r) => r.reserve.active)
      .reduce((acc, r) => acc + r.currentBalance, 0)
  );

  const realIncomeTotal = roundMoney(realIncomePaid + realIncomePending);
  const realExpenseTotal = roundMoney(realExpensePaid + realExpensePending);
  const monthlyBalancePaid = roundMoney(realIncomePaid - realExpensePaid);
  const monthlyBalanceProjected = roundMoney(realIncomeTotal - realExpenseTotal);
  const savingsRate =
    realIncomePaid > 0 ? Math.round((monthlyBalancePaid / realIncomePaid) * 100) : 0;

  return {
    realIncomePaid: roundMoney(realIncomePaid),
    realIncomePending: roundMoney(realIncomePending),
    realIncomeTotal,
    realExpensePaid: roundMoney(realExpensePaid),
    realExpensePending: roundMoney(realExpensePending),
    realExpenseTotal,
    monthlyBalancePaid,
    monthlyBalanceProjected,
    totalAccountsPrevious,
    totalAccountsBalance,
    totalAccountsProjected,
    totalReservesBalance,
    totalMonthReserveDeposits: roundMoney(totalMonthReserveDeposits),
    totalMonthReserveWithdrawals: roundMoney(totalMonthReserveWithdrawals),
    totalMonthReserveYields: roundMoney(totalMonthReserveYields),
    totalMonthTransfers: roundMoney(totalMonthTransfers),
    netWorth: roundMoney(totalAccountsBalance + totalReservesBalance),
    savingsRate,
  };
}

/**
 * Agrupamento de receitas ou despesas reais por categoria no mês.
 */
export function calculateCategoryBreakdown(
  transactions: Transaction[],
  yearMonth: string,
  type: 'income' | 'expense',
  includePending = true
): CategoryBreakdownItem[] {
  const { start, end } = getMonthBounds(yearMonth);
  const map = new Map<string, { amount: number; count: number }>();

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    if (tx.date < start || tx.date > end) continue;
    if (!includePending && tx.status !== 'paid') continue;

    const key = tx.category?.trim() || 'Sem categoria';
    const current = map.get(key) ?? { amount: 0, count: 0 };
    current.amount += tx.amount;
    current.count += 1;
    map.set(key, current);
  }

  const total = Array.from(map.values()).reduce((sum, item) => sum + item.amount, 0);

  return Array.from(map.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([category, info], idx) => ({
      category,
      amount: roundMoney(info.amount),
      count: info.count,
      percentage: total > 0 ? Math.round((info.amount / total) * 1000) / 10 : 0,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }));
}

/**
 * Evolução mensal (últimos N meses até o mês selecionado) de Receita Real x Despesa Real.
 */
export function calculateMonthlyTrend(
  transactions: Transaction[],
  selectedYearMonth: string,
  monthsCount = 6
): MonthlyTrendItem[] {
  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    months.push(shiftYearMonth(selectedYearMonth, -i));
  }

  return months.map((ym) => {
    const { start, end } = getMonthBounds(ym);
    let income = 0;
    let expense = 0;

    for (const tx of transactions) {
      if (tx.date < start || tx.date > end) continue;
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') expense += tx.amount;
    }

    return {
      yearMonth: ym,
      label: formatYearMonthShort(ym),
      income: roundMoney(income),
      expense: roundMoney(expense),
      balance: roundMoney(income - expense),
    };
  });
}

/**
 * Calcula saldo atualizado de cada acerto/empréstimo com base nos pagamentos parciais
 * registrados no fluxo de caixa (vinculados por settlementId).
 */
export function calculateSettlementSummaries(
  settlements: Settlement[],
  transactions: Transaction[]
): {
  items: SettlementSummary[];
  byPerson: PersonSettlementGroup[];
  totalReceivableRemaining: number;
  totalPayableRemaining: number;
  netThirdPartyBalance: number;
} {
  const txBySettlement = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (!tx.settlementId) continue;
    const list = txBySettlement.get(tx.settlementId) ?? [];
    list.push(tx);
    txBySettlement.set(tx.settlementId, list);
  }

  const items: SettlementSummary[] = settlements
    .filter((s) => !s.archived)
    .map((settlement) => {
      const linked = (txBySettlement.get(settlement.id) ?? []).sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      let paidAmount = 0;
      let pendingAmount = 0;

      for (const tx of linked) {
        // Para receivable (a receber), abatemos com 'income'. Para payable (a pagar), abatemos com 'expense'.
        const countsAsRepayment =
          (settlement.direction === 'receivable' && tx.type === 'income') ||
          (settlement.direction === 'payable' && tx.type === 'expense');

        if (!countsAsRepayment) continue;

        if (tx.status === 'paid') paidAmount += tx.amount;
        else pendingAmount += tx.amount;
      }

      const paidRounded = roundMoney(paidAmount);
      const pendingRounded = roundMoney(pendingAmount);
      const remainingAmount = Math.max(0, roundMoney(settlement.originalAmount - paidRounded));
      const progressPercent =
        settlement.originalAmount > 0
          ? Math.min(100, Math.round((paidRounded / settlement.originalAmount) * 100))
          : 100;

      return {
        settlement,
        paidAmount: paidRounded,
        pendingAmount: pendingRounded,
        remainingAmount,
        progressPercent,
        isSettled: remainingAmount <= 0.01,
        linkedTransactions: linked,
      };
    })
    .sort((a, b) => {
      if (a.isSettled !== b.isSettled) return a.isSettled ? 1 : -1;
      return b.settlement.date.localeCompare(a.settlement.date);
    });

  const personMap = new Map<string, PersonSettlementGroup>();
  let totalReceivableRemaining = 0;
  let totalPayableRemaining = 0;

  for (const item of items) {
    const key = item.settlement.personName.trim();
    const existing = personMap.get(key) ?? {
      personName: key,
      receivableRemaining: 0,
      payableRemaining: 0,
      netBalance: 0,
      items: [],
    };

    if (item.settlement.direction === 'receivable') {
      existing.receivableRemaining = roundMoney(
        existing.receivableRemaining + item.remainingAmount
      );
      totalReceivableRemaining += item.remainingAmount;
    } else {
      existing.payableRemaining = roundMoney(existing.payableRemaining + item.remainingAmount);
      totalPayableRemaining += item.remainingAmount;
    }

    existing.netBalance = roundMoney(existing.receivableRemaining - existing.payableRemaining);
    existing.items.push(item);
    personMap.set(key, existing);
  }

  const byPerson = Array.from(personMap.values()).sort(
    (a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance)
  );

  return {
    items,
    byPerson,
    totalReceivableRemaining: roundMoney(totalReceivableRemaining),
    totalPayableRemaining: roundMoney(totalPayableRemaining),
    netThirdPartyBalance: roundMoney(totalReceivableRemaining - totalPayableRemaining),
  };
}
