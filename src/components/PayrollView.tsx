import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  CheckSquare,
  ClipboardEdit,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  LayoutGrid,
  Lock,
  Play,
  Printer,
  Scissors,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import { COMPANIES } from '../data/mockHrisData';
import {
  ATTENDANCE_BONUS_DEFAULT_RP,
  DEFAULT_PAYROLL_ADJUSTMENT,
  PAYROLL_HISTORY_SNAPSHOTS,
  PAYROLL_RULES_DATA,
} from '../data/payrollArchitectureData';
import {
  AozoraUnitFilter,
  CompanyId,
  PayrollAdjustmentInput,
  PayrollItem,
  PayrollRuleParam,
  PayrollSubTab,
  UserRole,
} from '../types/hris';
import { formatRupiah, LATE_PENALTY_RUPIAH } from '../utils/formatters';
import {
  downloadMultiSlipA4Pdf,
  downloadSingleSlipA4Pdf,
} from '../utils/payslipPdfGenerator';
import { DatabaseArchitectureView } from './DatabaseArchitectureView';

interface PayrollViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  aozoraUnitFilter?: AozoraUnitFilter;
  activeSubTab: PayrollSubTab;
  onChangeSubTab: (tab: PayrollSubTab) => void;
  payrollPeriod: string;
  onChangePeriod: (period: string) => void;
  payrollItems: PayrollItem[];
  payrollSignOff: {
    hrdValidated: boolean;
    financeVerified: boolean;
    cfoApproved: boolean;
  };
  onHrdValidate: () => void;
  onFinanceVerify: () => void;
  onCfoApprove: () => void;
  payrollInputsByEmp: Record<string, PayrollAdjustmentInput>;
  onUpdatePayrollInput: (
    employeeId: string,
    patch: Partial<PayrollAdjustmentInput>
  ) => void;
  lastCalculatedAt: string;
  onRunCalculation: () => void;
}

const PERIOD_OPTIONS = [
  {
    id: '3 Des 2026 - 2 Jan 2027',
    label: 'Periode 3 Des 2026 – 2 Jan 2027 (Bayar 6 Jan 2027)',
  },
  {
    id: '3 Nov - 2 Des 2026',
    label: 'Periode 3 Nov – 2 Des 2026 (Bayar 6 Des 2026)',
  },
];

export const PAYROLL_SUB_TABS: {
  id: PayrollSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'payroll-dashboard', label: 'Payroll Dashboard', icon: LayoutGrid },
  { id: 'payroll-input', label: 'Payroll Input Center', icon: ClipboardEdit },
  { id: 'payroll-calculation', label: 'Payroll Calculation', icon: Calculator },
  { id: 'payroll-result', label: 'Payroll Result', icon: FileSpreadsheet },
  { id: 'payroll-approval', label: 'Payroll Approval', icon: ShieldCheck },
  { id: 'payslip-management', label: 'Payslip Management', icon: FileText },
  { id: 'payroll-history', label: 'Payroll History', icon: History },
  { id: 'payroll-settings', label: 'Payroll Settings', icon: Settings2 },
  { id: 'database-architecture', label: 'Database Architecture', icon: Database },
];

const SimulationBadge = () => (
  <span className="inline-block rounded-md border border-[#D4AF37]/50 bg-[#FBF8EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11] whitespace-nowrap">
    SIMULASI
  </span>
);

const NeedsConfirmationBadge = ({ label = '[NEEDS CONFIRMATION]' }: { label?: string }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 whitespace-nowrap">
    <ShieldAlert className="h-3 w-3 shrink-0" />
    <span>{label}</span>
  </span>
);

export const PayrollView: React.FC<PayrollViewProps> = ({
  selectedRole,
  selectedCompany,
  aozoraUnitFilter = 'ALL',
  activeSubTab,
  onChangeSubTab,
  payrollPeriod,
  onChangePeriod,
  payrollItems,
  payrollSignOff,
  onHrdValidate,
  onFinanceVerify,
  onCfoApprove,
  payrollInputsByEmp,
  onUpdatePayrollInput,
  lastCalculatedAt,
  onRunCalculation,
}) => {
  const [selectedSlipEmployeeId, setSelectedSlipEmployeeId] = useState<string | null>(null);
  const [rules, setRules] = useState<PayrollRuleParam[]>(PAYROLL_RULES_DATA);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string>(
    PAYROLL_HISTORY_SNAPSHOTS[0].id
  );
  const [inputMode, setInputMode] = useState<'MANUAL_EARNINGS' | 'ATTENDANCE_RESERVE' | 'MANUAL_DEDUCTIONS'>(
    'MANUAL_EARNINGS'
  );
  const [settingsFilter, setSettingsFilter] = useState<
    'ALL' | 'CONFIRMED' | 'NEEDS_CONFIRMATION'
  >('ALL');
  const [payslipLayoutMode, setPayslipLayoutMode] = useState<'INDIVIDUAL' | 'A4_MULTI'>(
    'INDIVIDUAL'
  );
  const [slipsPerSheet, setSlipsPerSheet] = useState<2 | 4>(2);
  const [excludedA4Ids, setExcludedA4Ids] = useState<Record<string, boolean>>({});

  const companyName =
    COMPANIES.find((c) => c.id === selectedCompany)?.name ?? 'Grup Aratajaya';

  // GM/Direksi strictly sees aggregate entity/unit totals ONLY (no individual salary details)
  const isExecutiveAggregateOnly =
    selectedRole === 'GM/Direksi' ||
    selectedRole === 'IT Admin' ||
    selectedRole === 'Supervisor';

  // Employee role sees only their own slip (Dimas Prasetyo or first item in scope)
  const visibleRows = useMemo(() => {
    if (selectedRole === 'Employee') {
      const own = payrollItems.find((p) => p.employeeId === 'EMP-Z02') ?? payrollItems[0];
      return own ? [own] : [];
    }
    return payrollItems;
  }, [payrollItems, selectedRole]);

  // Keep modal slip reactive when Input Center changes values
  const selectedSlip = useMemo(() => {
    if (!selectedSlipEmployeeId) return null;
    return visibleRows.find((r) => r.employeeId === selectedSlipEmployeeId) ?? null;
  }, [visibleRows, selectedSlipEmployeeId]);

  // Aggregate summary grouped by CompanyId & Aozora Business Unit (used for GM/Direksi view)
  const aggregateByCompany = useMemo(() => {
    const groups = new Map<
      string,
      {
        groupKey: string;
        companyName: string;
        unitLabel: string;
        headcount: number;
        totalAutoEarnings: number;
        totalManualEarnings: number;
        totalGross: number;
        totalLateCount: number;
        totalAutoDeductions: number;
        totalManualDeductions: number;
        totalKasbon: number;
        totalNet: number;
      }
    >();

    payrollItems.forEach((item) => {
      const isAozora = item.companyId === 'AOZORA';
      const unitLabel = isAozora
        ? item.channel === 'MT'
          ? 'Bisnis MT (Modern Trade)'
          : 'Bisnis Luck Milk'
        : `Periode ${payrollPeriod}`;
      const groupKey = isAozora ? `AOZORA-${item.channel}` : item.companyId;
      const existing = groups.get(groupKey);
      const cName =
        COMPANIES.find((c) => c.id === item.companyId)?.name ?? item.companyId;

      if (existing) {
        existing.headcount += 1;
        existing.totalAutoEarnings += item.totalAutoEarnings;
        existing.totalManualEarnings += item.totalManualEarnings;
        existing.totalGross += item.totalGrossEarnings;
        existing.totalLateCount += item.lateOver10Count;
        existing.totalAutoDeductions += item.totalAutoDeductions;
        existing.totalManualDeductions += item.totalManualDeductions;
        existing.totalKasbon += item.kasbonAmount;
        existing.totalNet += item.netSalary;
      } else {
        groups.set(groupKey, {
          groupKey,
          companyName: isAozora ? `${cName} — ${unitLabel}` : cName,
          unitLabel: isAozora ? `Periode ${payrollPeriod} · ${unitLabel}` : unitLabel,
          headcount: 1,
          totalAutoEarnings: item.totalAutoEarnings,
          totalManualEarnings: item.totalManualEarnings,
          totalGross: item.totalGrossEarnings,
          totalLateCount: item.lateOver10Count,
          totalAutoDeductions: item.totalAutoDeductions,
          totalManualDeductions: item.totalManualDeductions,
          totalKasbon: item.kasbonAmount,
          totalNet: item.netSalary,
        });
      }
    });

    return Array.from(groups.values());
  }, [payrollItems, payrollPeriod]);

  const totalAutoEarnings = visibleRows.reduce((s, p) => s + p.totalAutoEarnings, 0);
  const totalManualEarnings = visibleRows.reduce((s, p) => s + p.totalManualEarnings, 0);
  const totalGrossEarnings = visibleRows.reduce((s, p) => s + p.totalGrossEarnings, 0);
  const totalAutoDeductions = visibleRows.reduce((s, p) => s + p.totalAutoDeductions, 0);
  const totalManualDeductions = visibleRows.reduce((s, p) => s + p.totalManualDeductions, 0);
  const totalDeductions = visibleRows.reduce((s, p) => s + p.totalDeductions, 0);
  const totalLatePenalty = visibleRows.reduce((s, p) => s + p.totalLatePenalty, 0);
  const totalLateIncidents = visibleRows.reduce((s, p) => s + p.lateOver10Count, 0);
  const totalSalesIncentive = visibleRows.reduce((s, p) => s + p.salesIncentive, 0);
  const totalNet = visibleRows.reduce((s, p) => s + p.netSalary, 0);

  const canEditInputs =
    selectedRole === 'Finance' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'IT Admin';
  const canHrdValidate = selectedRole === 'Head HRD' || selectedRole === 'HRD Staff';
  const canFinanceVerify = selectedRole === 'Finance' || selectedRole === 'CFO';
  const canCfoApprove = selectedRole === 'CFO';
  const canPrintSingleSlip =
    selectedRole === 'CFO' || selectedRole === 'Head HRD' || selectedRole === 'Employee';
  const canPrintMultiSlipA4 = selectedRole === 'CFO';
  const canExportCsv =
    selectedRole === 'Finance' || selectedRole === 'CFO' || selectedRole === 'Head HRD';
  const canEditSettings =
    selectedRole === 'IT Admin' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'Finance' ||
    selectedRole === 'CFO';

  const activePayslipLayout = canPrintMultiSlipA4 ? payslipLayoutMode : 'INDIVIDUAL';

  const selectedA4Slips = useMemo(
    () => visibleRows.filter((item) => !excludedA4Ids[item.employeeId]),
    [visibleRows, excludedA4Ids]
  );

  const a4Pages = useMemo(() => {
    const pages: PayrollItem[][] = [];
    for (let i = 0; i < selectedA4Slips.length; i += slipsPerSheet) {
      pages.push(selectedA4Slips.slice(i, i + slipsPerSheet));
    }
    return pages;
  }, [selectedA4Slips, slipsPerSheet]);

  const toggleA4Employee = (employeeId: string) => {
    setExcludedA4Ids((prev) => ({
      ...prev,
      [employeeId]: !prev[employeeId],
    }));
  };

  const selectAllA4 = () => setExcludedA4Ids({});

  const clearAllA4 = () => {
    const next: Record<string, boolean> = {};
    visibleRows.forEach((r) => {
      next[r.employeeId] = true;
    });
    setExcludedA4Ids(next);
  };

  const selectOnlyWithSalesIncentiveA4 = () => {
    const next: Record<string, boolean> = {};
    visibleRows.forEach((r) => {
      if (r.salesIncentive <= 0) {
        next[r.employeeId] = true;
      }
    });
    setExcludedA4Ids(next);
  };

  const unconfirmedCount = rules.filter((r) => r.status === 'NEEDS_CONFIRMATION').length;

  const handleDownloadCsv = () => {
    const header = [
      'Status_Data',
      'Zona_Waktu',
      'NIP',
      'Nama',
      'Perusahaan',
      'Jabatan',
      'Periode',
      'Tgl Bayar',
      'Gaji_Pokok',
      'Uang_Harian',
      'BPJS_Perusahaan',
      'Bonus_Absensi',
      'Tunjangan_Jabatan',
      'Tunjangan_Lainnya',
      'Cadangan_DB_Label',
      'Cadangan_DB_Nominal',
      'Insentif_Penjualan',
      'Bonus_Penjualan',
      'Lemburan',
      'Point_Delivery',
      'Total_Pendapatan_Bruto',
      'Potongan_Telat_Over10m',
      'Premi_BPJS_Kesehatan',
      'Premi_BPJS_TK',
      'PPh_21',
      'Pinjaman_Kasbon_NEEDS_CONFIRMATION',
      'ST_SP_Faktur',
      'Denda_Retur',
      'Total_Potongan',
      'Gaji_Bersih',
    ].join(',');
    const rows = visibleRows.map((item) =>
      [
        'SIMULASI',
        'Asia/Jakarta',
        item.nip,
        `"${item.employeeName}"`,
        item.companyId,
        `"${item.position}"`,
        `"${item.periodLabel}"`,
        `"${item.paydayDate}"`,
        item.baseSalary,
        item.dailyAllowance,
        item.bpjsAllowance,
        item.attendanceBonus,
        item.positionAllowance,
        item.otherAllowance,
        `"${item.reserveIncomeLabel}"`,
        item.reserveIncomeAmount,
        item.salesIncentive,
        item.salesBonus,
        item.overtimePay,
        item.deliveryPointPay,
        item.totalGrossEarnings,
        item.totalLatePenalty,
        item.bpjsKesehatanDeduction,
        item.bpjsTkDeduction,
        item.pph21Deduction,
        item.kasbonAmount,
        item.stSpFakturDeduction,
        item.returnPenaltyDeduction,
        item.totalDeductions,
        item.netSalary,
      ].join(',')
    );
    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Payroll_SIMULASI_Aratajaya_${selectedCompany}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderPolicyBanner = () => (
    <section className="rounded-xl border border-[#0B1F3A]/10 bg-[#0B1F3A] p-6 text-white">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#D4AF37]">
            <span>Kebijakan Penggajian Resmi · {companyName}</span>
            {selectedCompany === 'AOZORA' && aozoraUnitFilter !== 'ALL' && (
              <span>
                ·{' '}
                {aozoraUnitFilter === 'MT'
                  ? 'Unit 1: Bisnis MT (Modern Trade)'
                  : 'Unit 2: Bisnis Luck Milk'}
              </span>
            )}
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#D4AF37]">
              SIMULASI
            </span>
          </div>
          <h2 className="mt-1.5 text-xl font-bold tracking-tight">
            Payroll Periode 3 s.d. 2 · Pembayaran Tanggal 6
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            <span className="font-mono text-white">Zona Waktu: Asia/Jakarta (WIB)</span>
            <span aria-hidden="true">·</span>
            <span>Cut-off: Tgl 3 s.d. 2</span>
            <span aria-hidden="true">·</span>
            <span>Bayar: Tgl 6</span>
            <span aria-hidden="true">·</span>
            <span>Telat &gt;10 Menit = Rp5.000</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-semibold">
              Kasbon Manual [NEEDS CONFIRMATION · Sebelumnya Tanpa Kasbon Rp0]
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={payrollPeriod}
            onChange={(e) => onChangePeriod(e.target.value)}
            aria-label="Pilih Periode Payroll"
            className="rounded-lg border border-white/20 bg-[#122B4D] px-3 py-2 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {canExportCsv && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );

  const renderInteractiveSubNav = () => (
    <section className="rounded-xl border border-slate-200/80 bg-white p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {PAYROLL_SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                isActive
                  ? tab.id === 'database-architecture'
                    ? 'bg-[#D4AF37] text-[#0B1F3A]'
                    : 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1F3A]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  isActive
                    ? tab.id === 'database-architecture'
                      ? 'text-[#0B1F3A]'
                      : 'text-[#D4AF37]'
                    : 'text-slate-400'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  const renderExecutivePrivacyBanner = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-6 py-4 text-xs text-slate-600">
      <div className="flex items-center gap-3">
        <Lock className="h-4 w-4 shrink-0 text-[#B59024]" />
        <span>
          <strong className="text-[#0B1F3A]">Perlindungan Privasi Kompensasi:</strong> Peran{' '}
          <strong>{selectedRole}</strong> hanya menampilkan ringkasan agregat per entitas/unit tanpa rincian gaji maupun slip gaji individu karyawan.
        </span>
      </div>
      <SimulationBadge />
    </div>
  );

  const renderAggregateTable = (title: string) => (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-bold text-[#0B1F3A]">{title}</h3>
          <SimulationBadge />
        </div>
        <span className="font-mono text-xs text-slate-500">Asia/Jakarta · Periode 3–2</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
              <th className="py-3.5 pl-6 pr-4">Entitas / Unit Bisnis</th>
              <th className="py-3.5 px-4 text-right">Penerima</th>
              <th className="py-3.5 px-4 text-right">Pend. Otomatis</th>
              <th className="py-3.5 px-4 text-right">Pend. Manual</th>
              <th className="py-3.5 px-4 text-right">Pot. Otomatis</th>
              <th className="py-3.5 px-4 text-right">Pot. Manual</th>
              <th className="py-3.5 px-4 text-right">Total Bersih</th>
              <th className="py-3.5 pl-4 pr-6 text-right">Otorisasi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {aggregateByCompany.map((grp) => (
              <tr key={grp.groupKey} className="hover:bg-slate-50/80">
                <td className="py-4 pl-6 pr-4">
                  <div className="font-semibold text-[#0B1F3A]">{grp.companyName}</div>
                  <div className="text-xs text-slate-500">{grp.unitLabel}</div>
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                  {grp.headcount} org
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-[#0B1F3A]">
                  {formatRupiah(grp.totalAutoEarnings)}
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-[#8B6B11]">
                  {formatRupiah(grp.totalManualEarnings)}
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-rose-700">
                  -{formatRupiah(grp.totalAutoDeductions)}
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs tabular-nums text-rose-700">
                  {grp.totalManualDeductions > 0
                    ? `-${formatRupiah(grp.totalManualDeductions)}`
                    : 'Rp0'}
                </td>
                <td className="py-4 px-4 text-right font-mono text-xs font-bold tabular-nums text-[#0B1F3A]">
                  {formatRupiah(grp.totalNet)}
                </td>
                <td className="py-4 pl-4 pr-6 text-right">
                  {payrollSignOff.cfoApproved ? (
                    <span className="inline-block rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                      Disetujui CFO
                    </span>
                  ) : payrollSignOff.financeVerified ? (
                    <span className="inline-block rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                      Menunggu CFO
                    </span>
                  ) : (
                    <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      Proses Finance
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderIndividualTable = (showSlipButton: boolean) => (
    <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
      <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-bold text-[#0B1F3A]">
            {selectedRole === 'Employee'
              ? 'Rincian Payroll Pribadi'
              : `Payroll Result Karyawan (${visibleRows.length})`}
          </h3>
          <SimulationBadge />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NeedsConfirmationBadge />
          <span className="text-xs text-slate-500">Transfer tanggal 6 · Asia/Jakarta</span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
              <th className="py-3.5 pl-6 pr-4">Karyawan &amp; NIP</th>
              <th className="py-3.5 px-3 text-right">Pend. Otomatis*</th>
              <th className="py-3.5 px-3 text-right">Insentif Penjualan</th>
              <th className="py-3.5 px-3 text-right">Pend. Manual Lain</th>
              <th className="py-3.5 px-3 text-right">Pot. Otomatis</th>
              <th className="py-3.5 px-3 text-right">Pot. Manual*</th>
              <th className="py-3.5 px-3 text-right">Gaji Bersih</th>
              {showSlipButton && <th className="py-3.5 pl-3 pr-6 text-right">Slip Gaji</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.map((item) => {
              const otherManual = item.salesBonus + item.overtimePay + item.deliveryPointPay;
              const hasReserve =
                item.reserveIncomeAmount > 0 || item.reserveIncomeLabel.trim() !== '';
              return (
                <tr key={item.employeeId} className="hover:bg-slate-50/80">
                  <td className="py-4 pl-6 pr-4">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0B1F3A]">
                      <span>{item.employeeName}</span>
                      {hasReserve && (
                        <span className="rounded bg-[#FBF8EE] border border-[#D4AF37]/40 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#8B6B11]">
                          +CADANGAN DB
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {item.nip} · {item.companyId} (
                      {item.companyId === 'AOZORA'
                        ? item.channel === 'MT'
                          ? 'Bisnis MT'
                          : 'Bisnis Luck Milk'
                        : item.channel}
                      )
                    </div>
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs tabular-nums text-[#0B1F3A]">
                    <div>{formatRupiah(item.totalAutoEarnings)}</div>
                    <div className="text-[10px] text-slate-500">
                      {item.fullWeeksMet
                        ? item.sickLetterConvertedToLeave
                          ? 'Bonus Absen: Penuh (Sakit→Cuti)'
                          : 'Bonus Absen: Minggu Penuh'
                        : 'Bonus Absen: Rp0 (Tdk Penuh)'}
                    </div>
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs font-semibold tabular-nums text-[#8B6B11]">
                    {item.salesIncentive > 0 ? formatRupiah(item.salesIncentive) : 'Rp0'}
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs tabular-nums text-slate-700">
                    {otherManual > 0 ? formatRupiah(otherManual) : 'Rp0'}
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs tabular-nums text-rose-700">
                    <div>-{formatRupiah(item.totalAutoDeductions)}</div>
                    <div className="text-[10px] text-slate-500">
                      Telat {item.lateOver10Count}× · BPJS &amp; PPh21
                    </div>
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs tabular-nums text-rose-700">
                    {item.totalManualDeductions > 0
                      ? `-${formatRupiah(item.totalManualDeductions)}`
                      : 'Rp0'}
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs font-bold tabular-nums text-emerald-700">
                    {formatRupiah(item.netSalary)}
                  </td>
                  {showSlipButton && (
                    <td className="py-4 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSlipEmployeeId(item.employeeId)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#B59024]" />
                        <span>Slip Gaji</span>
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-3 text-[11px] text-slate-500">
        * Komponen dasar (Gaji Pokok, Uang Harian, BPJS, Bonus Absensi, Tunjangan, PPh 21, dan Pinjaman/Kasbon) bertanda{' '}
        <span className="font-mono font-bold text-amber-800">[NEEDS CONFIRMATION]</span>. Klik{' '}
        <strong className="text-[#0B1F3A]">Slip Gaji</strong> untuk rincian lengkap Pendapatan Otomatis/Manual &amp; Potongan Otomatis/Manual.
      </div>
    </section>
  );

  const selectedHistory =
    PAYROLL_HISTORY_SNAPSHOTS.find((h) => h.id === selectedHistoryId) ??
    PAYROLL_HISTORY_SNAPSHOTS[0];

  const isPrintingCustomSheet =
    (!isExecutiveAggregateOnly && Boolean(selectedSlip)) ||
    (activeSubTab === 'payslip-management' && activePayslipLayout === 'A4_MULTI');

  return (
    <div className="space-y-6">
      <div className={isPrintingCustomSheet ? 'no-print space-y-6' : 'space-y-6'}>
        {renderPolicyBanner()}
        {renderInteractiveSubNav()}
      </div>

      <div className={!isExecutiveAggregateOnly && selectedSlip ? 'no-print space-y-6' : 'space-y-6'}>

      {/* 1. PAYROLL DASHBOARD */}
      {activeSubTab === 'payroll-dashboard' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  1. Pendapatan Otomatis
                </span>
                <SimulationBadge />
              </div>
              <div className="mt-2.5 font-mono text-xl font-bold tabular-nums text-[#0B1F3A]">
                {formatRupiah(totalAutoEarnings)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                Pokok, Harian, BPJS, Bonus Absen, Tunjangan &amp; Cadangan DB
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  2. Pendapatan Manual
                </span>
                <SimulationBadge />
              </div>
              <div className="mt-2.5 font-mono text-xl font-bold tabular-nums text-[#8B6B11]">
                {formatRupiah(totalManualEarnings)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Insentif Penjualan ({formatRupiah(totalSalesIncentive)}), Bonus, Lembur, Delivery
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  3 &amp; 4. Total Potongan
                </span>
                <SimulationBadge />
              </div>
              <div className="mt-2.5 font-mono text-xl font-bold tabular-nums text-rose-700">
                -{formatRupiah(totalDeductions)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Otomatis: -{formatRupiah(totalAutoDeductions)} · Manual: -{formatRupiah(totalManualDeductions)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Total Transfer Bersih (Tgl 6)
                </span>
                <SimulationBadge />
              </div>
              <div className="mt-2.5 font-mono text-xl font-bold tabular-nums text-emerald-700">
                {formatRupiah(totalNet)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {payrollSignOff.cfoApproved
                  ? 'Disetujui CFO · Siap Cair Tgl 6'
                  : payrollSignOff.financeVerified
                  ? 'Diverifikasi Finance · Menunggu CFO'
                  : payrollSignOff.hrdValidated
                  ? 'Tervalidasi HRD · Menunggu Finance'
                  : 'Menunggu Validasi HRD & Finance'}
              </div>
            </div>
          </section>

          {/* Status Readiness & Needs Confirmation Alert */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Alur Eksekusi Siklus Payroll (3 s.d. 2 · Bayar Tgl 6)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Zona waktu acuan: Asia/Jakarta · Kalkulasi terakhir: {lastCalculatedAt}
                  </p>
                </div>
                <SimulationBadge />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
                {[
                  {
                    step: '1. Input Center',
                    desc: 'Insentif, Delivery, Cadangan DB & Potongan',
                    tab: 'payroll-input' as PayrollSubTab,
                  },
                  {
                    step: '2. Calculation',
                    desc: '4 Grup Pendapatan & Potongan Otomatis/Manual',
                    tab: 'payroll-calculation' as PayrollSubTab,
                  },
                  {
                    step: '3. Approval',
                    desc: payrollSignOff.cfoApproved ? 'Disetujui CFO' : 'Menunggu Otorisasi',
                    tab: 'payroll-approval' as PayrollSubTab,
                  },
                  {
                    step: '4. Slip Gaji Tgl 6',
                    desc: 'Slip SIMULASI & Arsip History',
                    tab: 'payslip-management' as PayrollSubTab,
                  },
                ].map((item) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => onChangeSubTab(item.tab)}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-[#0B1F3A]/40 hover:bg-white"
                  >
                    <div className="font-bold text-[#0B1F3A]">{item.step}</div>
                    <div className="mt-1 text-[11px] text-slate-600">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-6 lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <NeedsConfirmationBadge />
                  <span className="font-mono text-xs font-bold text-amber-900">
                    {unconfirmedCount} Parameter
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#0B1F3A]">
                  Konfirmasi Kebijakan Kasbon &amp; Parameter Belum Final
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  Kebijakan sebelumnya menetapkan <strong>Tanpa Kasbon (Rp0)</strong>, namun kategori Potongan Manual menyertakan <strong>Pinjaman/Kasbon</strong> (ditandai{' '}
                  <span className="font-mono font-semibold">[NEEDS CONFIRMATION]</span>), bersama tarif Uang Harian, Bonus Absensi, BPJS Kesehatan/TK, dan PPh 21.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSubTab('payroll-settings')}
                className="mt-4 inline-flex items-center justify-center rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
              >
                Tinjau di Payroll Settings
              </button>
            </div>
          </section>

          {renderAggregateTable('Ringkasan Agregat Payroll per Entitas & Unit')}
        </div>
      )}

      {/* 2. PAYROLL INPUT CENTER */}
      {activeSubTab === 'payroll-input' && (
        <div className="space-y-5">
          {isExecutiveAggregateOnly ? (
            <>
              {renderExecutivePrivacyBanner()}
              <section className="rounded-xl border border-slate-200/80 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Ringkasan Input Variabel &amp; Penyesuaian (Agregat)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Input komponen individu (Insentif Penjualan, Lemburan, Point Delivery, Kolom Cadangan DB, ST/SP/Faktur, Retur, &amp; Kasbon) dikelola oleh HRD &amp; Finance.
                    </p>
                  </div>
                  <SimulationBadge />
                </div>
                {renderAggregateTable('Rekap Input Variabel per Entitas (SIMULASI)')}
              </section>
            </>
          ) : (
            <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
              <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-[#0B1F3A]">
                      Payroll Input Center — Periode 3 s.d. 2 (Asia/Jakarta)
                    </h3>
                    <SimulationBadge />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Kelola Pendapatan Manual, syarat minggu penuh Bonus Absensi, Kolom Cadangan DB (otomatis ke Slip Gaji), dan Potongan Manual.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {[
                    { id: 'MANUAL_EARNINGS', label: '1. Pendapatan Manual' },
                    { id: 'ATTENDANCE_RESERVE', label: '2. Bonus Absensi & Cadangan DB' },
                    { id: 'MANUAL_DEDUCTIONS', label: '3. Potongan Manual' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setInputMode(
                          tab.id as 'MANUAL_EARNINGS' | 'ATTENDANCE_RESERVE' | 'MANUAL_DEDUCTIONS'
                        )
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        inputMode === tab.id
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-slate-600 hover:text-[#0B1F3A]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {inputMode === 'MANUAL_EARNINGS' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                        <th className="py-3.5 pl-6 pr-4">Karyawan &amp; Entitas</th>
                        <th className="py-3.5 px-3 text-right">Insentif Penjualan</th>
                        <th className="py-3.5 px-3 text-right">Bonus Penjualan</th>
                        <th className="py-3.5 px-3 text-right">Lemburan</th>
                        <th className="py-3.5 px-3 text-right">Point Delivery</th>
                        <th className="py-3.5 pl-3 pr-6 text-right">Subtotal Pend. Manual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleRows.map((item) => {
                        const adj = payrollInputsByEmp[item.employeeId] ?? DEFAULT_PAYROLL_ADJUSTMENT;
                        return (
                          <tr key={item.employeeId} className="hover:bg-slate-50/80">
                            <td className="py-3.5 pl-6 pr-4">
                              <div className="font-semibold text-[#0B1F3A]">{item.employeeName}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {item.nip} · {item.companyId}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                disabled={!canEditInputs}
                                value={adj.salesIncentive}
                                onChange={(e) =>
                                  onUpdatePayrollInput(item.employeeId, {
                                    salesIncentive: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                aria-label={`Insentif Penjualan ${item.employeeName}`}
                                className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                disabled={!canEditInputs}
                                value={adj.salesBonus}
                                onChange={(e) =>
                                  onUpdatePayrollInput(item.employeeId, {
                                    salesBonus: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                aria-label={`Bonus Penjualan ${item.employeeName}`}
                                className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                disabled={!canEditInputs}
                                value={adj.overtimePay}
                                onChange={(e) =>
                                  onUpdatePayrollInput(item.employeeId, {
                                    overtimePay: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                aria-label={`Lemburan ${item.employeeName}`}
                                className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                disabled={!canEditInputs}
                                value={adj.deliveryPointPay}
                                onChange={(e) =>
                                  onUpdatePayrollInput(item.employeeId, {
                                    deliveryPointPay: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                aria-label={`Point Delivery ${item.employeeName}`}
                                className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-3.5 pl-3 pr-6 text-right font-mono font-bold tabular-nums text-[#8B6B11]">
                              {formatRupiah(item.totalManualEarnings)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {inputMode === 'ATTENDANCE_RESERVE' && (
                <div>
                  <div className="border-b border-slate-100 bg-[#FBF8EE]/60 px-6 py-3 text-xs text-slate-700">
                    <strong>Aturan Bonus Absensi &amp; Kolom Cadangan DB:</strong> Bonus Absensi (simulasi {formatRupiah(ATTENDANCE_BONUS_DEFAULT_RP)}{' '}
                    <span className="font-mono font-bold text-amber-800">[NEEDS CONFIRMATION]</span>) diberikan jika syarat <strong>minggu penuh</strong> terpenuhi; jika tidak penuh maka <strong>Rp0</strong>; sakit dengan surat sakit mengikuti aturan <strong>konversi ke cuti</strong>. Kolom Cadangan DB yang diisi otomatis masuk ke <strong>Slip Gaji SIMULASI</strong>.
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                          <th className="py-3.5 pl-6 pr-4">Karyawan</th>
                          <th className="py-3.5 px-3 text-center">Minggu Penuh</th>
                          <th className="py-3.5 px-3 text-center">Surat Sakit → Cuti</th>
                          <th className="py-3.5 px-3 text-right">Bonus Absensi</th>
                          <th className="py-3.5 px-3 text-right">Telat &gt;10m (Kali)</th>
                          <th className="py-3.5 px-3">Kolom Cadangan DB (Label)</th>
                          <th className="py-3.5 pl-3 pr-6 text-right">Nominal Cadangan (Rp)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleRows.map((item) => {
                          const adj =
                            payrollInputsByEmp[item.employeeId] ?? DEFAULT_PAYROLL_ADJUSTMENT;
                          return (
                            <tr key={item.employeeId} className="hover:bg-slate-50/80">
                              <td className="py-3.5 pl-6 pr-4">
                                <div className="font-semibold text-[#0B1F3A]">
                                  {item.employeeName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {item.nip} · {item.companyId}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-center">
                                <button
                                  type="button"
                                  disabled={!canEditInputs}
                                  onClick={() =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      fullWeeksMet: !adj.fullWeeksMet,
                                    })
                                  }
                                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                                    adj.fullWeeksMet
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {adj.fullWeeksMet ? 'Penuh (Dapat)' : 'Tidak Penuh (Rp0)'}
                                </button>
                              </td>
                              <td className="py-3.5 px-3 text-center">
                                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!canEditInputs}
                                    checked={adj.sickLetterConvertedToLeave}
                                    onChange={(e) =>
                                      onUpdatePayrollInput(item.employeeId, {
                                        sickLetterConvertedToLeave: e.target.checked,
                                        fullWeeksMet: e.target.checked ? true : adj.fullWeeksMet,
                                      })
                                    }
                                    className="rounded border-slate-300 text-[#0B1F3A]"
                                  />
                                  <span>Konversi Cuti</span>
                                </label>
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[#0B1F3A]">
                                {formatRupiah(item.attendanceBonus)}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  max={31}
                                  disabled={!canEditInputs}
                                  value={item.lateOver10Count}
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      lateOver10Count: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  aria-label={`Telat ${item.employeeName}`}
                                  className="w-16 rounded-md border border-slate-200 px-2 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                                />
                              </td>
                              <td className="py-3.5 px-3">
                                <input
                                  type="text"
                                  disabled={!canEditInputs}
                                  value={adj.reserveIncomeLabel}
                                  placeholder="Kosong (isi agar masuk slip)"
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      reserveIncomeLabel: e.target.value,
                                    })
                                  }
                                  aria-label={`Label cadangan ${item.employeeName}`}
                                  className="w-48 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-[#0B1F3A] placeholder:text-slate-400 disabled:bg-slate-100"
                                />
                              </td>
                              <td className="py-3.5 pl-3 pr-6 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step={50000}
                                  disabled={!canEditInputs}
                                  value={adj.reserveIncomeAmount}
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      reserveIncomeAmount: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  aria-label={`Nominal cadangan ${item.employeeName}`}
                                  className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {inputMode === 'MANUAL_DEDUCTIONS' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/70 px-6 py-3 text-xs text-amber-900">
                    <span>
                      <strong>Catatan Kebijakan Kasbon:</strong> Aturan awal menetapkan Tanpa Kasbon (Rp0), namun kategori Potongan Manual menyertakan <strong>Pinjaman/Kasbon</strong>. Kolom ini ditandai untuk konfirmasi manajemen.
                    </span>
                    <NeedsConfirmationBadge />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                          <th className="py-3.5 pl-6 pr-4">Karyawan &amp; Entitas</th>
                          <th className="py-3.5 px-3 text-right">
                            Pinjaman / Kasbon [NEEDS CONFIRMATION]
                          </th>
                          <th className="py-3.5 px-3 text-right">ST / SP / Faktur</th>
                          <th className="py-3.5 px-3 text-right">Denda Retur</th>
                          <th className="py-3.5 pl-3 pr-6 text-right">Subtotal Pot. Manual</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleRows.map((item) => {
                          const adj =
                            payrollInputsByEmp[item.employeeId] ?? DEFAULT_PAYROLL_ADJUSTMENT;
                          return (
                            <tr key={item.employeeId} className="hover:bg-slate-50/80">
                              <td className="py-3.5 pl-6 pr-4">
                                <div className="font-semibold text-[#0B1F3A]">
                                  {item.employeeName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {item.nip} · {item.companyId}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step={50000}
                                  disabled={!canEditInputs}
                                  value={adj.kasbonDeduction}
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      kasbonDeduction: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  aria-label={`Kasbon ${item.employeeName}`}
                                  className="w-28 rounded-md border border-amber-300 bg-amber-50/40 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                                />
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step={25000}
                                  disabled={!canEditInputs}
                                  value={adj.stSpFakturDeduction}
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      stSpFakturDeduction: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  aria-label={`ST SP Faktur ${item.employeeName}`}
                                  className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                                />
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  step={10000}
                                  disabled={!canEditInputs}
                                  value={adj.returnPenaltyDeduction}
                                  onChange={(e) =>
                                    onUpdatePayrollInput(item.employeeId, {
                                      returnPenaltyDeduction: Math.max(0, Number(e.target.value)),
                                    })
                                  }
                                  aria-label={`Denda Retur ${item.employeeName}`}
                                  className="w-28 rounded-md border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B1F3A] disabled:bg-slate-100"
                                />
                              </td>
                              <td className="py-3.5 pl-3 pr-6 text-right font-mono font-bold tabular-nums text-rose-700">
                                {item.totalManualDeductions > 0
                                  ? `-${formatRupiah(item.totalManualDeductions)}`
                                  : 'Rp0'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* 3. PAYROLL CALCULATION */}
      {activeSubTab === 'payroll-calculation' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Payroll Calculation Engine (Asia/Jakarta)
                  </h3>
                  <SimulationBadge />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Rumus:{' '}
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    Gaji Bersih = (Pendapatan Otomatis + Pendapatan Manual) - (Potongan Otomatis + Potongan Manual)
                  </span>
                  . Terakhir dihitung:{' '}
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {lastCalculatedAt}
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={onRunCalculation}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>Jalankan Kalkulasi Ulang (SIMULASI)</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0B1F3A]">1. Pendapatan Otomatis</span>
                  <NeedsConfirmationBadge label="DB*" />
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                  {formatRupiah(totalAutoEarnings)}
                </div>
                <p className="text-[11px] text-slate-500">
                  Gaji Pokok, Uang Harian, BPJS, Bonus Absensi, Tunj. Jabatan/Lainnya, + Kolom Cadangan DB
                </p>
              </div>

              <div className="rounded-lg border border-[#D4AF37]/40 bg-[#FBF8EE]/60 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#8B6B11]">2. Pendapatan Manual</span>
                  <SimulationBadge />
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-[#8B6B11]">
                  {formatRupiah(totalManualEarnings)}
                </div>
                <p className="text-[11px] text-slate-600">
                  Insentif Penjualan, Bonus Penjualan, Lemburan, &amp; Point Delivery
                </p>
              </div>

              <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-rose-800">3. Potongan Otomatis</span>
                  <NeedsConfirmationBadge label="BPJS/PPh*" />
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-rose-700">
                  -{formatRupiah(totalAutoDeductions)}
                </div>
                <p className="text-[11px] text-slate-600">
                  Telat &gt;10m ({totalLateIncidents}× @ Rp5rb), Premi BPJS Kes, Premi BPJS TK, PPh 21
                </p>
              </div>

              <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-rose-900">4. Potongan Manual</span>
                  <NeedsConfirmationBadge label="Kasbon*" />
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-rose-800">
                  -{formatRupiah(totalManualDeductions)}
                </div>
                <p className="text-[11px] text-slate-600">
                  Pinjaman/Kasbon [NEEDS CONFIRMATION], ST/SP/Faktur, &amp; Denda Retur
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 text-xs">
              <span className="font-semibold text-emerald-900">
                Total Pendapatan Bruto: <span className="font-mono">{formatRupiah(totalGrossEarnings)}</span> − Total Potongan:{' '}
                <span className="font-mono">{formatRupiah(totalDeductions)}</span>
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-900">
                Net Transfer (Tgl 6): {formatRupiah(totalNet)}
              </span>
            </div>
          </section>

          {isExecutiveAggregateOnly ? (
            <>
              {renderExecutivePrivacyBanner()}
              {renderAggregateTable('Hasil Kalkulasi Agregat per Entitas (SIMULASI)')}
            </>
          ) : (
            renderIndividualTable(false)
          )}
        </div>
      )}

      {/* 4. PAYROLL RESULT */}
      {activeSubTab === 'payroll-result' && (
        <div className="space-y-5">
          {isExecutiveAggregateOnly ? (
            <>
              {renderExecutivePrivacyBanner()}
              {renderAggregateTable('Payroll Result — Rekapitulasi Agregat Entitas & Unit')}
            </>
          ) : (
            renderIndividualTable(true)
          )}
        </div>
      )}

      {/* 5. PAYROLL APPROVAL */}
      {activeSubTab === 'payroll-approval' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Payroll Approval — Otorisasi Pencairan Tanggal 6 (Asia/Jakarta)
                  </h3>
                  <SimulationBadge />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Alur berjenjang: 1. Validasi Data HRD → 2. Verifikasi Finance → 3. Otorisasi Transfer Final CFO.
                </p>
              </div>
              <div className="font-mono text-xs font-bold tabular-nums text-[#0B1F3A]">
                Total Net: {formatRupiah(totalNet)}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Step 1: HRD */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-bold text-slate-500">TAHAP 1 · VALIDASI HRD</div>
                  <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
                    Head HRD / HRD Staff
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Validasi kelengkapan absensi minggu penuh (Bonus Absensi), konversi surat sakit ke cuti, dan denda telat &gt;10 mnt Rp5.000.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canHrdValidate || payrollSignOff.hrdValidated}
                  onClick={onHrdValidate}
                  className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    payrollSignOff.hrdValidated
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : canHrdValidate
                      ? 'bg-[#0B1F3A] text-white hover:bg-[#132D52]'
                      : 'border border-slate-200 bg-white text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {payrollSignOff.hrdValidated ? 'Tervalidasi HRD' : 'Validasi Data HRD'}
                  </span>
                </button>
              </div>

              {/* Step 2: Finance */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-bold text-slate-500">
                    TAHAP 2 · VERIFIKASI FINANCE
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
                    Finance &amp; Payroll Analyst
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Verifikasi Insentif Penjualan, Bonus, Lemburan, Point Delivery, BPJS Kesehatan/TK, PPh 21, dan potongan ST/SP/Faktur &amp; Retur.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canFinanceVerify || payrollSignOff.financeVerified}
                  onClick={onFinanceVerify}
                  className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    payrollSignOff.financeVerified
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : canFinanceVerify
                      ? 'bg-[#0B1F3A] text-white hover:bg-[#132D52]'
                      : 'border border-slate-200 bg-white text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {payrollSignOff.financeVerified
                      ? 'Finance Terverifikasi'
                      : 'Verifikasi Finance'}
                  </span>
                </button>
              </div>

              {/* Step 3: CFO */}
              <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FBF8EE]/60 p-5 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-bold text-[#8B6B11]">
                    TAHAP 3 · OTORISASI FINAL
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
                    Chief Financial Officer (CFO)
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Otorisasi pencairan dana resmi tanggal 6 pukul 09:00 WIB (Asia/Jakarta).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    !canCfoApprove ||
                    !payrollSignOff.financeVerified ||
                    payrollSignOff.cfoApproved
                  }
                  onClick={onCfoApprove}
                  className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    payrollSignOff.cfoApproved
                      ? 'border border-[#D4AF37] bg-[#FBF8EE] text-[#8B6B11]'
                      : canCfoApprove && payrollSignOff.financeVerified
                      ? 'bg-[#D4AF37] text-[#0B1F3A] hover:bg-[#c5a02f]'
                      : 'border border-slate-200 bg-white text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {payrollSignOff.cfoApproved
                      ? 'Disetujui CFO'
                      : 'Setujui Pencairan (CFO)'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {renderAggregateTable('Ringkasan Anggaran yang Diajukan Approval')}
        </div>
      )}

      {/* 6. PAYSLIP MANAGEMENT */}
      {activeSubTab === 'payslip-management' && (
        <div className="space-y-5">
          {isExecutiveAggregateOnly ? (
            <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <Lock className="mx-auto h-8 w-8 text-[#B59024]" />
              <div className="mt-3 flex items-center justify-center gap-2">
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Akses Slip Gaji Individu Dibatasi untuk Peran {selectedRole}
                </h3>
                <SimulationBadge />
              </div>
              <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-500">
                Sesuai kebijakan privasi kompensasi ARATAJAYA HRIS, peran{' '}
                <strong>{selectedRole}</strong> tidak menampilkan rincian gaji maupun dokumen slip gaji individu karyawan. Silakan gunakan menu <strong>Payroll Dashboard</strong> atau{' '}
                <strong>Payroll Result</strong> untuk melihat rekap agregat entitas.
              </p>
            </section>
          ) : (
            <div className="space-y-5">
              {/* Header + RBAC + Mode Switcher (no-print when in A4 Multi-Slip mode) */}
              <section
                className={`rounded-xl border border-slate-200/80 bg-white p-6 ${
                  activePayslipLayout === 'A4_MULTI' || selectedSlip ? 'no-print' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0B1F3A]">
                        Payslip Management — Rilis Tanggal 6 (Asia/Jakarta)
                      </h3>
                      <SimulationBadge />
                      {selectedRole === 'CFO' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37] bg-[#FBF8EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                          <ShieldCheck className="h-3 w-3" />
                          <span>OTORITAS CETAK PENUH CFO</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Periode {payrollPeriod} dengan pemisahan Pendapatan &amp; Potongan Otomatis/Manual.{' '}
                      {selectedRole === 'CFO'
                        ? 'Peran CFO dapat membuka setiap slip, mencetak satuan, maupun mencetak Multi-Slip A4 sekaligus.'
                        : selectedRole === 'Finance'
                        ? 'Peran Finance dapat membuka pratinjau rincian untuk verifikasi; cetak slip resmi & Multi-Slip A4 khusus CFO.'
                        : 'Klik kartu karyawan untuk meninjau Slip Gaji (SIMULASI).'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <NeedsConfirmationBadge />
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onClick={() => setPayslipLayoutMode('INDIVIDUAL')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          activePayslipLayout === 'INDIVIDUAL'
                            ? 'bg-[#0B1F3A] text-white'
                            : 'text-slate-600 hover:text-[#0B1F3A]'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        <span>Kartu Individu</span>
                      </button>

                      {canPrintMultiSlipA4 ? (
                        <button
                          type="button"
                          onClick={() => setPayslipLayoutMode('A4_MULTI')}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            activePayslipLayout === 'A4_MULTI'
                              ? 'bg-[#D4AF37] text-[#0B1F3A]'
                              : 'text-slate-700 hover:text-[#0B1F3A]'
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" />
                          <span>Mode Cetak Multi-Slip A4 (CFO)</span>
                        </button>
                      ) : (
                        <span
                          title="Tata letak cetak Multi-Slip A4 hanya tersedia untuk peran CFO"
                          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 cursor-not-allowed whitespace-nowrap"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Multi-Slip A4 (Khusus CFO)</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* RBAC Matrix Strip */}
                <div className="mt-4 grid grid-cols-1 gap-2.5 text-[11px] md:grid-cols-3">
                  <div className="rounded-lg border border-[#D4AF37]/40 bg-[#FBF8EE]/60 px-3.5 py-2.5">
                    <div className="font-bold text-[#0B1F3A]">CFO (Hendra Wijaya)</div>
                    <div className="mt-0.5 text-slate-600">
                      Buka seluruh slip gaji, cetak slip satuan, &amp; mode Multi-Slip A4 (2/4 slip per lembar A4).
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <div className="font-bold text-[#0B1F3A]">Finance (Pembatasan Otoritas)</div>
                    <div className="mt-0.5 text-slate-600">
                      Verifikasi angka &amp; pratinjau rincian slip; tanpa approval final CFO, cetak A4 batch, &amp; swafoto.
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                    <div className="font-bold text-[#0B1F3A]">GM/Direksi (Privasi Ketat)</div>
                    <div className="mt-0.5 text-slate-600">
                      Hanya agregat entitas/unit; blokir total gaji individu, slip gaji, maupun swafoto absensi.
                    </div>
                  </div>
                </div>

                {/* INDIVIDUAL CARD VIEW */}
                {activePayslipLayout === 'INDIVIDUAL' && (
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleRows.map((item) => {
                      const hasReserve =
                        item.reserveIncomeAmount > 0 || item.reserveIncomeLabel.trim() !== '';
                      return (
                        <div
                          key={item.employeeId}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-slate-500">
                                {item.nip}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {hasReserve && (
                                  <span className="rounded bg-[#0B1F3A] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#D4AF37]">
                                    CADANGAN DB
                                  </span>
                                )}
                                <SimulationBadge />
                              </div>
                            </div>
                            <div className="mt-1.5 text-sm font-bold text-[#0B1F3A]">
                              {item.employeeName}
                            </div>
                            <div className="text-xs text-slate-600">
                              {item.position} ·{' '}
                              {item.companyId === 'AOZORA'
                                ? item.channel === 'MT'
                                  ? 'Aozora (Bisnis MT)'
                                  : 'Aozora (Bisnis Luck Milk)'
                                : item.companyId}
                            </div>

                            <div className="mt-3 space-y-1 border-t border-slate-200/70 pt-3 text-[11px]">
                              <div className="flex justify-between">
                                <span className="text-slate-500">Pendapatan Otomatis</span>
                                <span className="font-mono tabular-nums text-[#0B1F3A]">
                                  {formatRupiah(item.totalAutoEarnings)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Insentif Penjualan (Manual)</span>
                                <span className="font-mono font-semibold tabular-nums text-[#8B6B11]">
                                  {formatRupiah(item.salesIncentive)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Total Potongan</span>
                                <span className="font-mono tabular-nums text-rose-700">
                                  -{formatRupiah(item.totalDeductions)}
                                </span>
                              </div>
                              <div className="flex justify-between border-t border-slate-200/70 pt-1.5 text-xs font-bold">
                                <span className="text-[#0B1F3A]">Gaji Bersih (Tgl 6)</span>
                                <span className="font-mono tabular-nums text-emerald-700">
                                  {formatRupiah(item.netSalary)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSlipEmployeeId(item.employeeId)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#D4AF37]" />
                              <span>
                                {selectedRole === 'Finance'
                                  ? 'Pratinjau Slip'
                                  : 'Buka Slip Gaji'}
                              </span>
                            </button>
                            {canPrintSingleSlip && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => downloadSingleSlipA4Pdf(item)}
                                  title="Unduh Slip Gaji sebagai PDF A4"
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D4AF37]/70 bg-[#FBF8EE] px-2.5 py-2 text-xs font-semibold text-[#8B6B11] hover:bg-[#f6efd8] whitespace-nowrap"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSlipEmployeeId(item.employeeId);
                                    setTimeout(() => window.print(), 120);
                                  }}
                                  title="Buka & Cetak Slip Gaji"
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-100 whitespace-nowrap"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  <span>Print</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* CFO EXCLUSIVE MULTI-SLIP A4 BATCH PRINT MODE */}
              {canPrintMultiSlipA4 && activePayslipLayout === 'A4_MULTI' && (
                <div className="space-y-5">
                  {/* A4 Control Panel (no-print) */}
                  <section className="no-print rounded-xl border border-[#D4AF37]/60 bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-[#0B1F3A]">
                            Tata Letak Cetak Multi-Slip A4 — Khusus CFO
                          </h4>
                          <SimulationBadge />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Cetak beberapa slip gaji sekaligus dalam 1 lembar kertas A4 (portrait) dengan garis batas potong yang rapi dan siap cetak.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Density selector */}
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
                          <button
                            type="button"
                            onClick={() => setSlipsPerSheet(2)}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              slipsPerSheet === 2
                                ? 'bg-[#0B1F3A] text-white'
                                : 'text-slate-600 hover:text-[#0B1F3A]'
                            }`}
                          >
                            2 Slip / Lembar A4 (Rinci)
                          </button>
                          <button
                            type="button"
                            onClick={() => setSlipsPerSheet(4)}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              slipsPerSheet === 4
                                ? 'bg-[#0B1F3A] text-white'
                                : 'text-slate-600 hover:text-[#0B1F3A]'
                            }`}
                          >
                            4 Slip / Lembar A4 (Padat 2×2)
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={a4Pages.length === 0}
                          onClick={() => {
                            const companyCode =
                              selectedCompany === 'AOZORA' && aozoraUnitFilter !== 'ALL'
                                ? `AOZORA-${aozoraUnitFilter}`
                                : selectedCompany;
                            downloadMultiSlipA4Pdf({
                              slips: selectedA4Slips,
                              slipsPerSheet,
                              payrollPeriod,
                              companyCode,
                            });
                          }}
                          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                            a4Pages.length > 0
                              ? 'bg-[#0B1F3A] text-white hover:bg-[#132D52]'
                              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Download className="h-4 w-4 text-[#D4AF37]" />
                          <span>
                            Download PDF ({slipsPerSheet}/A4 · {a4Pages.length} Hal)
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={a4Pages.length === 0}
                          onClick={() => window.print()}
                          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                            a4Pages.length > 0
                              ? 'bg-[#D4AF37] text-[#0B1F3A] hover:bg-[#c5a02f]'
                              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Printer className="h-4 w-4" />
                          <span>Cetak {a4Pages.length} Lembar A4</span>
                        </button>
                      </div>
                    </div>

                    {/* Quick Employee Selection for Batch Print */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-semibold text-[#0B1F3A]">
                          Pilih Karyawan untuk Dicetak ({selectedA4Slips.length} dari{' '}
                          {visibleRows.length} terpilih · {a4Pages.length} Lembar A4)
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={selectAllA4}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-100 whitespace-nowrap"
                          >
                            Pilih Semua ({visibleRows.length})
                          </button>
                          <button
                            type="button"
                            onClick={selectOnlyWithSalesIncentiveA4}
                            className="rounded-md border border-[#D4AF37]/40 bg-[#FBF8EE] px-2.5 py-1 text-[11px] font-semibold text-[#8B6B11] hover:bg-[#f6efd8] whitespace-nowrap"
                          >
                            Insentif Penjualan &gt; Rp0
                          </button>
                          <button
                            type="button"
                            onClick={clearAllA4}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                          >
                            Kosongkan
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 max-h-48 overflow-y-auto pr-1">
                        {visibleRows.map((item) => {
                          const checked = !excludedA4Ids[item.employeeId];
                          return (
                            <button
                              key={item.employeeId}
                              type="button"
                              onClick={() => toggleA4Employee(item.employeeId)}
                              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                checked
                                  ? 'border-[#0B1F3A] bg-[#0B1F3A]/5 text-[#0B1F3A]'
                                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                              }`}
                            >
                              {checked ? (
                                <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#0B1F3A]" />
                              ) : (
                                <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold">{item.employeeName}</div>
                                <div className="truncate font-mono text-[10px] text-slate-500">
                                  {item.nip} ·{' '}
                                  {item.companyId === 'AOZORA'
                                    ? item.channel === 'MT'
                                      ? 'Aozora MT'
                                      : 'Luck Milk'
                                    : item.companyId}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Printable A4 Sheet Preview Stack */}
                  {a4Pages.length === 0 ? (
                    <section className="no-print rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                      Pilih minimal 1 karyawan di atas untuk menyusun pratinjau lembar cetak A4.
                    </section>
                  ) : (
                    <div className="space-y-6 print:space-y-0">
                      {a4Pages.map((pageSlips, pageIndex) => (
                        <div
                          key={`a4-page-${pageIndex}`}
                          className="a4-sheet-page rounded-xl border border-slate-300 p-5 shadow-md sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none"
                        >
                          {/* A4 Page Micro Header */}
                          <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 text-[10px] text-slate-500">
                            <div className="font-semibold text-[#0B1F3A]">
                              ARATAJAYA GRUP · CETAK MULTI-SLIP A4 ({slipsPerSheet} SLIP/HALAMAN) ·
                              OTORISASI CFO
                            </div>
                            <div className="font-mono tabular-nums">
                              Hal {pageIndex + 1}/{a4Pages.length} · Periode {payrollPeriod} ·
                              Asia/Jakarta · SIMULASI
                            </div>
                          </div>

                          {/* Multi-Slip Grid */}
                          <div
                            className={
                              slipsPerSheet === 2
                                ? 'grid grid-cols-1 gap-3'
                                : 'grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2'
                            }
                          >
                            {pageSlips.map((slip, slipIdx) => {
                              const isCompact4 = slipsPerSheet === 4;
                              const hasReserve =
                                slip.reserveIncomeAmount > 0 ||
                                slip.reserveIncomeLabel.trim() !== '';
                              const entityUnitText =
                                slip.companyId === 'AOZORA'
                                  ? slip.channel === 'MT'
                                    ? 'PT Aozora (Bisnis MT)'
                                    : 'PT Aozora (Bisnis Luck Milk)'
                                  : slip.companyId;

                              return (
                                <React.Fragment key={slip.employeeId}>
                                  {/* Explicit Cut-Line Divider between Slip 1 and Slip 2 in 2-per-A4 mode */}
                                  {slipsPerSheet === 2 && slipIdx > 0 && (
                                    <div className="relative my-1 flex items-center justify-center py-1">
                                      <div className="w-full border-t-2 border-dashed border-slate-400" />
                                      <span className="absolute inline-flex items-center gap-1.5 bg-white px-3 font-mono text-[9px] font-bold tracking-wide text-slate-500">
                                        <Scissors className="h-3 w-3 text-[#B59024]" />
                                        <span>BATAS POTONG SLIP GAJI · ARATAJAYA GRUP</span>
                                      </span>
                                    </div>
                                  )}

                                  <article
                                    className={`a4-slip-card rounded-lg border-2 border-dashed border-slate-400 bg-white ${
                                      isCompact4 ? 'p-3' : 'p-4'
                                    }`}
                                  >
                                    {/* Slip Header */}
                                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-mono text-[9px] font-bold tracking-wide text-[#0B1F3A]">
                                            SLIP GAJI (SIMULASI)
                                          </span>
                                          <span className="rounded bg-[#FBF8EE] border border-[#D4AF37]/50 px-1 py-0.2 font-mono text-[8px] font-bold text-[#8B6B11]">
                                            CFO PRINT
                                          </span>
                                        </div>
                                        <div
                                          className={`mt-0.5 truncate font-bold text-[#0B1F3A] ${
                                            isCompact4 ? 'text-xs' : 'text-sm'
                                          }`}
                                        >
                                          {slip.employeeName}
                                        </div>
                                        <div className="truncate font-mono text-[9px] text-slate-500">
                                          {slip.nip} · {slip.position} · {entityUnitText}
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0 font-mono text-[9px] text-slate-600">
                                        <div className="font-semibold text-[#0B1F3A]">
                                          {slip.periodLabel}
                                        </div>
                                        <div>Bayar: {slip.paydayDate}</div>
                                        <div className="text-[8px] text-slate-400">Asia/Jakarta</div>
                                      </div>
                                    </div>

                                    {/* 2-Column Income vs Deductions */}
                                    <div
                                      className={`mt-2.5 grid gap-3 ${
                                        isCompact4
                                          ? 'grid-cols-2 text-[9px] leading-tight'
                                          : 'grid-cols-2 text-[10px] leading-snug'
                                      }`}
                                    >
                                      {/* PENDAPATAN */}
                                      <div className="rounded border border-slate-200 bg-slate-50/40 p-2 space-y-1">
                                        <div className="flex items-center justify-between border-b border-slate-200 pb-1 font-bold text-[#0B1F3A]">
                                          <span>A. PENDAPATAN</span>
                                          <span className="font-mono text-[8px] text-amber-800">
                                            [DB*]
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Gaji Pokok*</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.baseSalary)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Uang Harian*</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.dailyAllowance)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">BPJS (Prsh)*</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.bpjsAllowance)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">
                                            Bonus Absen*{' '}
                                            {!isCompact4 &&
                                              (slip.fullWeeksMet
                                                ? slip.sickLetterConvertedToLeave
                                                  ? '(Sakit→Cuti)'
                                                  : '(Penuh)'
                                                : '(Tdk Penuh)')}
                                          </span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.attendanceBonus)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Tunj. Jabatan*</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.positionAllowance)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Tunj. Lainnya*</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.otherAllowance)}
                                          </span>
                                        </div>
                                        {hasReserve && (
                                          <div className="flex justify-between gap-1 rounded bg-[#FBF8EE] px-1 py-0.5 font-semibold text-[#8B6B11]">
                                            <span className="truncate">
                                              {slip.reserveIncomeLabel.trim() || 'Cadangan DB'}
                                            </span>
                                            <span className="font-mono tabular-nums">
                                              {formatRupiah(slip.reserveIncomeAmount)}
                                            </span>
                                          </div>
                                        )}
                                        <div className="border-t border-slate-200 pt-1 font-semibold text-[#8B6B11]">
                                          Manual:
                                        </div>
                                        <div className="flex justify-between gap-1 font-semibold text-[#0B1F3A]">
                                          <span>Insentif Penjualan</span>
                                          <span className="font-mono tabular-nums text-[#8B6B11]">
                                            {formatRupiah(slip.salesIncentive)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Bonus Penjualan</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.salesBonus)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Lemburan</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.overtimePay)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-1">
                                          <span className="text-slate-600">Point Delivery</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.deliveryPointPay)}
                                          </span>
                                        </div>
                                        <div className="flex justify-between border-t border-slate-300 pt-1 font-bold text-[#0B1F3A]">
                                          <span>Total Bruto</span>
                                          <span className="font-mono tabular-nums">
                                            {formatRupiah(slip.totalGrossEarnings)}
                                          </span>
                                        </div>
                                      </div>

                                      {/* POTONGAN */}
                                      <div className="flex flex-col justify-between rounded border border-slate-200 bg-slate-50/40 p-2">
                                        <div className="space-y-1">
                                          <div className="flex items-center justify-between border-b border-slate-200 pb-1 font-bold text-rose-800">
                                            <span>B. POTONGAN</span>
                                            <span className="font-mono text-[8px] text-amber-800">
                                              [DB*]
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">
                                              Telat &gt;10m ({slip.lateOver10Count}×)
                                            </span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              -{formatRupiah(slip.totalLatePenalty)}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">BPJS Kes (DB)*</span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              -{formatRupiah(slip.bpjsKesehatanDeduction)}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">BPJS TK (DB)*</span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              -{formatRupiah(slip.bpjsTkDeduction)}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">PPh 21 (DB)*</span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              -{formatRupiah(slip.pph21Deduction)}
                                            </span>
                                          </div>

                                          <div className="border-t border-slate-200 pt-1 font-semibold text-rose-800">
                                            Manual:
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">
                                              Kasbon{' '}
                                              <span className="font-mono text-[7px] text-amber-800">
                                                [NEEDS CONF.]
                                              </span>
                                            </span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              {slip.kasbonAmount > 0
                                                ? `-${formatRupiah(slip.kasbonAmount)}`
                                                : 'Rp0'}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">ST / SP / Faktur</span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              {slip.stSpFakturDeduction > 0
                                                ? `-${formatRupiah(slip.stSpFakturDeduction)}`
                                                : 'Rp0'}
                                            </span>
                                          </div>
                                          <div className="flex justify-between gap-1">
                                            <span className="text-slate-600">Denda Retur</span>
                                            <span className="font-mono tabular-nums text-rose-700">
                                              {slip.returnPenaltyDeduction > 0
                                                ? `-${formatRupiah(slip.returnPenaltyDeduction)}`
                                                : 'Rp0'}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="mt-2 flex justify-between border-t border-slate-300 pt-1 font-bold text-rose-800">
                                          <span>Total Potongan</span>
                                          <span className="font-mono tabular-nums">
                                            -{formatRupiah(slip.totalDeductions)}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Slip Footer: Take Home Pay + Cut Mark */}
                                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5">
                                      <div>
                                        <div className="text-[9px] font-bold text-emerald-900">
                                          Gaji Bersih (Transfer Tgl 6) · SIMULASI
                                        </div>
                                        <div className="text-[8px] text-emerald-700">
                                          *Tarif DB &amp; Kasbon bertanda [NEEDS CONFIRMATION]
                                        </div>
                                      </div>
                                      <div className="font-mono text-xs font-bold tabular-nums text-emerald-900">
                                        {formatRupiah(slip.netSalary)}
                                      </div>
                                    </div>

                                    <div className="mt-1.5 flex items-center justify-between text-[8px] text-slate-400">
                                      <span>Otorisasi Cetak: CFO · Asia/Jakarta</span>
                                      <span className="inline-flex items-center gap-1 font-mono">
                                        <Scissors className="h-2.5 w-2.5" />
                                        <span>Batas Potong Slip #{slipIdx + 1}</span>
                                      </span>
                                    </div>
                                  </article>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 7. PAYROLL HISTORY */}
      {activeSubTab === 'payroll-history' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Payroll History — Arsip Pencairan Periode 3 s.d. 2
                  </h3>
                  <SimulationBadge />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Seluruh riwayat pembayaran tanggal 6 dicatat dalam zona waktu Asia/Jakarta.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {PAYROLL_HISTORY_SNAPSHOTS.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => setSelectedHistoryId(snap.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedHistory.id === snap.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'text-slate-600 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {snap.periodLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-slate-500">Tanggal Cair Resmi</div>
                <div className="mt-1 font-mono font-bold text-[#0B1F3A]">
                  {selectedHistory.paydayDate} ({selectedHistory.disbursedAt})
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-slate-500">Zona Waktu Audit</div>
                <div className="mt-1 font-mono font-bold text-[#0B1F3A]">
                  {selectedHistory.timezone}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-slate-500">Otorisasi</div>
                <div className="mt-1 font-semibold text-[#0B1F3A]">
                  {selectedHistory.approvedBy}
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                    <th className="py-3.5 pl-4 pr-3">Entitas</th>
                    <th className="py-3.5 px-3 text-right">Penerima</th>
                    <th className="py-3.5 px-3 text-right">Total Bruto</th>
                    <th className="py-3.5 px-3 text-right">Telat &gt;10m</th>
                    <th className="py-3.5 px-3 text-right">Denda Telat</th>
                    <th className="py-3.5 px-3 text-right">Kasbon</th>
                    <th className="py-3.5 pl-3 pr-4 text-right">Total Cair Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedHistory.companySummary
                    .filter(
                      (row) =>
                        selectedCompany === 'HOLDING' || row.companyId === selectedCompany
                    )
                    .map((row) => (
                      <tr key={row.companyId} className="hover:bg-slate-50/80">
                        <td className="py-3.5 pl-4 pr-3 font-semibold text-[#0B1F3A]">
                          {row.label}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {row.headcount} org
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {formatRupiah(row.totalGross)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {row.totalLateIncidents}×
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-rose-700">
                          -{formatRupiah(row.totalLatePenalty)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          Rp0
                        </td>
                        <td className="py-3.5 pl-3 pr-4 text-right font-mono font-bold tabular-nums text-emerald-700">
                          {formatRupiah(row.totalNet)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* 8. PAYROLL SETTINGS */}
      {activeSubTab === 'payroll-settings' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Payroll Settings &amp; Parameter Kebijakan
                  </h3>
                  <SimulationBadge />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Aturan resmi terkunci (Asia/Jakarta, 3 s.d. 2, bayar tgl 6, telat &gt;10m = Rp5.000). Parameter lain termasuk kebijakan Kasbon vs Tanpa Kasbon, Bonus Absensi minggu penuh, BPJS Kesehatan/TK, dan PPh 21 ditandai{' '}
                  <span className="font-mono font-bold text-amber-800">[NEEDS CONFIRMATION]</span>.
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {[
                  { id: 'ALL', label: `Semua (${rules.length})` },
                  {
                    id: 'CONFIRMED',
                    label: `Terkunci (${rules.filter((r) => r.status === 'CONFIRMED').length})`,
                  },
                  {
                    id: 'NEEDS_CONFIRMATION',
                    label: `Needs Confirmation (${unconfirmedCount})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setSettingsFilter(
                        f.id as 'ALL' | 'CONFIRMED' | 'NEEDS_CONFIRMATION'
                      )
                    }
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      settingsFilter === f.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'text-slate-600 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {rules
                .filter((r) => settingsFilter === 'ALL' || r.status === settingsFilter)
                .map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="max-w-2xl space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">
                          {rule.id}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {rule.category}
                        </span>
                        <span className="text-sm font-bold text-[#0B1F3A]">{rule.name}</span>
                        {rule.status === 'NEEDS_CONFIRMATION' ? (
                          <NeedsConfirmationBadge />
                        ) : (
                          <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            TERKUNCI / RESMI
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">{rule.notes}</p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {canEditSettings && rule.status === 'NEEDS_CONFIRMATION' ? (
                        <input
                          type="text"
                          value={rule.value}
                          onChange={(e) =>
                            setRules((prev) =>
                              prev.map((item) =>
                                item.id === rule.id
                                  ? { ...item, value: e.target.value }
                                  : item
                              )
                            )
                          }
                          aria-label={rule.name}
                          className="w-72 rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-1.5 font-mono text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:bg-white focus:outline-none"
                        />
                      ) : (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold text-[#0B1F3A]">
                          {rule.value}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        </div>
      )}

      {/* 9. DATABASE ARCHITECTURE (22 POSTGRESQL TABLES) */}
      {activeSubTab === 'database-architecture' && <DatabaseArchitectureView />}
      </div>

      {/* SLIP GAJI (SIMULASI) MODAL — Strictly inaccessible to GM/Direksi */}
      {!isExecutiveAggregateOnly && selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/65 p-4 overflow-y-auto print:static print:inset-auto print:block print:bg-white print:p-0 print:overflow-visible">
          <div className="my-6 w-full max-w-3xl rounded-xl bg-white p-6 shadow-2xl print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#B59024]">
                  <span>SLIP GAJI RESMI · ARATAJAYA GRUP</span>
                  <SimulationBadge />
                </div>
                <h4 className="mt-1 text-lg font-bold text-[#0B1F3A]">
                  {selectedSlip.employeeName}
                </h4>
                <div className="font-mono text-xs text-slate-500">
                  {selectedSlip.nip} · {selectedSlip.position} ·{' '}
                  {selectedSlip.companyId === 'AOZORA'
                    ? selectedSlip.channel === 'MT'
                      ? 'Aozora (Bisnis MT)'
                      : 'Aozora (Bisnis Luck Milk)'
                    : selectedSlip.companyId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlipEmployeeId(null)}
                className="no-print rounded-md p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Tutup slip gaji"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Period / Payday / Timezone */}
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <div className="text-slate-500">Periode Cut-off</div>
                <div className="font-mono font-semibold text-[#0B1F3A]">
                  {selectedSlip.periodLabel}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Tanggal Pembayaran</div>
                <div className="font-mono font-semibold text-[#0B1F3A]">
                  {selectedSlip.paydayDate}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Zona Waktu</div>
                <div className="font-mono font-semibold text-[#0B1F3A]">Asia/Jakarta (WIB)</div>
              </div>
            </div>

            {/* 2-Column Split: PENDAPATAN vs POTONGAN */}
            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 text-xs">
              {/* KIRI: PENDAPATAN (Otomatis & Manual) */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-sm font-bold text-[#0B1F3A]">A. PENDAPATAN</span>
                  <NeedsConfirmationBadge label="Tarif DB*" />
                </div>

                {/* 1. Pendapatan Otomatis */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-500">
                    1. Pendapatan Otomatis (Database)
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Gaji Pokok*</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.baseSalary)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Uang Harian*</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.dailyAllowance)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">BPJS (Tunjangan Perusahaan)*</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.bpjsAllowance)}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-slate-600">Bonus Absensi*</div>
                      <div className="text-[10px] text-slate-400">
                        {selectedSlip.fullWeeksMet
                          ? selectedSlip.sickLetterConvertedToLeave
                            ? 'Minggu penuh (Surat sakit → konversi cuti)'
                            : 'Syarat minggu penuh terpenuhi'
                          : 'Minggu tidak penuh → Rp0'}
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums ${
                        selectedSlip.attendanceBonus > 0
                          ? 'text-emerald-700 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatRupiah(selectedSlip.attendanceBonus)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Tunjangan Jabatan*</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.positionAllowance)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Tunjangan Lainnya*</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.otherAllowance)}
                    </span>
                  </div>

                  {/* Kolom Cadangan Database */}
                  {selectedSlip.reserveIncomeAmount > 0 ||
                  selectedSlip.reserveIncomeLabel.trim() !== '' ? (
                    <div className="flex justify-between gap-2 rounded-md bg-[#FBF8EE] px-2 py-1 border border-[#D4AF37]/40">
                      <span className="font-semibold text-[#8B6B11]">
                        {selectedSlip.reserveIncomeLabel.trim() ||
                          'Pendapatan Cadangan DB'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#8B6B11]">
                        {formatRupiah(selectedSlip.reserveIncomeAmount)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between gap-2 text-[11px] text-slate-400">
                      <span>Kolom Cadangan DB (Otomatis masuk saat diisi)</span>
                      <span className="font-mono tabular-nums">Rp0</span>
                    </div>
                  )}
                </div>

                {/* 2. Pendapatan Manual */}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="text-[11px] font-bold text-[#8B6B11]">
                    2. Pendapatan Manual (Input Center)
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#0B1F3A]">Insentif Penjualan</span>
                    <span className="font-mono font-semibold tabular-nums text-[#8B6B11]">
                      {formatRupiah(selectedSlip.salesIncentive)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Bonus Penjualan</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.salesBonus)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Lemburan</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.overtimePay)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Point Delivery</span>
                    <span className="font-mono tabular-nums text-[#0B1F3A]">
                      {formatRupiah(selectedSlip.deliveryPointPay)}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-2.5 text-xs font-bold text-[#0B1F3A]">
                  <span>Total Pendapatan (Bruto)</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(selectedSlip.totalGrossEarnings)}
                  </span>
                </div>
              </div>

              {/* KANAN: POTONGAN (Otomatis & Manual) */}
              <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-sm font-bold text-rose-800">B. POTONGAN</span>
                    <NeedsConfirmationBadge label="BPJS/Kasbon*" />
                  </div>

                  {/* 3. Potongan Otomatis */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500">
                      3. Potongan Otomatis (Sistem &amp; Database)
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        Keterlambatan &gt;10 Menit ({selectedSlip.lateOver10Count}× @ Rp5.000)
                      </span>
                      <span className="font-mono tabular-nums text-rose-700">
                        -{formatRupiah(selectedSlip.totalLatePenalty)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        Premi BPJS Kesehatan (Database)*
                      </span>
                      <span className="font-mono tabular-nums text-rose-700">
                        -{formatRupiah(selectedSlip.bpjsKesehatanDeduction)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">Premi BPJS TK (Database)*</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        -{formatRupiah(selectedSlip.bpjsTkDeduction)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">PPh 21 (Database)*</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        -{formatRupiah(selectedSlip.pph21Deduction)}
                      </span>
                    </div>
                  </div>

                  {/* 4. Potongan Manual */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="text-[11px] font-bold text-rose-800">
                      4. Potongan Manual (Input Center)
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-slate-600">Pinjaman / Kasbon</div>
                        <div className="font-mono text-[9px] font-bold text-amber-800">
                          [NEEDS CONFIRMATION · Awal: Tanpa Kasbon]
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-rose-700">
                        {selectedSlip.kasbonAmount > 0
                          ? `-${formatRupiah(selectedSlip.kasbonAmount)}`
                          : 'Rp0'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">ST / SP / Faktur</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        {selectedSlip.stSpFakturDeduction > 0
                          ? `-${formatRupiah(selectedSlip.stSpFakturDeduction)}`
                          : 'Rp0'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">Denda Retur</span>
                      <span className="font-mono tabular-nums text-rose-700">
                        {selectedSlip.returnPenaltyDeduction > 0
                          ? `-${formatRupiah(selectedSlip.returnPenaltyDeduction)}`
                          : 'Rp0'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between border-t border-slate-200 pt-2.5 text-xs font-bold text-rose-800">
                  <span>Total Potongan</span>
                  <span className="font-mono tabular-nums">
                    -{formatRupiah(selectedSlip.totalDeductions)}
                  </span>
                </div>
              </div>
            </div>

            {/* Take Home Pay Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
              <div>
                <div className="text-xs font-semibold text-emerald-900">
                  Gaji Bersih Diterima — Transfer Tanggal 6 (SIMULASI)
                </div>
                <div className="text-[11px] text-emerald-700">
                  * Komponen bertanda bintang/catatan menunggu konfirmasi nilai resmi di Payroll Settings.
                </div>
              </div>
              <span className="font-mono text-xl font-bold tabular-nums text-emerald-900">
                {formatRupiah(selectedSlip.netSalary)}
              </span>
            </div>

            <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Asia/Jakarta · SIMULASI
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {canPrintSingleSlip ? (
                  <>
                    {canPrintMultiSlipA4 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSlipEmployeeId(null);
                          onChangeSubTab('payslip-management');
                          setPayslipLayoutMode('A4_MULTI');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#FBF8EE] px-3.5 py-2 text-xs font-semibold text-[#8B6B11] hover:bg-[#f6efd8] whitespace-nowrap"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Mode Multi-Slip A4 (CFO)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadSingleSlipA4Pdf(selectedSlip)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#FBF8EE] px-3.5 py-2 text-xs font-semibold text-[#8B6B11] hover:bg-[#f6efd8] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download PDF (A4)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak Slip</span>
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500">
                    <Lock className="h-3 w-3" />
                    <span>Pratinjau Verifikasi ({selectedRole}) · Cetak Resmi oleh CFO</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSlipEmployeeId(null)}
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
