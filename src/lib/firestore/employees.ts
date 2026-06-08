import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type EmployeeStatus = 'Active' | 'Inactive' | 'On Leave';
export type EmployeeRole = 'Agent' | 'Manager' | 'Admin' | 'Support';

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string;
  password?: string;
  role?: EmployeeRole;
  status: EmployeeStatus;
  department: string;
  isSiteVisitor?: boolean;
  avatarUrl?: string;
  /** Firebase Storage bucket path for the avatar (used for cleanup). */
  avatarPath?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  joinedAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface Admin {
  id: string;
  name: string;
  email: string;
  password: string;
  createdAt: Timestamp | null;
}

const employeesRef = collection(db, 'employees');
const adminRef = collection(db, 'admin');

export async function getEmployees(): Promise<Employee[]> {
  const q = query(employeesRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee));
}

export async function getAdmins(): Promise<Admin[]> {
  const q = query(adminRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Admin));
}

export async function getEmployee(id: string): Promise<Employee | null> {
  const snap = await getDoc(doc(db, 'employees', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Employee;
}

function stripUndefined<T extends Record<string, unknown>>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function createEmployee(data: Omit<Employee, 'id' | 'createdAt'>) {
  return addDoc(employeesRef, { ...stripUndefined(data), createdAt: serverTimestamp() });
}

export async function updateEmployee(id: string, data: Partial<Omit<Employee, 'id'>>) {
  const cleaned = stripUndefined(data);
  if (Object.keys(cleaned).length === 0) return;
  await updateDoc(doc(db, 'employees', id), cleaned);
}

export async function deleteEmployee(id: string) {
  await deleteDoc(doc(db, 'employees', id));
}
