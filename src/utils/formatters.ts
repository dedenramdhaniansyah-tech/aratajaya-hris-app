import { CompanyId, Employee, SigapScores, TradeChannel } from '../types/hris';

export const LATE_TOLERANCE_MINUTES = 10;
export const LATE_PENALTY_RUPIAH = 5000;
export const SHIFT_START_TIME = '08:00';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function calculateLateMinutes(clockInTime: string, shiftStart = SHIFT_START_TIME): number {
  const [inH, inM] = clockInTime.split(':').map(Number);
  const [shH, shM] = shiftStart.split(':').map(Number);
  if (Number.isNaN(inH) || Number.isNaN(inM) || Number.isNaN(shH) || Number.isNaN(shM)) {
    return 0;
  }
  const diff = inH * 60 + inM - (shH * 60 + shM);
  return Math.max(0, diff);
}

export function calculateLatePenalty(lateMinutes: number): number {
  return lateMinutes > LATE_TOLERANCE_MINUTES ? LATE_PENALTY_RUPIAH : 0;
}

export function getSigapAverage(sigap: SigapScores): number {
  const total =
    sigap.sigap +
    sigap.integritas +
    sigap.gigih +
    sigap.adaptif +
    sigap.profesional;
  return Math.round((total / 5) * 10) / 10;
}

export function getSigapPredicate(score: number): string {
  if (score >= 90) return 'Sangat Baik (Istimewa)';
  if (score >= 82) return 'Baik (Sesuai Standar)';
  if (score >= 75) return 'Cukup (Perlu Pembinaan)';
  return 'Perlu Perhatian Khusus';
}

export function getReportingPathLabel(
  companyId: CompanyId,
  channel: TradeChannel,
  brandUnit?: string
): {
  steps: string[];
  isLuckMilkBypass: boolean;
  summary: string;
} {
  if (companyId === 'AOZORA' && (channel === 'Luck Milk' || brandUnit === 'Luck Milk' || brandUnit === 'Bisnis Luck Milk')) {
    return {
      steps: ['Sales (Luck Milk)', 'SPV (VACANT — Bypass)', 'ASM (Luck Milk)', 'GM / Direksi'],
      isLuckMilkBypass: true,
      summary: 'Sales -> ASM -> GM/Direksi (SPV Vacant / Jalur Khusus Luck Milk)',
    };
  }
  if (companyId === 'KJN' || (companyId === 'AOZORA' && channel === 'MT') || channel === 'MT') {
    return {
      steps: ['Sales MT', 'SPV MT', 'ASM MT', 'SM MT (KJN & Aozora MT)', 'GM / Direksi'],
      isLuckMilkBypass: false,
      summary: 'Sales -> SPV -> ASM -> SM MT (Lintas Entitas KJN & Aozora Bisnis MT)',
    };
  }
  if (companyId === 'AJM' || companyId === 'AML' || channel === 'GT') {
    return {
      steps: ['Sales GT', 'SPV GT', 'ASM GT', 'SM GT (AJM & AML)', 'GM / Direksi'],
      isLuckMilkBypass: false,
      summary: 'Sales -> SPV -> ASM -> SM GT (Lintas Entitas AJM & AML)',
    };
  }
  if (channel === 'Logistik') {
    return {
      steps: ['Staf Logistik', 'SPV Logistik', 'ASM Operasional', 'GM / Direksi'],
      isLuckMilkBypass: false,
      summary: 'Staf -> SPV Logistik -> ASM -> GM/Direksi',
    };
  }
  return {
    steps: ['Staff', 'Head / Manager', 'GM / Direksi'],
    isLuckMilkBypass: false,
    summary: 'Staff -> Head / Manager -> GM / Direksi',
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function findEmployeeById(employees: Employee[], id: string | null): Employee | undefined {
  if (!id) return undefined;
  return employees.find((e) => e.id === id);
}
