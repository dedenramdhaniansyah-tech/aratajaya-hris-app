export type UserRole =
  | 'GM/Direksi'
  | 'Head HRD'
  | 'HRD Staff'
  | 'Supervisor'
  | 'CFO'
  | 'Finance'
  | 'IT Admin'
  | 'Employee';

export type CompanyId =
  | 'HOLDING'
  | 'AJM'
  | 'AML'
  | 'KJN'
  | 'AOZORA';

export type MenuKey =
  | 'dashboard'
  | 'employees'
  | 'org-chart'
  | 'attendance'
  | 'leave'
  | 'payroll'
  | 'sigap'
  | 'approvals';

export type TradeChannel = 'HO' | 'GT' | 'MT' | 'Logistik' | 'Luck Milk';

export type AozoraUnitFilter = 'ALL' | 'MT' | 'LUCK_MILK';

export interface CompanyInfo {
  id: CompanyId;
  name: string;
  shortName: string;
  sector: string;
  headquarters: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  hasLuckMilkRule?: boolean;
}

export interface SigapScores {
  sigap: number;       // S - Sigap & Solutif
  integritas: number;  // I - Integritas
  gigih: number;       // G - Gigih Capai Target
  adaptif: number;     // A - Adaptif & Kolaboratif
  profesional: number; // P - Profesional & Disiplin
}

export interface Employee {
  id: string;
  nip: string;
  name: string;
  companyId: CompanyId;
  position: string;
  level: 'GM/Direksi' | 'SM' | 'ASM' | 'SPV' | 'Sales' | 'Staff' | 'Head';
  department: string;
  channel: TradeChannel;
  brandUnit?: string;
  reportsToId: string | null;
  status: 'Aktif' | 'Cuti' | 'Vacant';
  joinDate: string;
  email: string;
  phone: string;
  baseSalary: number;
  allowance: number;
  bpjsDeduction: number;
  leaveQuotaAnnual: number;
  leaveUsedAnnual: number;
  sigap: SigapScores;
  avatarUrl?: string;
  locationArea: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  companyId: CompanyId;
  position: string;
  channel: TradeChannel;
  date: string;
  clockIn: string; // HH:mm
  clockOut: string | null;
  shiftStart: string; // 08:00
  lateMinutes: number; // >10 triggers Rp5.000 penalty
  penaltyAmount: number;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  locationLabel: string;
  selfieUrl: string;
  verificationStatus: 'Terverifikasi' | 'Menunggu Verifikasi' | 'Luar Radius';
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  companyId: CompanyId;
  position: string;
  channel: TradeChannel;
  brandUnit?: string;
  type: 'Cuti Tahunan' | 'Izin Sakit' | 'Izin Khusus' | 'Dinas Luar';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  approvalRoute: string[];
  currentApproverRole: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  submittedAt: string;
  notes?: string;
}

export interface PayrollAdjustmentInput {
  lateOver10Count?: number;
  fullWeeksMet: boolean;
  sickLetterConvertedToLeave: boolean;
  reserveIncomeLabel: string;
  reserveIncomeAmount: number;
  salesIncentive: number;
  salesBonus: number;
  overtimePay: number;
  deliveryPointPay: number;
  kasbonDeduction: number;
  stSpFakturDeduction: number;
  returnPenaltyDeduction: number;
}

export interface PayrollItem {
  employeeId: string;
  nip: string;
  employeeName: string;
  companyId: CompanyId;
  position: string;
  channel: TradeChannel;
  brandUnit?: string;
  periodLabel: string; // e.g. "3 Des 2026 - 2 Jan 2027"
  paydayDate: string;  // e.g. "6 Jan 2027"

  // 1. Pendapatan Otomatis
  baseSalary: number;
  dailyAllowance: number;
  bpjsAllowance: number;
  attendanceBonus: number;
  fullWeeksMet: boolean;
  sickLetterConvertedToLeave: boolean;
  positionAllowance: number;
  otherAllowance: number;
  reserveIncomeLabel: string;
  reserveIncomeAmount: number;
  totalAutoEarnings: number;

  // 2. Pendapatan Manual
  salesIncentive: number;
  salesBonus: number;
  overtimePay: number;
  deliveryPointPay: number;
  totalManualEarnings: number;

  totalGrossEarnings: number;
  allowance: number; // Kompatibilitas agregat tunjangan & pendapatan tambahan

  // 3. Potongan Otomatis
  lateOver10Count: number;
  latePenaltyPerIncident: number; // 5000
  totalLatePenalty: number;
  bpjsKesehatanDeduction: number;
  bpjsTkDeduction: number;
  pph21Deduction: number;
  totalAutoDeductions: number;
  bpjsDeduction: number; // Kompatibilitas total premi BPJS

  // 4. Potongan Manual
  kasbonAmount: number; // Pinjaman/Kasbon [NEEDS CONFIRMATION]
  stSpFakturDeduction: number;
  returnPenaltyDeduction: number;
  totalManualDeductions: number;

  totalDeductions: number;
  netSalary: number;
  financeStatus: 'Terhitung' | 'Diverifikasi Finance' | 'Disetujui CFO';
}

export interface ApprovalItem {
  id: string;
  category: 'Cuti & Izin' | 'Absensi GPS' | 'Payroll Periode 3-2' | 'Rekrutmen / Struktur';
  title: string;
  description: string;
  companyId: CompanyId;
  channel?: TradeChannel;
  brandUnit?: string;
  requesterName: string;
  requesterPosition: string;
  routeSummary: string;
  requiredRoles: UserRole[];
  createdAt: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  decisionNote?: string;
  linkedLeaveId?: string;
  linkedAttendanceId?: string;
}

export type PayrollSubTab =
  | 'payroll-dashboard'
  | 'payroll-input'
  | 'payroll-calculation'
  | 'payroll-result'
  | 'payroll-approval'
  | 'payslip-management'
  | 'payroll-history'
  | 'payroll-settings'
  | 'database-architecture';

export interface PayrollRuleParam {
  id: string;
  name: string;
  category:
    | 'Aturan Tetap'
    | 'Pendapatan Otomatis'
    | 'Pendapatan Manual'
    | 'Potongan Otomatis'
    | 'Potongan Manual'
    | 'Kehadiran & Denda';
  value: string;
  status: 'CONFIRMED' | 'NEEDS_CONFIRMATION';
  notes: string;
}

export interface PayrollHistorySnapshot {
  id: string;
  periodLabel: string;
  paydayDate: string;
  timezone: 'Asia/Jakarta';
  companySummary: {
    companyId: CompanyId;
    label: string;
    headcount: number;
    totalGross: number;
    totalLateIncidents: number;
    totalLatePenalty: number;
    totalKasbon: number;
    totalNet: number;
  }[];
  disbursedAt: string;
  approvedBy: string;
  isSimulation: true;
}

export interface PostgresColumnSpec {
  name: string;
  type: string;
  keyType?: 'PK' | 'FK' | 'UK';
  references?: string;
  note: string;
}

export interface PostgresTableSpec {
  order: number;
  name: string;
  domain:
    | 'Organisasi & Akses'
    | 'Master Karyawan'
    | 'Absensi & Cuti'
    | 'Payroll Engine'
    | 'Approval, Slip & Audit';
  description: string;
  rowCountSim: number;
  privacyRule: string;
  constraints: string[];
  columns: PostgresColumnSpec[];
}

export interface AuditSetting {
  id: string;
  label: string;
  category: 'Geofence GPS' | 'Kebijakan Payroll' | 'Akses Peran';
  value: string;
  updatedBy: string;
  updatedAt: string;
}
