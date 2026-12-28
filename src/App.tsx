import { useEffect, useMemo, useState } from 'react';
import { ApprovalsView } from './components/ApprovalsView';
import { AttendanceGpsView } from './components/AttendanceGpsView';
import { DashboardView } from './components/DashboardView';
import { EmployeesView } from './components/EmployeesView';
import { LayoutShell } from './components/LayoutShell';
import { LeaveView } from './components/LeaveView';
import { OrgChartView } from './components/OrgChartView';
import { PayrollView } from './components/PayrollView';
import { SigapView } from './components/SigapView';
import {
  HISTORICAL_LATE_COUNTS,
  INITIAL_APPROVALS,
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_SETTINGS,
  INITIAL_EMPLOYEES,
  INITIAL_LEAVE_REQUESTS,
} from './data/mockHrisData';
import {
  computeAutoCompensation,
  DEFAULT_PAYROLL_ADJUSTMENT,
  INITIAL_PAYROLL_ADJUSTMENTS,
} from './data/payrollArchitectureData';
import {
  fetchEmployeesFromSupabase,
  SupabaseEmployeeRow,
} from './lib/employeesApi';
import {
  AozoraUnitFilter,
  ApprovalItem,
  AttendanceRecord,
  AuditSetting,
  CompanyId,
  Employee,
  LeaveRequest,
  MenuKey,
  PayrollAdjustmentInput,
  PayrollItem,
  PayrollSubTab,
  SigapScores,
  UserRole,
} from './types/hris';
import { LATE_PENALTY_RUPIAH } from './utils/formatters';

function mapCompanyCodeToId(code?: string | null): CompanyId {
  const normalized = (code ?? '').trim().toUpperCase();
  if (normalized === 'AJM' || normalized.includes('ARATA')) return 'AJM';
  if (normalized === 'AML') return 'AML';
  if (normalized === 'KJN') return 'KJN';
  if (normalized === 'HOLDING') return 'HOLDING';
  return 'AOZORA';
}

function mapSupabaseEmployees(rows: SupabaseEmployeeRow[]): Employee[] {
  const templateById = new Map(INITIAL_EMPLOYEES.map((emp) => [emp.id, emp]));
  const fallbackTemplate = INITIAL_EMPLOYEES[0];

  return rows.map((row, index) => {
    const existing = templateById.get(row.id) ?? fallbackTemplate;
    const companyId = mapCompanyCodeToId(row.company_code);
    const normalizedStatus = (row.status ?? '').toLowerCase();
    const status: Employee['status'] = normalizedStatus.includes('vacant')
      ? 'Vacant'
      : normalizedStatus.includes('probation') || normalizedStatus.includes('kontrak')
      ? 'Probation'
      : 'Aktif';

    return {
      ...existing,
      id: row.id || existing?.id || `EMP-SB-${index + 1}`,
      nip: row.employee_code || existing?.nip || `NIP-${index + 1}`,
      name: row.full_name || existing?.name || 'Karyawan',
      email: row.email ?? existing?.email ?? '',
      phone: row.phone ?? existing?.phone ?? '',
      status,
      companyId,
      position: row.position_title || existing?.position || 'Staff',
      department: row.department_name || existing?.department || 'Operasional',
    };
  });
}

function resolveCurrentEmployee(
  employees: Employee[],
  selectedRole: UserRole,
  selectedCompany: CompanyId
): Employee | null {
  const active = employees.filter((e) => e.status !== 'Vacant');
  if (!active.length) return null;

  const roleKeywords: Record<string, string[]> = {
    'GM/Direksi': ['gm', 'direktur', 'direksi'],
    GM: ['gm', 'direktur', 'direksi'],
    'Head HRD': ['head hrd', 'hr manager', 'hrd'],
    'HRD Staff': ['hrd', 'hr staff', 'personalia'],
    Supervisor: ['spv', 'supervisor'],
    Employee: ['sales', 'staff', 'operator', 'driver'],
  };

  const keywords = roleKeywords[selectedRole as string] ?? [];
  const inCompany = active.filter(
    (e) => selectedCompany === 'HOLDING' || e.companyId === selectedCompany
  );
  const pool = inCompany.length ? inCompany : active;

  if (keywords.length) {
    const matched = pool.find((emp) => {
      const pos = emp.position.toLowerCase();
      return keywords.some((kw) => pos.includes(kw));
    });
    if (matched) return matched;
  }

  return pool[0];
}

export default function App() {
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [activePayrollTab, setActivePayrollTab] = useState<PayrollSubTab>('payroll-dashboard');
  const [selectedRole, setSelectedRole] = useState<UserRole>('GM/Direksi');
  const [selectedCompany, setSelectedCompany] = useState<CompanyId>('AOZORA');
  const [aozoraUnitFilter, setAozoraUnitFilter] = useState<AozoraUnitFilter>('ALL');
  const [includeAllCompaniesInHolding, setIncludeAllCompaniesInHolding] =
    useState<boolean>(true);

  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [leaves, setLeaves] = useState<LeaveRequest[]>(INITIAL_LEAVE_REQUESTS);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(INITIAL_APPROVALS);
  const [auditSettings, setAuditSettings] =
    useState<AuditSetting[]>(INITIAL_AUDIT_SETTINGS);

  useEffect(() => {
    let active = true;

    fetchEmployeesFromSupabase()
      .then((rows) => {
        if (!active || !rows.length) return;
        setEmployees(mapSupabaseEmployees(rows));
      })
      .catch((err) => {
        console.error('Failed to sync employees from Supabase:', err);
      });

    return () => {
      active = false;
    };
  }, []);

  const [payrollPeriod, setPayrollPeriod] = useState<string>('3 Des 2026 - 2 Jan 2027');
  const [payrollSignOff, setPayrollSignOff] = useState<{
    hrdValidated: boolean;
    financeVerified: boolean;
    cfoApproved: boolean;
  }>({
    hrdValidated: false,
    financeVerified: false,
    cfoApproved: false,
  });
  const [payrollInputsByEmp, setPayrollInputsByEmp] = useState<
    Record<string, PayrollAdjustmentInput>
  >(INITIAL_PAYROLL_ADJUSTMENTS);
  const [lastCalculatedAt, setLastCalculatedAt] = useState<string>(
    '17 Des 2026 08:30 WIB (Asia/Jakarta)'
  );

  // Scope helper: when Holding + Consolidated is active, show all 5 companies
  const isConsolidatedHolding =
    selectedCompany === 'HOLDING' && includeAllCompaniesInHolding;

  const matchesAozoraUnit = (channel?: string) => {
    if (selectedCompany !== 'AOZORA' || aozoraUnitFilter === 'ALL') return true;
    if (aozoraUnitFilter === 'MT') return channel === 'MT';
    if (aozoraUnitFilter === 'LUCK_MILK') return channel === 'Luck Milk';
    return true;
  };

  const scopedEmployees = useMemo(() => {
    if (isConsolidatedHolding) return employees;
    return employees.filter(
      (e) => e.companyId === selectedCompany && matchesAozoraUnit(e.channel)
    );
  }, [employees, selectedCompany, isConsolidatedHolding, aozoraUnitFilter]);

  const currentEmployee = useMemo(
    () => resolveCurrentEmployee(employees, selectedRole, selectedCompany),
    [employees, selectedRole, selectedCompany]
  );

  const scopedAttendance = useMemo(() => {
    if (isConsolidatedHolding) return attendance;
    return attendance.filter(
      (a) => a.companyId === selectedCompany && matchesAozoraUnit(a.channel)
    );
  }, [attendance, selectedCompany, isConsolidatedHolding, aozoraUnitFilter]);

  const scopedLeaves = useMemo(() => {
    if (isConsolidatedHolding) return leaves;
    return leaves.filter(
      (l) => l.companyId === selectedCompany && matchesAozoraUnit(l.channel)
    );
  }, [leaves, selectedCompany, isConsolidatedHolding, aozoraUnitFilter]);

  const scopedApprovals = useMemo(() => {
    if (isConsolidatedHolding) return approvals;
    return approvals.filter((a) => {
      if (a.category === 'Payroll Periode 3-2') return true;
      if (a.companyId !== selectedCompany) return false;
      return matchesAozoraUnit(a.channel);
    });
  }, [approvals, selectedCompany, isConsolidatedHolding, aozoraUnitFilter]);

  // Build Payroll dynamically from employees + live late > 10 min records
  const scopedPayrollItems: PayrollItem[] = useMemo(() => {
    const paydayDate =
      payrollPeriod === '3 Nov - 2 Des 2026' ? '6 Des 2026' : '6 Jan 2027';

    return scopedEmployees
      .filter((e) => e.status !== 'Vacant')
      .map((emp) => {
        const baseHistoricalLate = HISTORICAL_LATE_COUNTS[emp.id] ?? 0;
        const initialLogIds = new Set(INITIAL_ATTENDANCE.map((a) => a.id));
        const liveExtraLate = attendance.filter(
          (a) =>
            !initialLogIds.has(a.id) &&
            a.employeeId === emp.id &&
            a.lateMinutes > 10
        ).length;

        const adj = payrollInputsByEmp[emp.id] ?? DEFAULT_PAYROLL_ADJUSTMENT;
        const autoComp = computeAutoCompensation(emp);

        const computedLateCount = baseHistoricalLate + liveExtraLate;
        const lateOver10Count =
          adj.lateOver10Count !== undefined ? adj.lateOver10Count : computedLateCount;

        // 1. Pendapatan Otomatis
        const attendanceBonus = adj.fullWeeksMet ? autoComp.attendanceBonusBase : 0;
        const totalAutoEarnings =
          emp.baseSalary +
          autoComp.dailyAllowance +
          autoComp.bpjsAllowance +
          attendanceBonus +
          autoComp.positionAllowance +
          autoComp.otherAllowance +
          adj.reserveIncomeAmount;

        // 2. Pendapatan Manual
        const totalManualEarnings =
          adj.salesIncentive + adj.salesBonus + adj.overtimePay + adj.deliveryPointPay;

        const totalGrossEarnings = totalAutoEarnings + totalManualEarnings;

        // 3. Potongan Otomatis
        const totalLatePenalty = lateOver10Count * LATE_PENALTY_RUPIAH;
        const totalAutoDeductions =
          totalLatePenalty +
          autoComp.bpjsKesehatanDeduction +
          autoComp.bpjsTkDeduction +
          autoComp.pph21Deduction;

        // 4. Potongan Manual
        const totalManualDeductions =
          adj.kasbonDeduction + adj.stSpFakturDeduction + adj.returnPenaltyDeduction;

        const totalDeductions = totalAutoDeductions + totalManualDeductions;
        const netSalary = Math.max(0, totalGrossEarnings - totalDeductions);

        return {
          employeeId: emp.id,
          nip: emp.nip,
          employeeName: emp.name,
          companyId: emp.companyId,
          position: emp.position,
          channel: emp.channel,
          brandUnit: emp.brandUnit,
          periodLabel: payrollPeriod,
          paydayDate,
          baseSalary: emp.baseSalary,
          dailyAllowance: autoComp.dailyAllowance,
          bpjsAllowance: autoComp.bpjsAllowance,
          attendanceBonus,
          fullWeeksMet: adj.fullWeeksMet,
          sickLetterConvertedToLeave: adj.sickLetterConvertedToLeave,
          positionAllowance: autoComp.positionAllowance,
          otherAllowance: autoComp.otherAllowance,
          reserveIncomeLabel: adj.reserveIncomeLabel,
          reserveIncomeAmount: adj.reserveIncomeAmount,
          totalAutoEarnings,
          salesIncentive: adj.salesIncentive,
          salesBonus: adj.salesBonus,
          overtimePay: adj.overtimePay,
          deliveryPointPay: adj.deliveryPointPay,
          totalManualEarnings,
          totalGrossEarnings,
          allowance: totalGrossEarnings - emp.baseSalary,
          lateOver10Count,
          latePenaltyPerIncident: LATE_PENALTY_RUPIAH,
          totalLatePenalty,
          bpjsKesehatanDeduction: autoComp.bpjsKesehatanDeduction,
          bpjsTkDeduction: autoComp.bpjsTkDeduction,
          pph21Deduction: autoComp.pph21Deduction,
          totalAutoDeductions,
          bpjsDeduction: autoComp.bpjsKesehatanDeduction + autoComp.bpjsTkDeduction,
          kasbonAmount: adj.kasbonDeduction,
          stSpFakturDeduction: adj.stSpFakturDeduction,
          returnPenaltyDeduction: adj.returnPenaltyDeduction,
          totalManualDeductions,
          totalDeductions,
          netSalary,
          financeStatus: payrollSignOff.cfoApproved
            ? 'Disetujui CFO'
            : payrollSignOff.financeVerified
            ? 'Diverifikasi Finance'
            : 'Terhitung',
        };
      });
  }, [
    scopedEmployees,
    attendance,
    payrollPeriod,
    payrollSignOff,
    payrollInputsByEmp,
  ]);

  const handleAddEmployee = (emp: Employee) => {
    setEmployees((prev) => [emp, ...prev]);
  };

  const handleAddAttendance = (record: AttendanceRecord) => {
    setAttendance((prev) => [record, ...prev]);
    if (record.verificationStatus !== 'Terverifikasi') {
      const approval: ApprovalItem = {
        id: `APR-${Date.now().toString().slice(-4)}`,
        category: 'Absensi GPS',
        title: `Verifikasi Absensi (${record.clockIn}) — ${record.employeeName}`,
        description: `Lokasi: ${record.locationLabel} (${record.distanceMeters}m). ${
          record.lateMinutes > 10
            ? `Terlambat ${record.lateMinutes} mnt, denda Rp5.000 otomatis dihitung.`
            : 'Dalam batas toleransi waktu.'
        }`,
        companyId: record.companyId,
        channel: record.channel,
        brandUnit:
          record.companyId === 'AOZORA'
            ? record.channel === 'MT'
              ? 'Bisnis MT'
              : 'Bisnis Luck Milk'
            : undefined,
        requesterName: record.employeeName,
        requesterPosition: record.position,
        routeSummary:
          record.companyId === 'AOZORA' && record.channel === 'Luck Milk'
            ? 'Sales -> ASM -> GM/Direksi (SPV Vacant)'
            : record.companyId === 'KJN' || record.channel === 'MT'
            ? 'Sales MT -> SPV MT -> ASM MT -> SM MT (KJN & Aozora)'
            : record.companyId === 'AJM' || record.companyId === 'AML' || record.channel === 'GT'
            ? 'Sales GT -> SPV GT -> ASM GT -> SM GT (AJM & AML)'
            : 'Karyawan -> SPV -> HRD Staff',
        requiredRoles: ['Supervisor', 'HRD Staff', 'Head HRD'],
        createdAt: `${record.date} ${record.clockIn}`,
        status: 'Menunggu',
        linkedAttendanceId: record.id,
      };
      setApprovals((prev) => [approval, ...prev]);
    }
  };

  const handleVerifyAttendance = (
    id: string,
    status: AttendanceRecord['verificationStatus']
  ) => {
    setAttendance((prev) =>
      prev.map((a) => (a.id === id ? { ...a, verificationStatus: status } : a))
    );
    setApprovals((prev) =>
      prev.map((ap) =>
        ap.linkedAttendanceId === id && ap.status === 'Menunggu'
          ? {
              ...ap,
              status: 'Disetujui',
              decisionNote: `Diverifikasi melalui menu Absensi oleh ${selectedRole}`,
            }
          : ap
      )
    );
  };

  const handleSubmitLeave = (leave: LeaveRequest) => {
    setLeaves((prev) => [leave, ...prev]);
    const isLuckMilk =
      leave.companyId === 'AOZORA' && leave.channel === 'Luck Milk';
    const isMt = leave.companyId === 'KJN' || leave.channel === 'MT';
    const approval: ApprovalItem = {
      id: `APR-${Date.now().toString().slice(-4)}`,
      category: 'Cuti & Izin',
      title: `${leave.type} ${leave.days} Hari — ${leave.employeeName}`,
      description: `${leave.startDate} s.d. ${leave.endDate}. Alasan: ${leave.reason}`,
      companyId: leave.companyId,
      channel: leave.channel,
      brandUnit:
        leave.brandUnit ??
        (leave.companyId === 'AOZORA'
          ? leave.channel === 'MT'
            ? 'Bisnis MT'
            : 'Bisnis Luck Milk'
          : undefined),
      requesterName: leave.employeeName,
      requesterPosition: leave.position,
      routeSummary: isLuckMilk
        ? 'Sales -> ASM -> GM/Direksi (SPV Vacant)'
        : isMt
        ? 'Sales -> SPV -> ASM -> SM MT (KJN & Aozora)'
        : 'Sales -> SPV -> ASM -> SM GT (AJM & AML)',
      requiredRoles: isLuckMilk
        ? ['Supervisor', 'Head HRD', 'GM/Direksi']
        : ['Supervisor', 'Head HRD', 'HRD Staff'],
      createdAt: leave.submittedAt,
      status: 'Menunggu',
      linkedLeaveId: leave.id,
    };
    setApprovals((prev) => [approval, ...prev]);
  };

  const handleDecideLeave = (
    id: string,
    status: 'Disetujui' | 'Ditolak',
    note?: string
  ) => {
    setLeaves((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, status, currentApproverRole: 'Selesai', notes: note } : l
      )
    );
    setApprovals((prev) =>
      prev.map((ap) =>
        ap.linkedLeaveId === id && ap.status === 'Menunggu'
          ? {
              ...ap,
              status,
              decisionNote: note || `${status} oleh ${selectedRole}`,
            }
          : ap
      )
    );
  };

  const handleUpdateSigap = (employeeId: string, scores: SigapScores) => {
    setEmployees((prev) =>
      prev.map((emp) => (emp.id === employeeId ? { ...emp, sigap: scores } : emp))
    );
  };

  const handleDecideApproval = (
    id: string,
    decision: 'Disetujui' | 'Ditolak',
    note: string
  ) => {
    const target = approvals.find((a) => a.id === id);
    setApprovals((prev) =>
      prev.map((ap) =>
        ap.id === id ? { ...ap, status: decision, decisionNote: note } : ap
      )
    );
    if (target?.linkedLeaveId) {
      setLeaves((prev) =>
        prev.map((l) =>
          l.id === target.linkedLeaveId
            ? { ...l, status: decision, currentApproverRole: 'Selesai', notes: note }
            : l
        )
      );
    }
    if (target?.linkedAttendanceId && decision === 'Disetujui') {
      setAttendance((prev) =>
        prev.map((a) =>
          a.id === target.linkedAttendanceId
            ? { ...a, verificationStatus: 'Terverifikasi' }
            : a
        )
      );
    }
    if (target?.category === 'Payroll Periode 3-2' && decision === 'Disetujui') {
      setPayrollSignOff({
        hrdValidated: true,
        financeVerified: true,
        cfoApproved: true,
      });
    }
  };

  const handleRunCalculation = () => {
    const formatted = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    setLastCalculatedAt(`${formatted} WIB (Asia/Jakarta)`);
  };

  const handleUpdateAuditSetting = (id: string, newValue: string) => {
    setAuditSettings((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, value: newValue, updatedBy: `${selectedRole} (Simulasi)` }
          : s
      )
    );
  };

  const pendingApprovalsCount = scopedApprovals.filter(
    (a) => a.status === 'Menunggu'
  ).length;

  return (
    <LayoutShell
      activeMenu={activeMenu}
      onSelectMenu={setActiveMenu}
      activePayrollTab={activePayrollTab}
      onSelectPayrollTab={setActivePayrollTab}
      selectedRole={selectedRole}
      onSelectRole={setSelectedRole}
      selectedCompany={selectedCompany}
      onSelectCompany={setSelectedCompany}
      aozoraUnitFilter={aozoraUnitFilter}
      onChangeAozoraUnit={setAozoraUnitFilter}
      pendingApprovalsCount={pendingApprovalsCount}
    >
      {activeMenu === 'dashboard' && (
        <DashboardView
          selectedRole={selectedRole}
          selectedCompany={selectedCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          onChangeAozoraUnit={setAozoraUnitFilter}
          includeAllCompaniesInHolding={includeAllCompaniesInHolding}
          onToggleIncludeAll={setIncludeAllCompaniesInHolding}
          employees={scopedEmployees}
          allEmployees={employees}
          attendance={scopedAttendance}
          allAttendance={attendance}
          leaves={scopedLeaves}
          payrollItems={scopedPayrollItems}
          approvals={scopedApprovals}
          auditSettings={auditSettings}
          onUpdateAuditSetting={handleUpdateAuditSetting}
          onNavigate={setActiveMenu}
        />
      )}

      {activeMenu === 'employees' && (
        <EmployeesView
          selectedRole={selectedRole}
          selectedCompany={selectedCompany}
          employees={scopedEmployees}
          allEmployees={employees}
          onAddEmployee={handleAddEmployee}
        />
      )}

      {activeMenu === 'org-chart' && (
        <OrgChartView
          selectedCompany={selectedCompany}
          onSelectCompany={setSelectedCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          onChangeAozoraUnit={setAozoraUnitFilter}
          allEmployees={employees}
        />
      )}

      {activeMenu === 'attendance' && (
        <AttendanceGpsView
          selectedRole={selectedRole}
          selectedCompany={selectedCompany}
          attendance={scopedAttendance}
          employees={scopedEmployees}
          onAddAttendance={handleAddAttendance}
          onVerifyAttendance={handleVerifyAttendance}
        />
      )}

      {activeMenu === 'leave' && (
        <LeaveView
          selectedRole={selectedRole}
          employees={scopedEmployees}
          leaves={scopedLeaves}
          currentEmployee={currentEmployee}
          onSubmitLeave={handleSubmitLeave}
          onDecideLeave={handleDecideLeave}
        />
      )}

      {activeMenu === 'payroll' && (
        <PayrollView
          selectedRole={selectedRole}
          selectedCompany={selectedCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          activeSubTab={activePayrollTab}
          onChangeSubTab={setActivePayrollTab}
          payrollPeriod={payrollPeriod}
          onChangePeriod={setPayrollPeriod}
          payrollItems={scopedPayrollItems}
          payrollSignOff={payrollSignOff}
          onHrdValidate={() =>
            setPayrollSignOff((prev) => ({ ...prev, hrdValidated: true }))
          }
          onFinanceVerify={() =>
            setPayrollSignOff((prev) => ({
              ...prev,
              hrdValidated: true,
              financeVerified: true,
            }))
          }
          onCfoApprove={() =>
            setPayrollSignOff({
              hrdValidated: true,
              financeVerified: true,
              cfoApproved: true,
            })
          }
          payrollInputsByEmp={payrollInputsByEmp}
          onUpdatePayrollInput={(employeeId, patch) =>
            setPayrollInputsByEmp((prev) => ({
              ...prev,
              [employeeId]: {
                ...(prev[employeeId] ?? DEFAULT_PAYROLL_ADJUSTMENT),
                ...patch,
              },
            }))
          }
          lastCalculatedAt={lastCalculatedAt}
          onRunCalculation={handleRunCalculation}
        />
      )}

      {activeMenu === 'sigap' && (
        <SigapView
          selectedRole={selectedRole}
          employees={scopedEmployees}
          onUpdateSigap={handleUpdateSigap}
        />
      )}

      {activeMenu === 'approvals' && (
        <ApprovalsView
          selectedRole={selectedRole}
          approvals={scopedApprovals}
          onDecideApproval={handleDecideApproval}
        />
      )}
    </LayoutShell>
  );
}
