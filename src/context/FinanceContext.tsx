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
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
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
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  FAMILY_HOUSEHOLD_ID,
  isAuthorizedFamilyEmail,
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
  clearLocalFinanceState,
  deleteFirestoreDoc,
  saveFirestoreSettings,
  subscribeHouseholdCollections,
  upsertFirestoreDoc,
} from '@/lib/storage';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unauthorized'
  | 'unverified'
  | 'authenticated';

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
  authStatus: AuthStatus;
  syncMode: 'cloud' | 'local';
  firebaseReady: boolean;
  syncError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<void>;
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

function mapFirebaseAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('E-mail ou senha incorretos. Se ainda não criou senha, use a aba "Primeiro Acesso" ou entre com Google.');
    case 'auth/email-already-in-use':
      return new Error('Este e-mail já possui senha cadastrada. Use a aba "Entrar" ou clique em "Entrar com Google".');
    case 'auth/weak-password':
      return new Error('A senha precisa ter pelo menos 6 caracteres.');
    case 'auth/too-many-requests':
      return new Error('Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.');
    case 'auth/popup-closed-by-user':
      return new Error('Janela de login do Google foi fechada antes de concluir.');
    case 'auth/popup-blocked':
      return new Error('O navegador bloqueou o popup do Google. Libere popups ou use E-mail e Senha abaixo.');
    case 'auth/unauthorized-domain':
      return new Error(
        'Domínio verdecaixa.vercel.app ainda não foi autorizado no Firebase Console (Authentication → Settings → Authorized domains). Você pode usar E-mail e Senha abaixo enquanto isso.'
      );
    case 'auth/operation-not-allowed':
      return new Error('Este método de login ainda não está ativado no Firebase Console (Authentication → Sign-in method).');
    default:
      return err instanceof Error ? err : new Error('Não foi possível autenticar.');
  }
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [selectedYearMonth, setSelectedYearMonth] = useState<string>('2026-12');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [authRevision, setAuthRevision] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_STATIC_SETTINGS);

  const cloudInitializedRef = useRef(false);

  const authStatus: AuthStatus = useMemo(() => {
    void authRevision;
    if (authLoading) return 'loading';
    if (!user) return 'unauthenticated';
    if (!isAuthorizedFamilyEmail(user.email)) return 'unauthorized';
    if (!user.emailVerified) return 'unverified';
    return 'authenticated';
  }, [authLoading, user, authRevision]);

  const syncMode: 'cloud' | 'local' = 'cloud';

  // 1. Limpa qualquer cache local legado e define mês atual ao montar no cliente
  useEffect(() => {
    queueMicrotask(() => {
      clearLocalFinanceState();
      setSelectedYearMonth(getCurrentYearMonth());
    });
  }, []);

  // 2. Observa autenticação Firebase
  useEffect(() => {
    if (!isFirebaseConfigured) {
      queueMicrotask(() => setAuthLoading(false));
      return;
    }
    const { auth } = getFirebaseServices();
    if (!auth) {
      queueMicrotask(() => setAuthLoading(false));
      return;
    }

    getRedirectResult(auth).catch(() => {
      // Ignora caso não haja retorno pendente de redirect
    });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      cloudInitializedRef.current = false;
      if (!firebaseUser) {
        setAccounts([]);
        setTransactions([]);
        setReserves([]);
        setSettlements([]);
        setSettings(INITIAL_STATIC_SETTINGS);
        setSyncError(null);
      }
    });

    return () => unsub();
  }, []);

  // 3. Assina o cofre familiar compartilhado (/households/familia-principal/...) apenas se autenticado, autorizado e verificado
  useEffect(() => {
    if (authStatus !== 'authenticated' || !user || !isFirebaseConfigured) return;
    const { db } = getFirebaseServices();
    if (!db) return;

    let receivedAccounts = false;
    let latestAccounts: Account[] = [];

    const unsub = subscribeHouseholdCollections(db, FAMILY_HOUSEHOLD_ID, {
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
          // Primeira abertura do cofre familiar vazio: cria as 8 contas padrão zeradas
          cloudInitializedRef.current = true;
          const defaults = createDefaultAccounts(`${getCurrentYearMonth()}-01`);
          const defaultSettings = createDefaultSettings();
          try {
            await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, {
              accounts: defaults,
              settings: defaultSettings,
            });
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
  }, [authStatus, user]);

  // --- Auth actions ---
  const signInWithGoogle = useCallback(async () => {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const cred = await signInWithPopup(auth, provider);
      if (!isAuthorizedFamilyEmail(cred.user.email)) {
        await signOut(auth);
        throw new Error(
          `Acesso restrito: o e-mail "${cred.user.email ?? ''}" não está autorizado a acessar este cofre familiar.`
        );
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw mapFirebaseAuthError(err);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isAuthorizedFamilyEmail(cleanEmail)) {
      throw new Error('Acesso restrito: apenas os e-mails autorizados da família podem entrar.');
    }
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isAuthorizedFamilyEmail(cleanEmail)) {
      throw new Error('Cadastro bloqueado: apenas os e-mails autorizados da família podem criar senha.');
    }
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      await sendEmailVerification(cred.user);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const { auth } = getFirebaseServices();
    if (!auth?.currentUser) throw new Error('Nenhum usuário conectado.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshAuthUser = useCallback(async () => {
    const { auth } = getFirebaseServices();
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setAuthRevision((r) => r + 1);
    return auth.currentUser.emailVerified;
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isAuthorizedFamilyEmail(cleanEmail)) {
      throw new Error('Informe um dos e-mails autorizados da família para redefinir a senha.');
    }
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase ainda não configurado neste ambiente.');
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  }, []);

  const logout = useCallback(async () => {
    const { auth } = getFirebaseServices();
    clearLocalFinanceState();
    setAccounts([]);
    setTransactions([]);
    setReserves([]);
    setSettlements([]);
    setSettings(INITIAL_STATIC_SETTINGS);
    setSyncError(null);
    if (auth) {
      await signOut(auth);
    }
  }, []);

  const syncLocalToCloud = useCallback(async () => {
    // No modo 100% nuvem autenticada, todos os dados já vivem diretamente no Firestore.
  }, []);

  // --- CRUD Accounts ---
  const saveAccount = useCallback(
    async (
      input: Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'order'> & {
        id?: string;
        order?: number;
      }
    ) => {
      if (authStatus !== 'authenticated') return;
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

      const { db } = getFirebaseServices();
      if (db) await upsertFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'accounts', item);
    },
    [accounts, authStatus]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      if (authStatus !== 'authenticated') return;
      const { db } = getFirebaseServices();
      if (db) await deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'accounts', id);
    },
    [authStatus]
  );

  // --- CRUD Transactions ---
  const saveTransaction = useCallback(
    async (input: CreateTransactionInput & { id?: string }) => {
      if (authStatus !== 'authenticated') return;
      const now = new Date().toISOString();
      const existing = input.id ? transactions.find((t) => t.id === input.id) : undefined;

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

      const { db } = getFirebaseServices();
      if (db) {
        if (itemsToSave.length === 1) {
          await upsertFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'transactions', itemsToSave[0]);
        } else {
          await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, { transactions: itemsToSave });
        }
      }
    },
    [transactions, authStatus]
  );

  const toggleTransactionStatus = useCallback(
    async (id: string) => {
      if (authStatus !== 'authenticated') return;
      const target = transactions.find((t) => t.id === id);
      if (!target) return;
      const updated: Transaction = {
        ...target,
        status: target.status === 'paid' ? 'pending' : 'paid',
        updatedAt: new Date().toISOString(),
      };
      const { db } = getFirebaseServices();
      if (db) await upsertFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'transactions', updated);
    },
    [transactions, authStatus]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (authStatus !== 'authenticated') return;
      const { db } = getFirebaseServices();
      if (db) await deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'transactions', id);
    },
    [authStatus]
  );

  const importTransactionsBatch = useCallback(
    async (txs: Transaction[]) => {
      if (authStatus !== 'authenticated' || txs.length === 0) return;
      const { db } = getFirebaseServices();
      if (db) await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, { transactions: txs });
    },
    [authStatus]
  );

  // --- CRUD Reserves ---
  const saveReserve = useCallback(
    async (input: Omit<Reserve, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      if (authStatus !== 'authenticated') return;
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
      const { db } = getFirebaseServices();
      if (db) await upsertFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'reserves', item);
    },
    [reserves, authStatus]
  );

  const deleteReserve = useCallback(
    async (id: string) => {
      if (authStatus !== 'authenticated') return;
      const { db } = getFirebaseServices();
      if (db) await deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'reserves', id);
    },
    [authStatus]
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
      if (authStatus !== 'authenticated') return;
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

      let initialTx: Transaction | null = null;
      if (!existing && input.createInitialCashFlow && input.initialAccountId) {
        initialTx = {
          id: generateId('tx'),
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
          settlementId: null,
          notes: `Origem do acerto #${item.id}`,
          createdAt: now,
          updatedAt: now,
        };
      }

      const { db } = getFirebaseServices();
      if (db) {
        await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, {
          settlements: [item],
          transactions: initialTx ? [initialTx] : undefined,
        });
      }
    },
    [settlements, authStatus]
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
      if (authStatus !== 'authenticated') return;
      const { db } = getFirebaseServices();
      if (db) await deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'settlements', id);
    },
    [authStatus]
  );

  // --- Utilities ---
  const addCustomCategory = useCallback(
    async (kind: 'income' | 'expense', name: string) => {
      if (authStatus !== 'authenticated') return;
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
      const { db } = getFirebaseServices();
      if (db) await saveFirestoreSettings(db, FAMILY_HOUSEHOLD_ID, updated);
    },
    [settings, authStatus]
  );

  const restoreBackup = useCallback(
    async (payload: FinanceBackupPayload) => {
      if (authStatus !== 'authenticated') return;
      const { db } = getFirebaseServices();
      if (db) {
        await Promise.all([
          ...transactions.map((t) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'transactions', t.id)),
          ...reserves.map((r) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'reserves', r.id)),
          ...settlements.map((s) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'settlements', s.id)),
          ...accounts.map((a) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'accounts', a.id)),
        ]);
        await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, {
          accounts: payload.accounts,
          transactions: payload.transactions,
          reserves: payload.reserves,
          settlements: payload.settlements,
          settings: payload.settings,
        });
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
    [accounts, reserves, settlements, transactions, selectedYearMonth, authStatus]
  );

  const resetToCleanDefault = useCallback(async () => {
    if (authStatus !== 'authenticated') return;
    const cleanAccounts = createDefaultAccounts(`${selectedYearMonth}-01`);
    const cleanSettings = createDefaultSettings();
    const { db } = getFirebaseServices();
    if (db) {
      await Promise.all([
        ...transactions.map((t) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'transactions', t.id)),
        ...reserves.map((r) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'reserves', r.id)),
        ...settlements.map((s) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'settlements', s.id)),
        ...accounts.map((a) => deleteFirestoreDoc(db, FAMILY_HOUSEHOLD_ID, 'accounts', a.id)),
      ]);
      await batchWriteToFirestore(db, FAMILY_HOUSEHOLD_ID, {
        accounts: cleanAccounts,
        settings: cleanSettings,
      });
    }
  }, [accounts, reserves, settlements, transactions, selectedYearMonth, authStatus]);

  const loadDemoData = useCallback(async () => {
    await resetToCleanDefault();
  }, [resetToCleanDefault]);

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
      authStatus,
      syncMode,
      firebaseReady: isFirebaseConfigured,
      syncError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendVerificationEmail,
      refreshAuthUser,
      sendPasswordReset,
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
      authStatus,
      syncError,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendVerificationEmail,
      refreshAuthUser,
      sendPasswordReset,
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
