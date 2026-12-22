import { supabase } from './supabase';

export interface SupabaseEmployeeRow {
  id: string;
  employee_code: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: string | null;
  company_id: string | null;
  company_name?: string | null;
  company_code?: string | null;
  position_title?: string | null;
  department_name?: string | null;
}

export async function fetchEmployeesFromSupabase(): Promise<SupabaseEmployeeRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('employees')
    .select(
      `
      id,
      employee_code,
      full_name,
      email,
      phone,
      status,
      company_id,
      companies:company_id (
        name,
        code
      )
    `
    )
    .order('full_name', { ascending: true });

  if (error) {
    console.error('Supabase employees fetch error:', error.message);
    return [];
  }

  return (data ?? []).map((row: any) => ({
    id: row.id,
    employee_code: row.employee_code ?? null,
    full_name: row.full_name,
    email: row.email ?? null,
    phone: row.phone ?? null,
    status: row.status ?? null,
    company_id: row.company_id ?? null,
    company_name: row.companies?.name ?? null,
    company_code: row.companies?.code ?? null,
  }));
}
