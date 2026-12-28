import { buildApprovalChain, type ApprovalStep } from "./approvalChain";
import { resolveCheckOutTime } from "./shiftSchedule";

export interface ExcelEmployeeInput {
  nik: string;
  fullName: string;
  entity: string;
  unit: string;
  department: string;
  position: string;
  status: string;
  phone?: string;
  bankName?: string;
  bankAccount?: string | null;
  bankHolder?: string | null;
  workLocation: string;
  polaShift: string;
  checkInSenJum: string;
  checkInSabtu: string;
  workCategory: string;
  approvalRaw: {
    l1?: string | null;
    l2?: string | null;
    l3?: string | null;
    l4?: string | null;
    l5?: string | null;
    l6?: string | null;
    l7?: string | null;
  };
  dailyAllowance?: number | null;
  baseSalary?: number | null;
}

export interface MappedEmployeeRecord {
  nik: string;
  full_name: string;
  entity: string;
  unit: string;
  department: string;
  position: string;
  status: string;
  phone: string;
  bank_name: string;
  bank_account: string | null;
  bank_holder: string | null;
  has_bank_account: boolean;
  work_location: string;
  pola_shift: string;
  jam_masuk_sen_jum: string;
  jam_masuk_sabtu: string;
  jam_pulang_sen_jum: string;
  jam_pulang_sabtu: string;
  kategori_jam_kerja: string;
  approval_chain: ApprovalStep[];
  base_salary: number;
  daily_allowance: number | null;
  warnings: string[];
}

export function normalizeNikKey(raw: string | number): string {
  return String(raw ?? "").replace(/\D+/g, "").trim();
}

export function mapExcelEmployeeToRecord(
  input: ExcelEmployeeInput
): MappedEmployeeRecord {
  const nik = normalizeNikKey(input.nik);
  const warnings: string[] = [];

  const bankAccount = input.bankAccount?.trim() || null;
  const bankHolder = input.bankHolder?.trim() || null;
  if (!bankAccount) {
    warnings.push("Rekening kosong (aman untuk import, cek sebelum transfer)");
  }

  const dailyAllowance =
    input.dailyAllowance === null ||
    input.dailyAllowance === undefined ||
    Number.isNaN(Number(input.dailyAllowance))
      ? null
      : Number(input.dailyAllowance);

  if (dailyAllowance === null) {
    warnings.push("Uang harian kosong (dipertahankan null agar tidak menimpa data)");
  }

  const senJumOut = resolveCheckOutTime({
    dayOfWeek: 1,
    polaShift: input.polaShift,
    jamMasukSenJum: input.checkInSenJum,
    jamMasukSabtu: input.checkInSabtu,
  });

  const sabtuOut = resolveCheckOutTime({
    dayOfWeek: 6,
    polaShift: input.polaShift,
    jamMasukSenJum: input.checkInSenJum,
    jamMasukSabtu: input.checkInSabtu,
  });

  const approvalChain = buildApprovalChain(input.approvalRaw);

  return {
    nik,
    full_name: input.fullName.trim(),
    entity: input.entity.trim(),
    unit: input.unit.trim(),
    department: input.department.trim(),
    position: input.position.trim(),
    status: input.status.trim() || "Aktif",
    phone: (input.phone ?? "").trim(),
    bank_name: (input.bankName ?? "").trim(),
    bank_account: bankAccount,
    bank_holder: bankHolder,
    has_bank_account: Boolean(bankAccount),
    work_location: input.workLocation.trim(),
    pola_shift: input.polaShift.trim(),
    jam_masuk_sen_jum: input.checkInSenJum.trim(),
    jam_masuk_sabtu: input.checkInSabtu.trim(),
    jam_pulang_sen_jum: senJumOut.checkOut,
    jam_pulang_sabtu: sabtuOut.checkOut,
    kategori_jam_kerja: input.workCategory.trim(),
    approval_chain: approvalChain,
    base_salary: Number(input.baseSalary ?? 0) || 0,
    daily_allowance: dailyAllowance,
    warnings,
  };
}
