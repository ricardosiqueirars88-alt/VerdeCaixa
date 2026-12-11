import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Account,
  AppSettings,
  Reserve,
  Settlement,
  Transaction,
} from '@/types/finance';

const LOCAL_STORAGE_KEY = 'verdecaixa_data_dez2026_v2';

export interface LocalFinanceState {
  version: 1;
  accounts: Account[];
  transactions: Transaction[];
  reserves: Reserve[];
  settlements: Settlement[];
  settings: AppSettings;
}

export function loadLocalFinanceState(): LocalFinanceState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalFinanceState;
    if (!parsed || !Array.isArray(parsed.accounts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalFinanceState(state: LocalFinanceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or private mode — ignore gracefully
  }
}

export function clearLocalFinanceState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    window.localStorage.removeItem('verdecaixa_data_v1');
  } catch {
    // ignore
  }
}

/**
 * Remove campos undefined antes de gravar no Firestore (Firestore rejeita undefined).
 */
function stripUndefined<T extends object>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

/**
 * Assina as coleções compartilhadas do cofre familiar em /households/{householdId}/...
 */
export function subscribeHouseholdCollections(
  db: Firestore,
  householdId: string,
  callbacks: {
    onAccounts: (items: Account[]) => void;
    onTransactions: (items: Transaction[]) => void;
    onReserves: (items: Reserve[]) => void;
    onSettlements: (items: Settlement[]) => void;
    onSettings: (settings: AppSettings | null) => void;
    onError?: (err: Error) => void;
  }
): () => void {
  const unsubAccounts = onSnapshot(
    collection(db, 'households', householdId, 'accounts'),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Account));
      callbacks.onAccounts(items);
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubTransactions = onSnapshot(
    collection(db, 'households', householdId, 'transactions'),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Transaction));
      callbacks.onTransactions(items);
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubReserves = onSnapshot(
    collection(db, 'households', householdId, 'reserves'),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Reserve));
      callbacks.onReserves(items);
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubSettlements = onSnapshot(
    collection(db, 'households', householdId, 'settlements'),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Settlement));
      callbacks.onSettlements(items);
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubSettings = onSnapshot(
    doc(db, 'households', householdId, 'settings', 'preferences'),
    (snap) => {
      callbacks.onSettings(snap.exists() ? (snap.data() as AppSettings) : null);
    },
    (err) => callbacks.onError?.(err)
  );

  return () => {
    unsubAccounts();
    unsubTransactions();
    unsubReserves();
    unsubSettlements();
    unsubSettings();
  };
}

export async function upsertFirestoreDoc<T extends { id: string }>(
  db: Firestore,
  householdId: string,
  subcollection: 'accounts' | 'transactions' | 'reserves' | 'settlements',
  item: T
): Promise<void> {
  await setDoc(doc(db, 'households', householdId, subcollection, item.id), stripUndefined(item));
}

export async function deleteFirestoreDoc(
  db: Firestore,
  householdId: string,
  subcollection: 'accounts' | 'transactions' | 'reserves' | 'settlements',
  docId: string
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, subcollection, docId));
}

export async function saveFirestoreSettings(
  db: Firestore,
  householdId: string,
  settings: AppSettings
): Promise<void> {
  await setDoc(
    doc(db, 'households', householdId, 'settings', 'preferences'),
    stripUndefined(settings)
  );
}

/**
 * Grava um lote inteiro no cofre familiar (/households/{householdId}/...).
 */
export async function batchWriteToFirestore(
  db: Firestore,
  householdId: string,
  payload: {
    accounts?: Account[];
    transactions?: Transaction[];
    reserves?: Reserve[];
    settlements?: Settlement[];
    settings?: AppSettings;
  }
): Promise<void> {
  const entries: Array<{
    col: 'accounts' | 'transactions' | 'reserves' | 'settlements';
    item: { id: string };
  }> = [];

  for (const a of payload.accounts ?? []) entries.push({ col: 'accounts', item: a });
  for (const t of payload.transactions ?? []) entries.push({ col: 'transactions', item: t });
  for (const r of payload.reserves ?? []) entries.push({ col: 'reserves', item: r });
  for (const s of payload.settlements ?? []) entries.push({ col: 'settlements', item: s });

  const CHUNK_SIZE = 400;
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = entries.slice(i, i + CHUNK_SIZE);
    for (const entry of slice) {
      batch.set(
        doc(db, 'households', householdId, entry.col, entry.item.id),
        stripUndefined(entry.item)
      );
    }
    await batch.commit();
  }

  if (payload.settings) {
    await saveFirestoreSettings(db, householdId, payload.settings);
  }
}
