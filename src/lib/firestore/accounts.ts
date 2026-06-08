import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type TransactionType = 'ONLINE' | 'CASH' | 'CHEQUE' | 'NEFT' | 'UPI';

export interface Transaction {
  id: string;
  date: string;
  name: string;
  ledger: string;
  debit: number;
  credit: number;
  balance: number;
  amountInWords: string;
  transactionType: TransactionType;
  notes?: string;
  createdAt: Timestamp | null;
}

const accountsRef = collection(db, 'accounts');

export async function getTransactions(): Promise<Transaction[]> {
  const snap = await getDocs(accountsRef);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Transaction))
    .sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  const snap = await getDoc(doc(db, 'accounts', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Transaction;
}

export async function createTransaction(data: Omit<Transaction, 'id' | 'createdAt'>) {
  return addDoc(accountsRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateTransaction(id: string, data: Partial<Omit<Transaction, 'id'>>) {
  await updateDoc(doc(db, 'accounts', id), data);
}

export async function deleteTransaction(id: string) {
  await deleteDoc(doc(db, 'accounts', id));
}
