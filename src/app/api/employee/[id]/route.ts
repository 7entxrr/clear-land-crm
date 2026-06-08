import { NextRequest, NextResponse } from 'next/server';
import { deleteEmployee, getEmployee, updateEmployee } from '@/lib/firestore/employees';
import {
  buildUpdateEmployeePayload,
  employeeToJson,
  type EmployeePayload,
} from '@/app/api/employee/utils';

type EmployeeRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: EmployeeRouteContext) {
  try {
    const { id } = await context.params;
    const employee = await getEmployee(id);

    if (!employee) {
      return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    }

    return NextResponse.json({ employee: employeeToJson(employee) });
  } catch (error) {
    console.error('Error loading employee:', error);
    return NextResponse.json({ error: 'Failed to load employee' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: EmployeeRouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as EmployeePayload;
    const { errors, data } = buildUpdateEmployeePayload(body);

    if (errors.length > 0) {
      return NextResponse.json({ errors }, { status: 400 });
    }

    await updateEmployee(id, data);
    const employee = await getEmployee(id);

    if (!employee) {
      return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    }

    return NextResponse.json({ employee: employeeToJson(employee) });
  } catch (error) {
    console.error('Error updating employee:', error);
    return NextResponse.json({ error: 'Failed to update employee' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: EmployeeRouteContext) {
  try {
    const { id } = await context.params;
    await deleteEmployee(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting employee:', error);
    return NextResponse.json({ error: 'Failed to delete employee' }, { status: 500 });
  }
}
