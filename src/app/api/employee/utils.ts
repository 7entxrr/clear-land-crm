import { Timestamp } from 'firebase/firestore';
import type { Employee, EmployeeRole, EmployeeStatus } from '@/lib/firestore/employees';

export type EmployeePayload = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  role?: unknown;
  status?: unknown;
  department?: unknown;
  avatarUrl?: unknown;
  aadhaarNumber?: unknown;
  panNumber?: unknown;
  bankName?: unknown;
  bankAccountNumber?: unknown;
  bankIfsc?: unknown;
  joinedAt?: unknown;
};

const EMPLOYEE_ROLES: EmployeeRole[] = ['Agent', 'Manager', 'Admin', 'Support'];
const EMPLOYEE_STATUSES: EmployeeStatus[] = ['Active', 'Inactive', 'On Leave'];

const asString = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export const employeeToJson = (employee: Employee) => ({
  ...employee,
  joinedAt: employee.joinedAt?.toDate().toISOString() ?? null,
  createdAt: employee.createdAt?.toDate().toISOString() ?? null,
});

export const parseJoinedAt = (value: unknown) => {
  if (!value) return null;
  if (typeof value !== 'string') return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return Timestamp.fromDate(date);
};

export const buildCreateEmployeePayload = (body: EmployeePayload) => {
  const name = asString(body.name);
  const email = asString(body.email);
  const phone = asString(body.phone);
  const department = asString(body.department);
  const role = asString(body.role) as EmployeeRole;
  const status = asString(body.status) as EmployeeStatus;
  const avatarUrl = asString(body.avatarUrl);
  const aadhaarNumber = asString(body.aadhaarNumber);
  const panNumber = asString(body.panNumber).toUpperCase();
  const bankName = asString(body.bankName);
  const bankAccountNumber = asString(body.bankAccountNumber);
  const bankIfsc = asString(body.bankIfsc).toUpperCase();

  const errors: string[] = [];
  if (!name) errors.push('name is required');
  if (!email) errors.push('email is required');
  if (!phone) errors.push('phone is required');
  if (!department) errors.push('department is required');
  if (!EMPLOYEE_ROLES.includes(role)) errors.push(`role must be one of: ${EMPLOYEE_ROLES.join(', ')}`);
  if (!EMPLOYEE_STATUSES.includes(status)) errors.push(`status must be one of: ${EMPLOYEE_STATUSES.join(', ')}`);

  if (errors.length > 0) {
    return { errors, data: null };
  }

  return {
    errors: [],
    data: {
      name,
      email,
      phone,
      role,
      status,
      department,
      avatarUrl: avatarUrl || undefined,
      aadhaarNumber: aadhaarNumber || undefined,
      panNumber: panNumber || undefined,
      bankName: bankName || undefined,
      bankAccountNumber: bankAccountNumber || undefined,
      bankIfsc: bankIfsc || undefined,
      joinedAt: parseJoinedAt(body.joinedAt),
    },
  };
};

export const buildUpdateEmployeePayload = (body: EmployeePayload) => {
  const data: Partial<Omit<Employee, 'id'>> = {};
  const errors: string[] = [];

  if (body.name !== undefined) data.name = asString(body.name);
  if (body.email !== undefined) data.email = asString(body.email);
  if (body.phone !== undefined) data.phone = asString(body.phone);
  if (body.department !== undefined) data.department = asString(body.department);
  if (body.avatarUrl !== undefined) data.avatarUrl = asString(body.avatarUrl) || undefined;
  if (body.aadhaarNumber !== undefined) data.aadhaarNumber = asString(body.aadhaarNumber) || undefined;
  if (body.panNumber !== undefined) data.panNumber = asString(body.panNumber).toUpperCase() || undefined;
  if (body.bankName !== undefined) data.bankName = asString(body.bankName) || undefined;
  if (body.bankAccountNumber !== undefined) data.bankAccountNumber = asString(body.bankAccountNumber) || undefined;
  if (body.bankIfsc !== undefined) data.bankIfsc = asString(body.bankIfsc).toUpperCase() || undefined;
  if (body.joinedAt !== undefined) data.joinedAt = parseJoinedAt(body.joinedAt);

  if (body.role !== undefined) {
    const role = asString(body.role) as EmployeeRole;
    if (EMPLOYEE_ROLES.includes(role)) {
      data.role = role;
    } else {
      errors.push(`role must be one of: ${EMPLOYEE_ROLES.join(', ')}`);
    }
  }

  if (body.status !== undefined) {
    const status = asString(body.status) as EmployeeStatus;
    if (EMPLOYEE_STATUSES.includes(status)) {
      data.status = status;
    } else {
      errors.push(`status must be one of: ${EMPLOYEE_STATUSES.join(', ')}`);
    }
  }

  for (const key of ['name', 'email', 'phone', 'department'] as const) {
    if (body[key] !== undefined && !data[key]) {
      errors.push(`${key} cannot be empty`);
    }
  }

  return { errors, data };
};
