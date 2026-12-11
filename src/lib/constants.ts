import { Account, AppSettings, PaymentMethod, Reserve, Settlement, Transaction } from '@/types/finance';

export const FAMILY_HOUSEHOLD_ID = 'familia-principal';

export const AUTHORIZED_FAMILY_EMAILS: readonly string[] = [
  'ricardosiqueira.rs88@gmail.com',
  'anaclaudia.fuzita@gmail.com',
];

export function isAuthorizedFamilyEmail(email?: string | null): boolean {
  if (!email) return false;
  return AUTHORIZED_FAMILY_EMAILS.includes(email.trim().toLowerCase());
}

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
 * Retorna a estrutura inicial limpa (8 contas zeradas), sem dados pessoais no código-fonte.
 */
export function createDemoSeedData(currentYearMonth = '2026-12'): {
  accounts: Account[];
  transactions: Transaction[];
  reserves: Reserve[];
  settlements: Settlement[];
  settings: AppSettings;
} {
  return {
    accounts: createDefaultAccounts(`${currentYearMonth}-01`),
    transactions: [],
    reserves: [],
    settlements: [],
    settings: createDefaultSettings(),
  };
}
