import * as XLSX from 'xlsx';
import {
  Account,
  AppSettings,
  FinanceBackupPayload,
  MonthlyAccountSummary,
  MonthlyKPIs,
  MonthlyReserveSummary,
  Reserve,
  SettlementSummary,
  Transaction,
} from '@/types/finance';
import { formatDateBR, formatYearMonthLabel, generateId, parseCurrencyInput } from './format';

const TX_TYPE_LABELS: Record<Transaction['type'], string> = {
  income: 'Entrada',
  expense: 'Saída',
  transfer: 'Transferência',
  reserve_deposit: 'Aporte em Reserva',
  reserve_withdraw: 'Resgate de Reserva',
  reserve_yield: 'Rendimento de Reserva',
};

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMonthlyExcel(params: {
  yearMonth: string;
  kpis: MonthlyKPIs;
  accountSummaries: MonthlyAccountSummary[];
  reserveSummaries: MonthlyReserveSummary[];
  transactions: Transaction[];
  settlementSummaries: SettlementSummary[];
  accounts: Account[];
  reserves: Reserve[];
}): void {
  const {
    yearMonth,
    kpis,
    accountSummaries,
    reserveSummaries,
    transactions,
    settlementSummaries,
    accounts,
    reserves,
  } = params;

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const reserveMap = new Map(reserves.map((r) => [r.id, r.name]));

  const wb = XLSX.utils.book_new();

  // Aba 1: Resumo & Contas
  const resumoRows = [
    ['RELATÓRIO MENSAL DE FLUXO DE CAIXA', formatYearMonthLabel(yearMonth)],
    [],
    ['INDICADORES DO MÊS (KPIs)', 'Valor (R$)'],
    ['Receita Real Efetivada', kpis.realIncomePaid],
    ['Receita Real Pendente', kpis.realIncomePending],
    ['Receita Real Total', kpis.realIncomeTotal],
    ['Despesa Real Efetivada', kpis.realExpensePaid],
    ['Despesa Real Pendente', kpis.realExpensePending],
    ['Despesa Real Total', kpis.realExpenseTotal],
    ['Balanço Mensal Efetivado', kpis.monthlyBalancePaid],
    ['Saldo Consolidado em Contas', kpis.totalAccountsBalance],
    ['Saldo Consolidado em Reservas', kpis.totalReservesBalance],
    ['Patrimônio Total (Contas + Reservas)', kpis.netWorth],
    [],
    ['CONTA / CARTEIRA', 'Saldo Anterior', 'Entradas Mês', 'Saídas Mês', 'Saldo Atualizado', 'Saldo Previsto'],
    ...accountSummaries.map((s) => [
      s.account.name,
      s.previousBalance,
      s.monthInflows,
      s.monthOutflows,
      s.currentBalance,
      s.projectedBalance,
    ]),
    [
      'TOTAL GERAL CONTAS',
      kpis.totalAccountsPrevious,
      accountSummaries.reduce((sum, s) => sum + s.monthInflows, 0),
      accountSummaries.reduce((sum, s) => sum + s.monthOutflows, 0),
      kpis.totalAccountsBalance,
      kpis.totalAccountsProjected,
    ],
  ];
  const wsResumo = XLSX.utils.aoa_to_sheet(resumoRows);
  wsResumo['!cols'] = [
    { wch: 32 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo e Contas');

  // Aba 2: Lançamentos do Mês
  const txRows = transactions
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((tx) => ({
      Data: formatDateBR(tx.date),
      Tipo: TX_TYPE_LABELS[tx.type],
      Descrição: tx.description,
      Categoria: tx.category || '-',
      'Conta Origem / Principal': tx.accountId ? accountMap.get(tx.accountId) ?? tx.accountId : '-',
      'Conta Destino / Reserva': tx.toAccountId
        ? accountMap.get(tx.toAccountId) ?? tx.toAccountId
        : tx.reserveId
        ? reserveMap.get(tx.reserveId) ?? tx.reserveId
        : '-',
      'Forma Pagamento': tx.paymentMethod || '-',
      Parcela: tx.installment || '-',
      Status: tx.status === 'paid' ? (tx.type === 'income' ? 'Recebido' : 'Pago') : 'Pendente',
      'Valor (R$)': tx.amount,
    }));

  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0
      ? txRows
      : [{ Aviso: 'Nenhum lançamento registrado nesta competência.' }]
  );
  wsTx['!cols'] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 32 },
    { wch: 26 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTx, 'Lançamentos');

  // Aba 3: Reservas & Cofrinhos
  const reserveRows = reserveSummaries.map((r) => ({
    Reserva: r.reserve.name,
    Instituição: r.reserve.institution || '-',
    'Saldo Anterior': r.previousBalance,
    'Aportes Mês': r.monthDeposits,
    'Resgates Mês': r.monthWithdrawals,
    'Rendimentos Mês': r.monthYields,
    'Saldo Atualizado': r.currentBalance,
    Meta: r.reserve.goalAmount ?? '-',
  }));
  const wsRes = XLSX.utils.json_to_sheet(
    reserveRows.length > 0 ? reserveRows : [{ Aviso: 'Nenhuma reserva cadastrada.' }]
  );
  wsRes['!cols'] = [
    { wch: 26 },
    { wch: 22 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRes, 'Reservas');

  // Aba 4: Acertos & Empréstimos
  const setRows = settlementSummaries.map((s) => ({
    Pessoa: s.settlement.personName,
    Tipo: s.settlement.direction === 'receivable' ? 'A Receber' : 'A Pagar',
    Descrição: s.settlement.description,
    Data: formatDateBR(s.settlement.date),
    'Valor Original': s.settlement.originalAmount,
    'Valor Pago/Recebido': s.paidAmount,
    'Saldo Restante': s.remainingAmount,
    Situação: s.isSettled ? 'Quitado' : 'Em Aberto',
  }));
  const wsSet = XLSX.utils.json_to_sheet(
    setRows.length > 0 ? setRows : [{ Aviso: 'Nenhum acerto ou empréstimo cadastrado.' }]
  );
  wsSet['!cols'] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 32 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSet, 'Acertos e Empréstimos');

  XLSX.writeFile(wb, `fluxo-caixa-${yearMonth}.xlsx`);
}

export function exportMonthlyCSV(params: {
  yearMonth: string;
  transactions: Transaction[];
  accounts: Account[];
  reserves: Reserve[];
}): void {
  const { yearMonth, transactions, accounts, reserves } = params;
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const reserveMap = new Map(reserves.map((r) => [r.id, r.name]));

  const headers = [
    'Data',
    'Tipo',
    'Descricao',
    'Categoria',
    'ContaOrigem',
    'ContaDestinoOuReserva',
    'FormaPagamento',
    'Parcela',
    'Status',
    'Valor',
  ];

  const escapeCsv = (val: string | number): string => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(';'),
    ...transactions
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((tx) =>
        [
          tx.date,
          TX_TYPE_LABELS[tx.type],
          tx.description,
          tx.category || '',
          tx.accountId ? accountMap.get(tx.accountId) ?? '' : '',
          tx.toAccountId
            ? accountMap.get(tx.toAccountId) ?? ''
            : tx.reserveId
            ? reserveMap.get(tx.reserveId) ?? ''
            : '',
          tx.paymentMethod || '',
          tx.installment || '',
          tx.status === 'paid' ? 'Efetivado' : 'Pendente',
          tx.amount.toFixed(2).replace('.', ','),
        ]
          .map(escapeCsv)
          .join(';')
      ),
  ];

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `lancamentos-${yearMonth}.csv`);
}

export function exportBackupJSON(payload: Omit<FinanceBackupPayload, 'version' | 'exportedAt'>): void {
  const full: FinanceBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  downloadBlob(blob, `verdecaixa-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

/**
 * Importa lançamentos de um CSV (separador ; ou ,) tentando mapear contas existentes pelo nome.
 */
export function parseImportedCSV(
  csvText: string,
  accounts: Account[]
): { transactions: Transaction[]; skipped: number } {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return { transactions: [], skipped: 0 };

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { transactions: [], skipped: 0 };

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const accountByLower = new Map(accounts.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const fallbackAccountId = accounts[0]?.id ?? null;

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const now = new Date().toISOString();
  const imported: Transaction[] = [];
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    if (cols.length < 4) {
      skipped++;
      continue;
    }

    const [
      rawDate,
      rawType,
      rawDesc,
      rawCat,
      rawOrigin,
      rawDest,
      rawPayMethod,
      rawInstallment,
      rawStatus,
      rawAmount,
    ] = cols;

    // Normaliza data YYYY-MM-DD ou DD/MM/YYYY
    let isoDate = rawDate;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(rawDate)) {
      const [d, m, y] = rawDate.split('/');
      isoDate = `${y}-${m}-${d}`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      skipped++;
      continue;
    }

    const amount = Math.abs(parseCurrencyInput(rawAmount ?? cols[cols.length - 1]));
    if (!amount || amount <= 0) {
      skipped++;
      continue;
    }

    const lowerType = (rawType || '').toLowerCase();
    let type: Transaction['type'] = 'expense';
    if (lowerType.includes('entrada') || lowerType === 'income') type = 'income';
    else if (lowerType.includes('transfer')) type = 'transfer';

    const accountId =
      accountByLower.get((rawOrigin || '').toLowerCase()) ?? fallbackAccountId;
    const toAccountId =
      type === 'transfer'
        ? accountByLower.get((rawDest || '').toLowerCase()) ?? null
        : null;

    const lowerStatus = (rawStatus || '').toLowerCase();
    const status: Transaction['status'] =
      lowerStatus.includes('pend') ? 'pending' : 'paid';

    imported.push({
      id: generateId('tx'),
      type,
      description: rawDesc || 'Lançamento importado',
      category: rawCat || (type === 'income' ? 'Outros' : 'Outros'),
      date: isoDate,
      amount,
      status,
      accountId,
      toAccountId,
      reserveId: null,
      paymentMethod: (rawPayMethod as Transaction['paymentMethod']) || 'PIX',
      installment: rawInstallment || null,
      installmentGroupId: null,
      settlementId: null,
      notes: 'Importado via CSV',
      createdAt: now,
      updatedAt: now,
    });
  }

  return { transactions: imported, skipped };
}

export function validateBackupJSON(raw: string): FinanceBackupPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<FinanceBackupPayload>;
    if (
      !parsed ||
      !Array.isArray(parsed.accounts) ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.reserves) ||
      !Array.isArray(parsed.settlements)
    ) {
      return null;
    }
    return {
      version: 1,
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      accounts: parsed.accounts,
      transactions: parsed.transactions,
      reserves: parsed.reserves,
      settlements: parsed.settlements,
      settings:
        (parsed.settings as AppSettings) ?? {
          householdName: 'Fluxo Familiar',
          customIncomeCategories: [],
          customExpenseCategories: [],
          initialized: true,
          updatedAt: new Date().toISOString(),
        },
    };
  } catch {
    return null;
  }
}
