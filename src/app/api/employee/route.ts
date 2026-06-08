import { NextRequest, NextResponse } from 'next/server';
import { createEmployee, getEmployees } from '@/lib/firestore/employees';
import {
  buildCreateEmployeePayload,
  employeeToJson,
  type EmployeePayload,
} from '@/app/api/employee/utils';

export async function GET() {
  try {
    const employees = await getEmployees();
    return NextResponse.json({ employees: employees.map(employeeToJson) });
  } catch (error) {
    console.error('Error loading employees:', error);
    return NextResponse.json({ error: 'Failed to load employees' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as EmployeePayload;
    const { errors, data } = buildCreateEmployeePayload(body);

    if (!data) {
      return NextResponse.json({ errors }, { status: 400 });
    }

    const created = await createEmployee(data);
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (error) {
    console.error('Error creating employee:', error);
    return NextResponse.json({ error: 'Failed to create employee' }, { status: 500 });
  }
}
