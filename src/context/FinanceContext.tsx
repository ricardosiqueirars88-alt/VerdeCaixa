'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  Account,
  AppSettings,
  CategoryBreakdownItem,
  FinanceBackupPayload,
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
import {
  createDefaultAccounts,
  createDefaultSettings,
  createDemoSeedData,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '@/lib/constants';
import {
  addMonthsToISODate,
  generateId,
  getCurrentYearMonth,
  roundMoney,
} from '@/lib/format';
import {
  calculateCategoryBreakdown,
  calculateMonthlyAccountSummaries,
  calculateMonthlyKPIs,
  calculateMonthlyReserveSummaries,
  calculateMonthlyTrend,
  calculateSettlementSummaries,
} from '@/lib/calculations';
import { getFirebaseServices, isFirebaseConfigured } from '@/lib/firebase';
import {
  batchWriteToFirestore,
  deleteFirestoreDoc,
  loadLocalFinanceState,
  saveFirestoreSettings,
  saveLocalFinanceState,
  subscribeUserCollections,
  upsertFirestoreDoc,
} from '@/lib/storage';

export interface CreateTransactionInput {
  type: Transaction['type'];
  description: string;
  category: string;
  date: string;
  amount: number;
  status: Transaction['status'];
  accountId?: string | null;
  toAccountId?: string | null;
  reserveId?: string | null;
  paymentMethod?: Transaction['paymentMethod'] | null;
  installment?: string | null;
  generateRemainingInstallments?: boolean;
  settlementId?: string | null;
  notes?: string | null;
}

interface FinanceContextValue {
  // Auth & Sync
  user: User | null;
  authLoading: boolean;
  syncMode: 'cloud' | 'local';
  firebaseReady: boolean;
  syncError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  syncLocalToCloud: () => Promise<void>;

  // Data
  accounts: Account[];
  transactions: Transaction[];
  reserves: Reserve[];
  settlements: Settlement[];
  settings: AppSettings;
  selectedYearMonth: string;
  setSelectedYearMonth: (ym: string) => void;

  // Derived Calculations
  accountSummaries: MonthlyAccountSummary[];
  reserveSummaries: MonthlyReserveSummary[];
  kpis: MonthlyKPIs;
  expenseBreakdown: CategoryBreakdownItem[];
  incomeBreakdown: CategoryBreakdownItem[];
  sixMonthTrend: MonthlyTrendItem[];
  settlementsData: {
    items: SettlementSummary[];
    byPerson: PersonSettlementGroup[];
    totalReceivableRemaining: number;
    totalPayableRemaining: number;
    netThirdPartyBalance: number;
  };
  allIncomeCategories: string[];
  allExpenseCategories: string[];

  // Actions - Accounts
  saveAccount: (
    input: Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'order'> & { id?: string; order?: number }
  ) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;

  // Actions - Transactions
  saveTransaction: (input: CreateTransactionInput & { id?: string }) => Promise<void>;
  toggleTransactionStatus: (id: string) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  importTransactionsBatch: (txs: Transaction[]) => Promise<void>;

  // Actions - Reserves
  saveReserve: (
    input: Omit<Reserve, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<void>;
  deleteReserve: (id: string) => Promise<void>;

  // Actions - Settlements
  saveSettlement: (
    input: Omit<Settlement, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createInitialCashFlow?: boolean;
      initialAccountId?: string;
      initialPaymentMethod?: Transaction['paymentMethod'];
    }
  ) => Promise<void>;
  registerSettlementPayment: (params: {
    settlement: Settlement;
    amount: number;
    date: string;
    accountId: string;
    paymentMethod: Transaction['paymentMethod'];
    status: Transaction['status'];
    notes?: string;
  }) => Promise<void>;
  deleteSettlement: (id: string) => Promise<void>;

  // Utilities
  addCustomCategory: (kind: 'income' | 'expense', name: string) => Promise<void>;
  restoreBackup: (payload: FinanceBackupPayload) => Promise<void>;
  resetToCleanDefault: () => Promise<void>;
  loadDemoData: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const INITIAL_STATIC_SETTINGS: AppSettings = {
  householdName: 'Fluxo Familiar',
  customIncomeCategories: [],
  customExpenseCategories: [],
  initialized: false,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>('2026-12');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_STATIC_SETTINGS);
  const [localLoaded, setLocalLoaded] = useState(false);

  const cloudInitializedRef = useRef(false);
  const syncMode: 'cloud' | 'local' = user && isFirebaseConfigured ? 'cloud' : 'local';

  // 1. Inicializa estado local e mês atual ao montar no cliente
  useEffect(() => {
    queueMicrotask(() => {
      const currentYM = getCurrentYearMonth();
      setSelectedYearMonth(currentYM);
      const stored = loadLocalFinanceState();
      if (stored && stored.accounts.length > 0) {
        setAccounts(stored.accounts);
        setTransactions(stored.transactions ?? []);
        setReserves(stored.reserves ?? []);
        setSettlements(stored.settlements ?? []);
        setSettings(stored.settings ?? createDefaultSettings());
      } else {
        const seed = createDemoSeedData(currentYM);
        setAccounts(seed.accounts);
        setTransactions(seed.transactions);
        setReserves(seed.reserves);
        setSettlements(seed.settlements);
        setSettings(seed.settings);
        saveLocalFinanceState({ version: 1, ...seed });
      }
      setLocalLoaded(true);
    });
  }, []);

  // 2. Persiste em localStorage sempre que estiver em modo local
  useEffect(() => {
    if (!localLoaded || syncMode !== 'local') return;
    saveLocalFinanceState({
      version: 1,
      accounts,
      transactions,
      reserves,
      settlements,
      settings,
    });
  }, [accounts, transactions, reserves, settlements, settings, localLoaded, syncMode]);

  // 3. Observa autenticação Firebase
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const { auth } = getFirebaseServices();
    if (!auth) return;

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      cloudInitializedRef.current = false;
    });

    return () => unsub();
  }, []);

  // 4. Assina coleções do Firestore em tempo real quando autenticado
  useEffect(() => {
    if (!user || !isFirebaseConfigured) return;
    const { db } = getFirebaseServices();
    if (!db) return;

    let receivedAccounts = false;
    let latestAccounts: Account[] = [];

    const unsub = subscribeUserCollections(db, user.uid, {
      onAccounts: (items) => {
        receivedAccounts = true;
        latestAccounts = items;
        setSyncError(null);
        setAccounts(items);
      },
      onTransactions: (items) => setTransactions(items),
      onReserves: (items) => setReserves(items),
      onSettlements: (items) => setSettlements(items),
      onSettings: async (cloudSettings) => {
        if (cloudSettings) {
          setSettings(cloudSettings);
          cloudInitializedRef.current = true;
        } else if (!cloudInitializedRef.current && receivedAccounts && latestAccounts.length === 0) {
          // Primeiro login de conta nova na nuvem: carrega a base real de Dezembro 2026
          cloudInitializedRef.current = true;
          const initialSeed = createDemoSeedData(getCurrentYearMonth());
          try {
            await batchWriteToFirestore(db, user.uid, initialSeed);
          } catch (err) {
            setSyncError(err instanceof Error ? err.message : 'Erro ao inicializar contas na nuvem');
          }
        }
      },
      onError: (err) => {
        setSyncError(`Erro de sincronização Firestore: ${err.message}`);
      },
    });

    return () => unsub();
  }, [user]);

  // --- Auth actions ---
  const signInWithGoogle = useCallback(async () => {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
  }, []);

  const logout = useCallback(async () => {
    const { auth } = getFirebaseServices();
    if (auth) {
      await signOut(auth);
    }
    const stored = loadLocalFinanceState();
    if (stored) {
      setAccounts(stored.accounts);
      setTransactions(stored.transactions);
      setReserves(stored.reserves);
      setSettlements(stored.settlements);
      setSettings(stored.settings);
    }
  }, []);

  const syncLocalToCloud = useCallback(async () => {
    if (!user) return;
    const { db } = getFirebaseServices();
    const local = loadLocalFinanceState();
    if (!db || !local) return;
    await batchWriteToFirestore(db, user.uid, {
      accounts: local.accounts,
      transactions: local.transactions,
      reserves: local.reserves,
      settlements: local.settlements,
      settings: local.settings,
    });
  }, [user]);

  // --- CRUD Accounts ---
  const saveAccount = useCallback(
    async (
      input: Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'order'> & {
        id?: string;
        order?: number;
      }
    ) => {
      const now = new Date().toISOString();
      const existing = input.id ? accounts.find((a) => a.id === input.id) : undefined;
      const item: Account = {
        id: existing?.id ?? generateId('acc'),
        name: input.name.trim(),
        type: input.type,
        color: input.color,
        initialBalance: roundMoney(input.initialBalance),
        initialDate: input.initialDate,
        active: input.active,
        order: input.order ?? existing?.order ?? accounts.length,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await upsertFirestoreDoc(db, user.uid, 'accounts', item);
      } else {
        setAccounts((prev) => {
          const exists = prev.some((a) => a.id === item.id);
          return exists ? prev.map((a) => (a.id === item.id ? item : a)) : [...prev, item];
        });
      }
    },
    [accounts, syncMode, user]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await deleteFirestoreDoc(db, user.uid, 'accounts', id);
      } else {
        setAccounts((prev) => prev.filter((a) => a.id !== id));
      }
    },
    [syncMode, user]
  );

  // --- CRUD Transactions ---
  const saveTransaction = useCallback(
    async (input: CreateTransactionInput & { id?: string }) => {
      const now = new Date().toISOString();
      const existing = input.id ? transactions.find((t) => t.id === input.id) : undefined;

      // Verifica se deve gerar parcelas futuras (ex: "1/12" -> gera 1/12 até 12/12)
      const itemsToSave: Transaction[] = [];
      const instMatch =
        !existing && input.generateRemainingInstallments && input.installment
          ? /^(\d+)\s*\/\s*(\d+)$/.exec(input.installment.trim())
          : null;

      if (instMatch) {
        const startNum = Math.max(1, Number.parseInt(instMatch[1], 10));
        const totalNum = Math.min(60, Math.max(startNum, Number.parseInt(instMatch[2], 10)));
        const groupId = generateId('inst');

        for (let n = startNum; n <= totalNum; n++) {
          const offset = n - startNum;
          itemsToSave.push({
            id: generateId('tx'),
            type: input.type,
            description: input.description.trim(),
            category: input.category.trim(),
            date: addMonthsToISODate(input.date, offset),
            amount: roundMoney(input.amount),
            status: offset === 0 ? input.status : 'pending',
            accountId: input.accountId ?? null,
            toAccountId: input.toAccountId ?? null,
            reserveId: input.reserveId ?? null,
            paymentMethod: input.paymentMethod ?? null,
            installment: `${n}/${totalNum}`,
            installmentGroupId: groupId,
            settlementId: input.settlementId ?? null,
            notes: input.notes?.trim() || null,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        itemsToSave.push({
          id: existing?.id ?? generateId('tx'),
          type: input.type,
          description: input.description.trim(),
          category: input.category.trim(),
          date: input.date,
          amount: roundMoney(input.amount),
          status: input.status,
          accountId: input.accountId ?? null,
          toAccountId: input.toAccountId ?? null,
          reserveId: input.reserveId ?? null,
          paymentMethod: input.paymentMethod ?? null,
          installment: input.installment?.trim() || null,
          installmentGroupId: existing?.installmentGroupId ?? null,
          settlementId: input.settlementId ?? null,
          notes: input.notes?.trim() || null,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        });
      }

      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) {
          if (itemsToSave.length === 1) {
            await upsertFirestoreDoc(db, user.uid, 'transactions', itemsToSave[0]);
          } else {
            await batchWriteToFirestore(db, user.uid, { transactions: itemsToSave });
          }
        }
      } else {
        setTransactions((prev) => {
          let next = [...prev];
          for (const item of itemsToSave) {
            const exists = next.some((t) => t.id === item.id);
            next = exists ? next.map((t) => (t.id === item.id ? item : t)) : [item, ...next];
          }
          return next;
        });
      }
    },
    [transactions, syncMode, user]
  );

  const toggleTransactionStatus = useCallback(
    async (id: string) => {
      const target = transactions.find((t) => t.id === id);
      if (!target) return;
      const updated: Transaction = {
        ...target,
        status: target.status === 'paid' ? 'pending' : 'paid',
        updatedAt: new Date().toISOString(),
      };
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await upsertFirestoreDoc(db, user.uid, 'transactions', updated);
      } else {
        setTransactions((prev) => prev.map((t) => (t.id === id ? updated : t)));
      }
    },
    [transactions, syncMode, user]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await deleteFirestoreDoc(db, user.uid, 'transactions', id);
      } else {
        setTransactions((prev) => prev.filter((t) => t.id !== id));
      }
    },
    [syncMode, user]
  );

  const importTransactionsBatch = useCallback(
    async (txs: Transaction[]) => {
      if (txs.length === 0) return;
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await batchWriteToFirestore(db, user.uid, { transactions: txs });
      } else {
        setTransactions((prev) => [...txs, ...prev]);
      }
    },
    [syncMode, user]
  );

  // --- CRUD Reserves ---
  const saveReserve = useCallback(
    async (input: Omit<Reserve, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const existing = input.id ? reserves.find((r) => r.id === input.id) : undefined;
      const item: Reserve = {
        id: existing?.id ?? generateId('res'),
        name: input.name.trim(),
        institution: input.institution.trim(),
        type: input.type,
        initialBalance: roundMoney(input.initialBalance),
        goalAmount: input.goalAmount ? roundMoney(input.goalAmount) : null,
        color: input.color,
        active: input.active,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await upsertFirestoreDoc(db, user.uid, 'reserves', item);
      } else {
        setReserves((prev) => {
          const exists = prev.some((r) => r.id === item.id);
          return exists ? prev.map((r) => (r.id === item.id ? item : r)) : [...prev, item];
        });
      }
    },
    [reserves, syncMode, user]
  );

  const deleteReserve = useCallback(
    async (id: string) => {
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await deleteFirestoreDoc(db, user.uid, 'reserves', id);
      } else {
        setReserves((prev) => prev.filter((r) => r.id !== id));
      }
    },
    [syncMode, user]
  );

  // --- CRUD Settlements ---
  const saveSettlement = useCallback(
    async (
      input: Omit<Settlement, 'id' | 'createdAt' | 'updatedAt'> & {
        id?: string;
        createInitialCashFlow?: boolean;
        initialAccountId?: string;
        initialPaymentMethod?: Transaction['paymentMethod'];
      }
    ) => {
      const now = new Date().toISOString();
      const existing = input.id ? settlements.find((s) => s.id === input.id) : undefined;
      const item: Settlement = {
        id: existing?.id ?? generateId('set'),
        personName: input.personName.trim(),
        direction: input.direction,
        description: input.description.trim(),
        originalAmount: roundMoney(input.originalAmount),
        date: input.date,
        dueDate: input.dueDate || null,
        notes: input.notes?.trim() || null,
        archived: input.archived,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      // Opcionalmente registra a saída/entrada inicial no fluxo de caixa quando o empréstimo ocorre hoje
      let initialTx: Transaction | null = null;
      if (!existing && input.createInitialCashFlow && input.initialAccountId) {
        initialTx = {
          id: generateId('tx'),
          // Se emprestei a alguém (receivable), saiu dinheiro do meu caixa; se peguei emprestado (payable), entrou no meu caixa
          type: input.direction === 'receivable' ? 'expense' : 'income',
          description:
            input.direction === 'receivable'
              ? `Empréstimo concedido: ${item.personName} (${item.description})`
              : `Empréstimo recebido: ${item.personName} (${item.description})`,
          category: 'Acerto / Empréstimo',
          date: item.date,
          amount: item.originalAmount,
          status: 'paid',
          accountId: input.initialAccountId,
          toAccountId: null,
          reserveId: null,
          paymentMethod: input.initialPaymentMethod ?? 'PIX',
          installment: null,
          installmentGroupId: null,
          settlementId: null, // Não entra como pagamento/abatimento, é a origem!
          notes: `Origem do acerto #${item.id}`,
          createdAt: now,
          updatedAt: now,
        };
      }

      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) {
          await batchWriteToFirestore(db, user.uid, {
            settlements: [item],
            transactions: initialTx ? [initialTx] : undefined,
          });
        }
      } else {
        setSettlements((prev) => {
          const exists = prev.some((s) => s.id === item.id);
          return exists ? prev.map((s) => (s.id === item.id ? item : s)) : [item, ...prev];
        });
        if (initialTx) {
          setTransactions((prev) => [initialTx!, ...prev]);
        }
      }
    },
    [settlements, syncMode, user]
  );

  const registerSettlementPayment = useCallback(
    async (params: {
      settlement: Settlement;
      amount: number;
      date: string;
      accountId: string;
      paymentMethod: Transaction['paymentMethod'];
      status: Transaction['status'];
      notes?: string;
    }) => {
      const { settlement, amount, date, accountId, paymentMethod, status, notes } = params;
      const isReceivable = settlement.direction === 'receivable';
      await saveTransaction({
        type: isReceivable ? 'income' : 'expense',
        description: isReceivable
          ? `Recebimento acerto: ${settlement.personName}`
          : `Pagamento acerto: ${settlement.personName}`,
        category: 'Acerto / Empréstimo',
        date,
        amount: roundMoney(amount),
        status,
        accountId,
        paymentMethod,
        settlementId: settlement.id,
        notes: notes?.trim() || settlement.description,
      });
    },
    [saveTransaction]
  );

  const deleteSettlement = useCallback(
    async (id: string) => {
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await deleteFirestoreDoc(db, user.uid, 'settlements', id);
      } else {
        setSettlements((prev) => prev.filter((s) => s.id !== id));
      }
    },
    [syncMode, user]
  );

  // --- Utilities ---
  const addCustomCategory = useCallback(
    async (kind: 'income' | 'expense', name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const updated: AppSettings = {
        ...settings,
        customIncomeCategories:
          kind === 'income'
            ? Array.from(new Set([...settings.customIncomeCategories, trimmed]))
            : settings.customIncomeCategories,
        customExpenseCategories:
          kind === 'expense'
            ? Array.from(new Set([...settings.customExpenseCategories, trimmed]))
            : settings.customExpenseCategories,
        updatedAt: new Date().toISOString(),
      };
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) await saveFirestoreSettings(db, user.uid, updated);
      } else {
        setSettings(updated);
      }
    },
    [settings, syncMode, user]
  );

  const restoreBackup = useCallback(
    async (payload: FinanceBackupPayload) => {
      if (syncMode === 'cloud' && user) {
        const { db } = getFirebaseServices();
        if (db) {
          await Promise.all([
            ...transactions.map((t) => deleteFirestoreDoc(db, user.uid, 'transactions', t.id)),
            ...reserves.map((r) => deleteFirestoreDoc(db, user.uid, 'reserves', r.id)),
            ...settlements.map((s) => deleteFirestoreDoc(db, user.uid, 'settlements', s.id)),
            ...accounts.map((a) => deleteFirestoreDoc(db, user.uid, 'accounts', a.id)),
          ]);
          await batchWriteToFirestore(db, user.uid, {
            accounts: payload.accounts,
            transactions: payload.transactions,
            reserves: payload.reserves,
            settlements: payload.settlements,
            settings: payload.settings,
          });
        }
      } else {
        setAccounts(payload.accounts);
        setTransactions(payload.transactions);
        setReserves(payload.reserves);
        setSettlements(payload.settlements);
        setSettings(payload.settings);
      }

      if (payload.transactions.length > 0) {
        const hasInCurrent = payload.transactions.some((t) => t.date.startsWith(selectedYearMonth));
        if (!hasInCurrent) {
          const latestDate = payload.transactions
            .map((t) => t.date)
            .sort()
            .at(-1);
          if (latestDate && /^\d{4}-\d{2}/.test(latestDate)) {
            setSelectedYearMonth(latestDate.slice(0, 7));
          }
        }
      }
    },
    [accounts, reserves, settlements, transactions, selectedYearMonth, syncMode, user]
  );

  const resetToCleanDefault = useCallback(async () => {
    const cleanAccounts = createDefaultAccounts(`${selectedYearMonth}-01`);
    const cleanSettings = createDefaultSettings();
    if (syncMode === 'cloud' && user) {
      const { db } = getFirebaseServices();
      if (db) {
        // Deleta transações, reservas e acertos existentes e grava contas zeradas
        await Promise.all([
          ...transactions.map((t) => deleteFirestoreDoc(db, user.uid, 'transactions', t.id)),
          ...reserves.map((r) => deleteFirestoreDoc(db, user.uid, 'reserves', r.id)),
          ...settlements.map((s) => deleteFirestoreDoc(db, user.uid, 'settlements', s.id)),
          ...accounts.map((a) => deleteFirestoreDoc(db, user.uid, 'accounts', a.id)),
        ]);
        await batchWriteToFirestore(db, user.uid, {
          accounts: cleanAccounts,
          settings: cleanSettings,
        });
      }
    } else {
      setAccounts(cleanAccounts);
      setTransactions([]);
      setReserves([]);
      setSettlements([]);
      setSettings(cleanSettings);
    }
  }, [accounts, reserves, settlements, transactions, selectedYearMonth, syncMode, user]);

  const loadDemoData = useCallback(async () => {
    const demo = createDemoSeedData(selectedYearMonth);
    if (syncMode === 'cloud' && user) {
      const { db } = getFirebaseServices();
      if (db) {
        await Promise.all([
          ...transactions.map((t) => deleteFirestoreDoc(db, user.uid, 'transactions', t.id)),
          ...reserves.map((r) => deleteFirestoreDoc(db, user.uid, 'reserves', r.id)),
          ...settlements.map((s) => deleteFirestoreDoc(db, user.uid, 'settlements', s.id)),
          ...accounts.map((a) => deleteFirestoreDoc(db, user.uid, 'accounts', a.id)),
        ]);
        await batchWriteToFirestore(db, user.uid, demo);
      }
    } else {
      setAccounts(demo.accounts);
      setTransactions(demo.transactions);
      setReserves(demo.reserves);
      setSettlements(demo.settlements);
      setSettings(demo.settings);
    }
    setSelectedYearMonth('2026-12');
  }, [accounts, reserves, settlements, transactions, selectedYearMonth, syncMode, user]);

  // --- Derived Calculations (memoized) ---
  const accountSummaries = useMemo(
    () => calculateMonthlyAccountSummaries(accounts, transactions, selectedYearMonth),
    [accounts, transactions, selectedYearMonth]
  );

  const reserveSummaries = useMemo(
    () => calculateMonthlyReserveSummaries(reserves, transactions, selectedYearMonth),
    [reserves, transactions, selectedYearMonth]
  );

  const kpis = useMemo(
    () => calculateMonthlyKPIs(accountSummaries, reserveSummaries, transactions, selectedYearMonth),
    [accountSummaries, reserveSummaries, transactions, selectedYearMonth]
  );

  const expenseBreakdown = useMemo(
    () => calculateCategoryBreakdown(transactions, selectedYearMonth, 'expense', true),
    [transactions, selectedYearMonth]
  );

  const incomeBreakdown = useMemo(
    () => calculateCategoryBreakdown(transactions, selectedYearMonth, 'income', true),
    [transactions, selectedYearMonth]
  );

  const sixMonthTrend = useMemo(
    () => calculateMonthlyTrend(transactions, selectedYearMonth, 6),
    [transactions, selectedYearMonth]
  );

  const settlementsData = useMemo(
    () => calculateSettlementSummaries(settlements, transactions),
    [settlements, transactions]
  );

  const allIncomeCategories = useMemo(
    () => Array.from(new Set([...DEFAULT_INCOME_CATEGORIES, ...settings.customIncomeCategories])),
    [settings.customIncomeCategories]
  );

  const allExpenseCategories = useMemo(
    () => Array.from(new Set([...DEFAULT_EXPENSE_CATEGORIES, ...settings.customExpenseCategories])),
    [settings.customExpenseCategories]
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      user,
      authLoading,
      syncMode,
      firebaseReady: isFirebaseConfigured,
      syncError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      syncLocalToCloud,
      accounts,
      transactions,
      reserves,
      settlements,
      settings,
      selectedYearMonth,
      setSelectedYearMonth,
      accountSummaries,
      reserveSummaries,
      kpis,
      expenseBreakdown,
      incomeBreakdown,
      sixMonthTrend,
      settlementsData,
      allIncomeCategories,
      allExpenseCategories,
      saveAccount,
      deleteAccount,
      saveTransaction,
      toggleTransactionStatus,
      deleteTransaction,
      importTransactionsBatch,
      saveReserve,
      deleteReserve,
      saveSettlement,
      registerSettlementPayment,
      deleteSettlement,
      addCustomCategory,
      restoreBackup,
      resetToCleanDefault,
      loadDemoData,
    }),
    [
      user,
      authLoading,
      syncMode,
      syncError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      syncLocalToCloud,
      accounts,
      transactions,
      reserves,
      settlements,
      settings,
      selectedYearMonth,
      accountSummaries,
      reserveSummaries,
      kpis,
      expenseBreakdown,
      incomeBreakdown,
      sixMonthTrend,
      settlementsData,
      allIncomeCategories,
      allExpenseCategories,
      saveAccount,
      deleteAccount,
      saveTransaction,
      toggleTransactionStatus,
      deleteTransaction,
      importTransactionsBatch,
      saveReserve,
      deleteReserve,
      saveSettlement,
      registerSettlementPayment,
      deleteSettlement,
      addCustomCategory,
      restoreBackup,
      resetToCleanDefault,
      loadDemoData,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance deve ser usado dentro de FinanceProvider');
  return ctx;
}
