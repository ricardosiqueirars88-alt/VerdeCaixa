export type AccountType = 'bank' | 'digital' | 'cash';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  color: string;
  initialBalance: number;
  initialDate: string; // YYYY-MM-DD
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'reserve_deposit'
  | 'reserve_withdraw'
  | 'reserve_yield';

export type TransactionStatus = 'paid' | 'pending';

export type PaymentMethod = 'PIX' | 'Cartão' | 'Boleto' | 'Dinheiro' | 'Transferência' | '';

export interface Transaction {
  id: string;
  type: TransactionType;
  description: string;
  category: string;
  date: string; // YYYY-MM-DD
  amount: number;
  status: TransactionStatus;
  accountId?: string | null; // Destino (income/reserve_withdraw) ou Origem (expense/transfer/reserve_deposit)
  toAccountId?: string | null; // Destino em transferências
  reserveId?: string | null; // Reserva alvo em reserve_*
  paymentMethod?: PaymentMethod | null;
  installment?: string | null; // Ex: "1/12"
  installmentGroupId?: string | null;
  settlementId?: string | null; // Vínculo com Acerto/Empréstimo
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReserveType = 'emergency' | 'piggybank' | 'investment' | 'other';

export interface Reserve {
  id: string;
  name: string;
  institution: string;
  type: ReserveType;
  initialBalance: number;
  goalAmount?: number | null;
  color: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SettlementDirection = 'receivable' | 'payable';

export interface Settlement {
  id: string;
  personName: string;
  direction: SettlementDirection;
  description: string;
  originalAmount: number;
  date: string; // YYYY-MM-DD
  dueDate?: string | null;
  notes?: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  householdName: string;
  customIncomeCategories: string[];
  customExpenseCategories: string[];
  initialized: boolean;
  updatedAt: string;
}

export interface MonthlyAccountSummary {
  account: Account;
  previousBalance: number;
  monthInflows: number;
  monthOutflows: number;
  currentBalance: number;
  pendingInflows: number;
  pendingOutflows: number;
  projectedBalance: number;
}

export interface MonthlyReserveSummary {
  reserve: Reserve;
  previousBalance: number;
  monthDeposits: number;
  monthWithdrawals: number;
  monthYields: number;
  currentBalance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  totalYields: number;
  goalProgress: number | null;
}

export interface MonthlyKPIs {
  realIncomePaid: number;
  realIncomePending: number;
  realIncomeTotal: number;
  realExpensePaid: number;
  realExpensePending: number;
  realExpenseTotal: number;
  monthlyBalancePaid: number;
  monthlyBalanceProjected: number;
  totalAccountsPrevious: number;
  totalAccountsBalance: number;
  totalAccountsProjected: number;
  totalReservesBalance: number;
  totalMonthReserveDeposits: number;
  totalMonthReserveWithdrawals: number;
  totalMonthReserveYields: number;
  totalMonthTransfers: number;
  netWorth: number;
  savingsRate: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  percentage: number;
  color: string;
}

export interface MonthlyTrendItem {
  yearMonth: string;
  label: string;
  income: number;
  expense: number;
  balance: number;
}

export interface SettlementSummary {
  settlement: Settlement;
  paidAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  progressPercent: number;
  isSettled: boolean;
  linkedTransactions: Transaction[];
}

export interface PersonSettlementGroup {
  personName: string;
  receivableRemaining: number;
  payableRemaining: number;
  netBalance: number; // positivo = pessoa me deve; negativo = eu devo à pessoa
  items: SettlementSummary[];
}

export type ActiveTab = 'dashboard' | 'accounts' | 'transactions' | 'settlements' | 'reports';

export interface FinanceBackupPayload {
  version: 1;
  exportedAt: string;
  accounts: Account[];
  transactions: Transaction[];
  reserves: Reserve[];
  settlements: Settlement[];
  settings: AppSettings;
}
