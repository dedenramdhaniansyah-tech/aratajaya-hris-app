import { supabase } from './supabase'; // sesuaikan jika nama file klien supabase berbeda

export async function fetchEmployeesFromSupabase() {
  if (!supabase) return [];
  const { data, error } = await supabase.from('employees').select('*');
  if (error) {
    console.error('fetchEmployeesFromSupabase error:', error);
    return [];
  }
  return data ?? [];
}
