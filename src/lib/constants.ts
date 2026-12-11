import { Account, AppSettings, PaymentMethod, Reserve, Settlement, Transaction } from '@/types/finance';

export const DEFAULT_INCOME_CATEGORIES: string[] = [
  'Salário',
  'Comissões',
  'Aluguel',
  'IPTV',
  'Personal / Consultoria',
  'Reembolsos',
  'Rendimentos',
  'Acerto / Empréstimo',
  'Freelance / Extra',
  'Outros',
];

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Moradia / Aluguel',
  'Contas Fixas (Água/Luz/Internet)',
  'Cartões de Crédito',
  'Consórcio',
  'Pensão',
  'Lazer / Racha',
  'Saúde / Bem-estar',
  'Parcelamentos',
  'Alimentação / Mercado',
  'Transporte / Combustível',
  'Educação',
  'Acerto / Empréstimo',
  'Outros',
];

export const PAYMENT_METHODS: Exclude<PaymentMethod, ''>[] = [
  'PIX',
  'Cartão',
  'Boleto',
  'Dinheiro',
  'Transferência',
];

// Paleta Verde Escuro, Preto, Cinza Grafite e Esmeralda
export const CHART_PALETTE = [
  '#064E3B',
  '#047857',
  '#10B981',
  '#18181B',
  '#3F3F46',
  '#065F46',
  '#34D399',
  '#52525B',
  '#059669',
  '#71717A',
  '#022C22',
  '#A1A1AA',
];

export const ACCOUNT_COLOR_OPTIONS = [
  { label: 'Verde Escuro', value: '#064E3B' },
  { label: 'Esmeralda', value: '#047857' },
  { label: 'Verde Vivo', value: '#10B981' },
  { label: 'Preto Ônix', value: '#18181B' },
  { label: 'Grafite', value: '#3F3F46' },
  { label: 'Floresta', value: '#14532D' },
  { label: 'Jade', value: '#0F766E' },
  { label: 'Chumbo', value: '#27272A' },
];

export function createDefaultAccounts(initialDate: string): Account[] {
  const now = new Date().toISOString();
  const base: Array<{
    id: string;
    name: string;
    type: Account['type'];
    color: string;
    initialBalance: number;
  }> = [
    { id: 'acc-picpay', name: 'PicPay', type: 'digital', color: '#059669', initialBalance: 0 },
    { id: 'acc-itau', name: 'Itaú', type: 'bank', color: '#064E3B', initialBalance: 0 },
    { id: 'acc-bradesco', name: 'Bradesco', type: 'bank', color: '#18181B', initialBalance: 0 },
    { id: 'acc-bradesco-ana', name: 'Bradesco Ana', type: 'bank', color: '#065F46', initialBalance: 0 },
    { id: 'acc-santander', name: 'Santander', type: 'bank', color: '#27272A', initialBalance: 0 },
    { id: 'acc-pagbank', name: 'PagBank', type: 'digital', color: '#047857', initialBalance: 0 },
    { id: 'acc-caixa', name: 'Caixa', type: 'bank', color: '#3F3F46', initialBalance: 0 },
    { id: 'acc-dinheiro', name: 'Dinheiro', type: 'cash', color: '#14532D', initialBalance: 0 },
  ];

  return base.map((item, idx) => ({
    ...item,
    initialDate,
    active: true,
    order: idx,
    createdAt: now,
    updatedAt: now,
  }));
}

export function createDefaultSettings(): AppSettings {
  return {
    householdName: 'Fluxo Familiar',
    customIncomeCategories: [],
    customExpenseCategories: [],
    initialized: true,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Gera dados iniciais realistas de demonstração para o mês atual e anterior,
 * permitindo validar imediatamente carry-over entre meses, transferências sem inflar KPIs,
 * reservas/cofrinhos e acertos/empréstimos com terceiros.
 */
export function createDemoSeedData(currentYearMonth: string): {
  accounts: Account[];
  transactions: Transaction[];
  reserves: Reserve[];
  settlements: Settlement[];
  settings: AppSettings;
} {
  const [yStr, mStr] = currentYearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);

  const prevDateObj = new Date(year, month - 2, 1);
  const prevYM = `${prevDateObj.getFullYear()}-${String(prevDateObj.getMonth() + 1).padStart(2, '0')}`;
  const initDate = `${prevYM}-01`;
  const now = new Date().toISOString();

  const accounts: Account[] = [
    { id: 'acc-picpay', name: 'PicPay', type: 'digital', color: '#059669', initialBalance: 850, initialDate: initDate, active: true, order: 0, createdAt: now, updatedAt: now },
    { id: 'acc-itau', name: 'Itaú', type: 'bank', color: '#064E3B', initialBalance: 3200, initialDate: initDate, active: true, order: 1, createdAt: now, updatedAt: now },
    { id: 'acc-bradesco', name: 'Bradesco', type: 'bank', color: '#18181B', initialBalance: 1450, initialDate: initDate, active: true, order: 2, createdAt: now, updatedAt: now },
    { id: 'acc-bradesco-ana', name: 'Bradesco Ana', type: 'bank', color: '#065F46', initialBalance: 1920, initialDate: initDate, active: true, order: 3, createdAt: now, updatedAt: now },
    { id: 'acc-santander', name: 'Santander', type: 'bank', color: '#27272A', initialBalance: 640, initialDate: initDate, active: true, order: 4, createdAt: now, updatedAt: now },
    { id: 'acc-pagbank', name: 'PagBank', type: 'digital', color: '#047857', initialBalance: 510, initialDate: initDate, active: true, order: 5, createdAt: now, updatedAt: now },
    { id: 'acc-caixa', name: 'Caixa', type: 'bank', color: '#3F3F46', initialBalance: 1100, initialDate: initDate, active: true, order: 6, createdAt: now, updatedAt: now },
    { id: 'acc-dinheiro', name: 'Dinheiro', type: 'cash', color: '#14532D', initialBalance: 380, initialDate: initDate, active: true, order: 7, createdAt: now, updatedAt: now },
  ];

  const reserves: Reserve[] = [
    {
      id: 'res-emergencia',
      name: 'Reserva de Emergência',
      institution: 'Itaú CDB Diário',
      type: 'emergency',
      initialBalance: 12500,
      goalAmount: 25000,
      color: '#064E3B',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'res-cofrinho-viagem',
      name: 'Cofrinho Férias Família',
      institution: 'PicPay Cofrinho',
      type: 'piggybank',
      initialBalance: 2400,
      goalAmount: 6000,
      color: '#047857',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'res-investimentos',
      name: 'Tesouro Selic / Renda Fixa',
      institution: 'PagBank',
      type: 'investment',
      initialBalance: 5800,
      goalAmount: 15000,
      color: '#18181B',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const settlements: Settlement[] = [
    {
      id: 'set-carlos',
      personName: 'Carlos (Irmão)',
      direction: 'receivable',
      description: 'Empréstimo para revisão do carro',
      originalAmount: 1200,
      date: `${prevYM}-12`,
      dueDate: `${currentYearMonth}-25`,
      notes: 'Combinado em 3 parcelas de R$ 400',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'set-fernanda',
      personName: 'Fernanda (Amiga)',
      direction: 'receivable',
      description: 'Racha churrasco + ingressos família',
      originalAmount: 350,
      date: `${currentYearMonth}-03`,
      dueDate: `${currentYearMonth}-20`,
      notes: 'PIX combinado após o 5º dia útil',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'set-marcos',
      personName: 'Tio Marcos',
      direction: 'payable',
      description: 'Acerto reforma portão (saldo antigo)',
      originalAmount: 900,
      date: `${prevYM}-05`,
      dueDate: null,
      notes: 'Pagando conforme sobra do mês',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const transactions: Transaction[] = [
    // --- Mês anterior (para demonstrar o transporte automático de saldo!) ---
    {
      id: 'tx-prev-1',
      type: 'income',
      description: 'Salário Mensal',
      category: 'Salário',
      date: `${prevYM}-05`,
      amount: 6400,
      status: 'paid',
      accountId: 'acc-itau',
      paymentMethod: 'Transferência',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-2',
      type: 'income',
      description: 'Salário Ana',
      category: 'Salário',
      date: `${prevYM}-05`,
      amount: 3800,
      status: 'paid',
      accountId: 'acc-bradesco-ana',
      paymentMethod: 'Transferência',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-3',
      type: 'expense',
      description: 'Aluguel Residencial',
      category: 'Moradia / Aluguel',
      date: `${prevYM}-10`,
      amount: 2100,
      status: 'paid',
      accountId: 'acc-itau',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-4',
      type: 'expense',
      description: 'Cartão Itaú + Bradesco',
      category: 'Cartões de Crédito',
      date: `${prevYM}-15`,
      amount: 2650,
      status: 'paid',
      accountId: 'acc-bradesco',
      paymentMethod: 'Boleto',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-5',
      type: 'expense',
      description: 'Supermercado do Mês',
      category: 'Alimentação / Mercado',
      date: `${prevYM}-18`,
      amount: 1480,
      status: 'paid',
      accountId: 'acc-bradesco-ana',
      paymentMethod: 'Cartão',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-6',
      type: 'income',
      description: 'Recebimento 1/3 Carlos (Carro)',
      category: 'Acerto / Empréstimo',
      date: `${prevYM}-25`,
      amount: 400,
      status: 'paid',
      accountId: 'acc-picpay',
      paymentMethod: 'PIX',
      settlementId: 'set-carlos',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-prev-7',
      type: 'expense',
      description: 'Pagamento parcial Tio Marcos',
      category: 'Acerto / Empréstimo',
      date: `${prevYM}-26`,
      amount: 300,
      status: 'paid',
      accountId: 'acc-caixa',
      paymentMethod: 'PIX',
      settlementId: 'set-marcos',
      createdAt: now,
      updatedAt: now,
    },

    // --- Mês atual ---
    {
      id: 'tx-cur-1',
      type: 'income',
      description: 'Salário Mensal',
      category: 'Salário',
      date: `${currentYearMonth}-05`,
      amount: 6500,
      status: 'paid',
      accountId: 'acc-itau',
      paymentMethod: 'Transferência',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-2',
      type: 'income',
      description: 'Salário Ana',
      category: 'Salário',
      date: `${currentYearMonth}-05`,
      amount: 3900,
      status: 'paid',
      accountId: 'acc-bradesco-ana',
      paymentMethod: 'Transferência',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-3',
      type: 'income',
      description: 'Consultoria / Personal',
      category: 'Personal / Consultoria',
      date: `${currentYearMonth}-08`,
      amount: 1350,
      status: 'paid',
      accountId: 'acc-picpay',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-4',
      type: 'income',
      description: 'Comissões de Vendas',
      category: 'Comissões',
      date: `${currentYearMonth}-18`,
      amount: 920,
      status: 'pending',
      accountId: 'acc-pagbank',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-5',
      type: 'income',
      description: 'Assinaturas IPTV Clientes',
      category: 'IPTV',
      date: `${currentYearMonth}-09`,
      amount: 480,
      status: 'paid',
      accountId: 'acc-picpay',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-6',
      type: 'expense',
      description: 'Aluguel + Condomínio',
      category: 'Moradia / Aluguel',
      date: `${currentYearMonth}-10`,
      amount: 2150,
      status: 'paid',
      accountId: 'acc-itau',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-7',
      type: 'expense',
      description: 'Energia, Água e Internet Fibra',
      category: 'Contas Fixas (Água/Luz/Internet)',
      date: `${currentYearMonth}-11`,
      amount: 585,
      status: 'paid',
      accountId: 'acc-caixa',
      paymentMethod: 'Boleto',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-8',
      type: 'expense',
      description: 'Fatura Cartão Bradesco',
      category: 'Cartões de Crédito',
      date: `${currentYearMonth}-15`,
      amount: 1840,
      status: 'paid',
      accountId: 'acc-bradesco',
      paymentMethod: 'Boleto',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-9',
      type: 'expense',
      description: 'Parcela Consórcio Auto',
      category: 'Consórcio',
      date: `${currentYearMonth}-16`,
      amount: 790,
      status: 'paid',
      accountId: 'acc-santander',
      paymentMethod: 'Boleto',
      installment: '14/60',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-10',
      type: 'expense',
      description: 'Compras Supermercado Quinzena',
      category: 'Alimentação / Mercado',
      date: `${currentYearMonth}-07`,
      amount: 960,
      status: 'paid',
      accountId: 'acc-bradesco-ana',
      paymentMethod: 'Cartão',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-11',
      type: 'expense',
      description: 'Academia e Plano de Saúde',
      category: 'Saúde / Bem-estar',
      date: `${currentYearMonth}-20`,
      amount: 620,
      status: 'pending',
      accountId: 'acc-itau',
      paymentMethod: 'Boleto',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tx-cur-12',
      type: 'expense',
      description: 'Racha Futebol + Lanche Domingo',
      category: 'Lazer / Racha',
      date: `${currentYearMonth}-06`,
      amount: 165,
      status: 'paid',
      accountId: 'acc-dinheiro',
      paymentMethod: 'Dinheiro',
      createdAt: now,
      updatedAt: now,
    },
    // Transferência entre contas (NÃO infla receita nem despesa real!)
    {
      id: 'tx-cur-13',
      type: 'transfer',
      description: 'Transferência Itaú → Bradesco',
      category: 'Transferência entre Contas',
      date: `${currentYearMonth}-12`,
      amount: 1000,
      status: 'paid',
      accountId: 'acc-itau',
      toAccountId: 'acc-bradesco',
      paymentMethod: 'PIX',
      createdAt: now,
      updatedAt: now,
    },
    // Aporte em Reserva (NÃO infla despesa real!)
    {
      id: 'tx-cur-14',
      type: 'reserve_deposit',
      description: 'Aporte mensal Reserva de Emergência',
      category: 'Aporte em Reserva',
      date: `${currentYearMonth}-10`,
      amount: 800,
      status: 'paid',
      accountId: 'acc-itau',
      reserveId: 'res-emergencia',
      paymentMethod: 'Transferência',
      createdAt: now,
      updatedAt: now,
    },
    // Rendimento de Reserva
    {
      id: 'tx-cur-15',
      type: 'reserve_yield',
      description: 'Rendimento CDB 100% CDI',
      category: 'Rendimentos',
      date: `${currentYearMonth}-10`,
      amount: 118.4,
      status: 'paid',
      reserveId: 'res-emergencia',
      createdAt: now,
      updatedAt: now,
    },
    // Pagamento parcial de empréstimo vinculado
    {
      id: 'tx-cur-16',
      type: 'income',
      description: 'Recebimento 2/3 Carlos (Carro)',
      category: 'Acerto / Empréstimo',
      date: `${currentYearMonth}-11`,
      amount: 400,
      status: 'paid',
      accountId: 'acc-picpay',
      paymentMethod: 'PIX',
      settlementId: 'set-carlos',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    accounts,
    transactions,
    reserves,
    settlements,
    settings: createDefaultSettings(),
  };
}
