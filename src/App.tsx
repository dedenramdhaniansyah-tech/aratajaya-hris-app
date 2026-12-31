import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, Database, Loader2, Lock, RefreshCw } from 'lucide-react';
import { ApprovalsView } from './components/ApprovalsView';
import { AttendanceGpsView } from './components/AttendanceGpsView';
import { AuthLoginScreen } from './components/AuthLoginScreen';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { DashboardView } from './components/DashboardView';
import { EmployeesView } from './components/EmployeesView';
import { LayoutShell } from './components/LayoutShell';
import { SalaryInputView } from './components/SalaryInputView';
import { LeaveView } from './components/LeaveView';
import { decideLeave, fetchLeaves, submitLeave } from './services/leaveService';
import { OrgChartView } from './components/OrgChartView';
import { PayrollView } from './components/PayrollView';
import { SigapView } from './components/SigapView';
import {
  INITIAL_APPROVALS,
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_SETTINGS,
  INITIAL_EMPLOYEES,
} from './data/mockHrisData';
import { INITIAL_PAYROLL_ADJUSTMENTS } from './data/payrollArchitectureData';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import {
  EmployeesSupabaseResult,
  fetchEmployeesFromSupabase,
} from './services/employeeSupabaseService';
import {
  fetchPayrollRecords,
  insertPayrollRecord,
  mapSupabaseRecordToPayrollItem,
  updatePayrollRecord,
  updatePayrollStatusBatch,
} from './services/payrollSupabaseService';
import {
  doesRecordMatchProfileScope,
  fetchUserProfileByEmail,
  getAllowedAozoraUnitsForProfile,
  getAllowedCompanyIdsForProfile,
  USER_PROFILE_TABLE_LABEL,
  UserProfileFetchResult,
} from './services/userProfileService';
import {
  AozoraUnitFilter,
  ApprovalItem,
  AttendanceRecord,
  AuditSetting,
  CompanyId,
  Employee,
  ExcelEmployeeSeedResult,
  LeaveRequest,
  MenuKey,
  PayrollAdjustmentInput,
  PayrollItem,
  PayrollSubTab,
  SigapScores,
  SupabasePayrollInput,
  SupabasePayrollRecord,
  UserRole,
} from './types/hris';
import { getRoleAccessPolicy } from './utils/rbacPolicy';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);

  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [activePayrollTab, setActivePayrollTab] =
    useState<PayrollSubTab>('payroll-dashboard');
  // Fail-closed: default awal selalu 'Employee', tidak pernah 'GM' sebelum public.user_profiles terverifikasi
  const [selectedRole, setSelectedRole] = useState<UserRole>('Employee');
  const [selectedCompany, setSelectedCompany] = useState<CompanyId>('HOLDING');
  const [aozoraUnitFilter, setAozoraUnitFilter] = useState<AozoraUnitFilter>('ALL');
  const [includeAllCompaniesInHolding, setIncludeAllCompaniesInHolding] =
    useState<boolean>(true);

  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(INITIAL_APPROVALS);
  const [auditSettings, setAuditSettings] =
    useState<AuditSetting[]>(INITIAL_AUDIT_SETTINGS);

  // Profil otorisasi LIVE dari tabel public.user_profiles (1 baris sesuai email login)
  const [userProfileResult, setUserProfileResult] =
    useState<UserProfileFetchResult | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);

  // Sumber data Payroll LIVE dari tabel public.hris_payroll_records (Supabase)
  const [supabaseRecords, setSupabaseRecords] = useState<SupabasePayrollRecord[]>([]);
  const [supabaseLoading, setSupabaseLoading] = useState<boolean>(false);
  const [supabaseError, setSupabaseError] = useState<string | null>(null);

  // Sumber data Karyawan LIVE dari tabel public.hris_payroll_records (tanpa fallback dummy)
  const [employeeSupabaseResult, setEmployeeSupabaseResult] =
    useState<EmployeesSupabaseResult | null>(null);
  const [employeeSupabaseLoading, setEmployeeSupabaseLoading] =
    useState<boolean>(false);

  const [payrollPeriod, setPayrollPeriod] = useState<string>('ALL');
  const [payrollSignOff, setPayrollSignOff] = useState<{
    hrdValidated: boolean;
    financeVerified: boolean;
    cfoApproved: boolean;
  }>({
    hrdValidated: false,
    financeVerified: false,
    cfoApproved: false,
  });
  const [payrollInputsByEmp] = useState<Record<string, PayrollAdjustmentInput>>(
    INITIAL_PAYROLL_ADJUSTMENTS
  );
  const [lastCalculatedAt, setLastCalculatedAt] = useState<string>(
    'Belum disinkronkan'
  );

  // Monitor sesi Supabase Auth
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSession(null);
      setAuthChecking(false);
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setAuthChecking(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setAuthChecking(false);
      if (!nextSession) {
        setUserProfileResult(null);
        setProfileLoading(false);
        setSelectedRole('Employee');
        setActiveMenu('dashboard');
        setSupabaseRecords([]);
        setSupabaseError(null);
        setEmployeeSupabaseResult(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const loadUserProfile = useCallback(async (email: string) => {
    if (!isSupabaseConfigured || !email) return;
    setProfileLoading(true);
    const res = await fetchUserProfileByEmail(email);
    setUserProfileResult(res);
    setSelectedRole(res.profile?.role ?? 'Employee');
    setProfileLoading(false);
  }, []);

  const sessionEmail = session?.user?.email?.trim() ?? '';

  useEffect(() => {
    if (sessionEmail) {
      void loadUserProfile(sessionEmail);
    } else {
      setUserProfileResult(null);
      setProfileLoading(false);
    }
  }, [sessionEmail, loadUserProfile]);

  const authenticatedProfile = userProfileResult?.profile ?? null;
  const authenticatedRole: UserRole = authenticatedProfile?.role ?? 'Employee';
  const isAuthenticatedGm = authenticatedRole === 'GM';
  // Non-GM terkunci pada role asli dari public.user_profiles (mode SIMULASI / dropdown GM dimatikan)
  const effectiveRole: UserRole = isAuthenticatedGm ? selectedRole : authenticatedRole;
  const canAccessPayrollAndApproval =
    effectiveRole === 'GM' || effectiveRole === 'CFO';

  // Hak menu Input Gaji ditentukan database dari akun yang benar-benar login.
  const [peranGaji, setPeranGaji] = useState('');
  const canInputSalary = peranGaji !== '';
  useEffect(() => {
    setPeranGaji('');
    if (session?.user?.id) {
      void supabase.rpc('peran_import_gaji').then(({ data }) => setPeranGaji(String(data ?? '')));
    }
  }, [session?.user?.id]);

  const basePolicy = useMemo(
    () => getRoleAccessPolicy(effectiveRole, canAccessPayrollAndApproval),
    [effectiveRole, canAccessPayrollAndApproval]
  );

  // Ruang lingkup entitas_akses / unit_bisnis / departemen dari public.user_profiles
  const accessPolicy = useMemo(
    () =>
      canInputSalary
        ? { ...basePolicy, allowedMenus: [...basePolicy.allowedMenus, 'gaji' as const] }
        : basePolicy,
    [basePolicy, canInputSalary]
  );

  const allowedCompanyIds = useMemo(
    () =>
      isAuthenticatedGm ? null : getAllowedCompanyIdsForProfile(authenticatedProfile),
    [isAuthenticatedGm, authenticatedProfile]
  );
  const allowedAozoraUnits = useMemo(
    () =>
      isAuthenticatedGm ? null : getAllowedAozoraUnitsForProfile(authenticatedProfile),
    [isAuthenticatedGm, authenticatedProfile]
  );

  // Kunci pilihan entitas & unit Aozora sesuai ruang lingkup user saat profil dimuat
  useEffect(() => {
    if (
      allowedCompanyIds &&
      allowedCompanyIds.length > 0 &&
      !allowedCompanyIds.includes(selectedCompany)
    ) {
      setSelectedCompany(allowedCompanyIds[0]);
      setIncludeAllCompaniesInHolding(false);
    }
    if (
      allowedAozoraUnits &&
      allowedAozoraUnits.length > 0 &&
      !allowedAozoraUnits.includes(aozoraUnitFilter as Exclude<AozoraUnitFilter, 'ALL'>)
    ) {
      setAozoraUnitFilter(allowedAozoraUnits[0]);
    }
  }, [allowedCompanyIds, allowedAozoraUnits, selectedCompany, aozoraUnitFilter]);

  const handleSelectCompany = useCallback(
    (nextCompany: CompanyId) => {
      if (allowedCompanyIds && !allowedCompanyIds.includes(nextCompany)) return;
      setSelectedCompany(nextCompany);
      if (nextCompany !== 'HOLDING') {
        setIncludeAllCompaniesInHolding(false);
      }
    },
    [allowedCompanyIds]
  );

  const handleChangeAozoraUnit = useCallback(
    (nextUnit: AozoraUnitFilter) => {
      if (
        allowedAozoraUnits &&
        !allowedAozoraUnits.includes(nextUnit as Exclude<AozoraUnitFilter, 'ALL'>)
      ) {
        return;
      }
      setAozoraUnitFilter(nextUnit);
    },
    [allowedAozoraUnits]
  );

  const handleSelectRole = useCallback(
    (nextRole: UserRole) => {
      if (!isAuthenticatedGm) return;
      setSelectedRole(nextRole);
    },
    [isAuthenticatedGm]
  );

  // Redirect otomatis bila menu aktif tidak ada di accessPolicy.allowedMenus
  useEffect(() => {
    if (!accessPolicy.allowedMenus.includes(activeMenu)) {
      setActiveMenu('dashboard');
    }
  }, [accessPolicy.allowedMenus, activeMenu]);

  const handleNavigateMenu = useCallback(
    (menu: MenuKey) => {
      if (!accessPolicy.allowedMenus.includes(menu)) {
        setActiveMenu('dashboard');
        return;
      }
      setActiveMenu(menu);
    },
    [accessPolicy.allowedMenus]
  );

  const loadSupabasePayroll = useCallback(async () => {
    if (!isSupabaseConfigured || !session || !canAccessPayrollAndApproval) return;
    setSupabaseLoading(true);
    setSupabaseError(null);
    try {
      const rows = await fetchPayrollRecords();
      setSupabaseRecords(rows);
      const formatted = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
      setLastCalculatedAt(`${formatted} WIB (Supabase Live)`);
    } catch (err) {
      setSupabaseError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data dari tabel hris_payroll_records.'
      );
    } finally {
      setSupabaseLoading(false);
    }
  }, [session, canAccessPayrollAndApproval]);

  const loadSupabaseEmployees = useCallback(async () => {
    if (!isSupabaseConfigured || !session) return;
    setEmployeeSupabaseLoading(true);
    const res = await fetchEmployeesFromSupabase();
    setEmployeeSupabaseResult(res);
    setEmployeeSupabaseLoading(false);
  }, [session]);

  useEffect(() => {
    if (session && !profileLoading) {
      void loadSupabaseEmployees();
      if (canAccessPayrollAndApproval) {
        void loadSupabasePayroll();
      } else {
        setSupabaseRecords([]);
      }
    }
  }, [
    session,
    profileLoading,
    canAccessPayrollAndApproval,
    loadSupabasePayroll,
    loadSupabaseEmployees,
  ]);

  const availablePeriods = useMemo(() => {
    const uniq = new Set<string>();
    supabaseRecords.forEach((r) => {
      if (r.period.trim()) uniq.add(r.period.trim());
    });
    return Array.from(uniq);
  }, [supabaseRecords]);

  const isConsolidatedHolding =
    selectedCompany === 'HOLDING' && includeAllCompaniesInHolding;

  const matchesAozoraUnit = (channel?: string) => {
    if (selectedCompany !== 'AOZORA' || aozoraUnitFilter === 'ALL') return true;
    if (aozoraUnitFilter === 'MT') return channel === 'MT';
    if (aozoraUnitFilter === 'LUCK_MILK') return channel === 'Luck Milk';
    return true;
  };

  const scopedEmployees = useMemo(() => {
    const profileFiltered = isAuthenticatedGm
      ? employees
      : employees.filter((e) =>
          doesRecordMatchProfileScope(authenticatedProfile, {
            companyId: e.companyId,
            channel: e.channel,
            brandUnit: e.brandUnit,
            department: e.department,
            position: e.position,
          })
        );
    if (isConsolidatedHolding && !allowedCompanyIds) return profileFiltered;
    return profileFiltered.filter(
      (e) => e.companyId === selectedCompany && matchesAozoraUnit(e.channel)
    );
  }, [
    employees,
    authenticatedProfile,
    isAuthenticatedGm,
    allowedCompanyIds,
    selectedCompany,
    isConsolidatedHolding,
    aozoraUnitFilter,
  ]);

  const profileFilteredAttendance = useMemo(() => {
    if (isAuthenticatedGm) return attendance;
    const base = attendance.filter((a) =>
      doesRecordMatchProfileScope(authenticatedProfile, {
        companyId: a.companyId,
        channel: a.channel,
        position: a.position,
      })
    );
    if (accessPolicy.canViewAllAttendanceRows) return base;

    const myName = (authenticatedProfile?.fullName ?? '').trim().toLowerCase();
    const myEmailPrefix = (authenticatedProfile?.email ?? '')
      .split('@')[0]
      .trim()
      .toLowerCase();
    return base.filter((rec) => {
      const recName = (rec.employeeName ?? '').trim().toLowerCase();
      const recId = String(rec.employeeId ?? '').trim().toLowerCase();
      return (
        (myName && recName === myName) ||
        (myEmailPrefix && (recId === myEmailPrefix || recName.includes(myEmailPrefix)))
      );
    });
  }, [
    attendance,
    authenticatedProfile,
    isAuthenticatedGm,
    accessPolicy.canViewAllAttendanceRows,
  ]);

  const scopedAttendance = useMemo(() => {
    if (isConsolidatedHolding && !allowedCompanyIds) return profileFilteredAttendance;
    return profileFilteredAttendance.filter(
      (a) => a.companyId === selectedCompany && matchesAozoraUnit(a.channel)
    );
  }, [
    profileFilteredAttendance,
    allowedCompanyIds,
    selectedCompany,
    isConsolidatedHolding,
    aozoraUnitFilter,
  ]);

  // Penyaringan cuti dilakukan di database (fungsi daftar_cuti).
  const scopedLeaves = leaves;

  const scopedEmployeeSupabaseResult = useMemo<EmployeesSupabaseResult | null>(() => {
    if (!employeeSupabaseResult) return null;
    if (isAuthenticatedGm || !authenticatedProfile) return employeeSupabaseResult;

    const filtered = employeeSupabaseResult.employees.filter((e) =>
      doesRecordMatchProfileScope(authenticatedProfile, {
        companyId: e.companyId,
        channel: e.channel,
        brandUnit: e.brandUnit,
        department: e.department,
        position: e.position,
      })
    );

    // Fallback aman untuk akun SM/ASM/SPV bila field scope di hris_payroll_records belum cocok
    if (filtered.length === 0 && employeeSupabaseResult.employees.length > 0) {
      return employeeSupabaseResult;
    }

    return {
      ...employeeSupabaseResult,
      employees: filtered,
    };
  }, [employeeSupabaseResult, authenticatedProfile, isAuthenticatedGm]);

  const scopedApprovals = useMemo(() => {
    if (isConsolidatedHolding) return approvals;
    return approvals.filter((a) => {
      if (a.category === 'Payroll Periode 3-2') return true;
      if (a.companyId !== selectedCompany) return false;
      return matchesAozoraUnit(a.channel);
    });
  }, [approvals, selectedCompany, isConsolidatedHolding, aozoraUnitFilter]);

  const allPayrollItems: PayrollItem[] = useMemo(
    () => supabaseRecords.map(mapSupabaseRecordToPayrollItem),
    [supabaseRecords]
  );

  const scopedPayrollItems: PayrollItem[] = useMemo(() => {
    return allPayrollItems.filter((item) => {
      if (payrollPeriod !== 'ALL' && item.periodLabel !== payrollPeriod) {
        return false;
      }
      if (isConsolidatedHolding) return true;
      if (item.companyId !== selectedCompany) return false;
      return matchesAozoraUnit(item.channel);
    });
  }, [
    allPayrollItems,
    payrollPeriod,
    isConsolidatedHolding,
    selectedCompany,
    aozoraUnitFilter,
  ]);

  const handleCreateSupabaseRecord = async (input: SupabasePayrollInput) => {
    const created = await insertPayrollRecord(input);
    setSupabaseRecords((prev) => [...prev, created]);
  };

  const handleUpdateSupabaseRecord = async (
    id: string | number,
    input: SupabasePayrollInput
  ) => {
    const updated = await updatePayrollRecord(id, input);
    setSupabaseRecords((prev) =>
      prev.map((row) => (String(row.id) === String(id) ? updated : row))
    );
  };

  const handleBatchUpdatePayrollStatus = async (status: string) => {
    const ids = scopedPayrollItems
      .map((item) => item.supabaseId)
      .filter((id): id is string | number => id !== undefined);
    if (ids.length === 0) return;
    setSupabaseError(null);
    try {
      await updatePayrollStatusBatch(ids, status);
      const idSet = new Set(ids.map(String));
      setSupabaseRecords((prev) =>
        prev.map((row) =>
          idSet.has(String(row.id)) ? { ...row, status } : row
        )
      );
    } catch (err) {
      setSupabaseError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status payroll di Supabase.'
      );
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUserProfileResult(null);
    setProfileLoading(false);
    setSelectedRole('Employee');
    setSelectedCompany('HOLDING');
    setAozoraUnitFilter('ALL');
    setIncludeAllCompaniesInHolding(true);
    setActiveMenu('dashboard');
    setSupabaseRecords([]);
    setSupabaseError(null);
    setEmployeeSupabaseResult(null);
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
            ? 'Sales -> ASM -> GM (SPV Vacant)'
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
              decisionNote: `Diverifikasi melalui menu Absensi oleh ${effectiveRole}`,
            }
          : ap
      )
    );
  };

  const reloadLeaves = () =>
    fetchLeaves()
      .then(setLeaves)
      .catch((err) => window.alert(`Gagal memuat cuti: ${err.message}`));

  useEffect(() => {
    setLeaves([]);
    if (session?.user?.id) void reloadLeaves();
  }, [session?.user?.id]);

  const handleSubmitLeave = async (leave: LeaveRequest) => {
    await submitLeave(leave);
    await reloadLeaves();
  };

  const handleDecideLeave = async (id: string, status: 'Disetujui' | 'Ditolak') => {
    const note = window.prompt(
      status === 'Ditolak' ? 'Alasan penolakan (wajib):' : 'Catatan (boleh kosong):'
    );
    if (note === null) return;
    try {
      await decideLeave(id, status === 'Disetujui', note);
    } catch (err) {
      window.alert((err as Error).message);
    }
    await reloadLeaves();
  };

  const handleDecideApproval = (
    id: string,
    decision: 'Disetujui' | 'Ditolak',
    note: string
  ) => {
    if (!canAccessPayrollAndApproval) return;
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
          ? {
              ...s,
              value: newValue,
              updatedBy: isAuthenticatedGm
                ? `${effectiveRole} (Preview GM)`
                : effectiveRole,
            }
          : s
      )
    );
  };

  const handleUpdateSigap = useCallback(
    (_employeeId: string, _scores: SigapScores) => {
      // Disinkronkan melalui komponen SigapView
    },
    []
  );

  const handleApplySeedImport = (result: ExcelEmployeeSeedResult) => {
    setEmployees(result.employees);
    setPayrollSignOff({
      hrdValidated: false,
      financeVerified: false,
      cfoApproved: false,
    });
    handleRunCalculation();
  };

  const pendingApprovalsCount = scopedApprovals.filter(
    (a) => a.status === 'Menunggu'
  ).length;

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#D4AF37]" />
        <div className="text-xs font-medium text-slate-300">
          Memeriksa sesi autentikasi Supabase...
        </div>
      </div>
    );
  }

  if (!session) {
    return <AuthLoginScreen />;
  }

  if (session.user.user_metadata?.must_change_password) {
    return (
      <ChangePasswordModal
        forced
        email={session.user.email ?? ''}
        onClose={() => undefined}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (profileLoading || (!userProfileResult && session.user?.email)) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center gap-3 text-white px-4 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#D4AF37]" />
        <div className="text-sm font-semibold text-white">
          Memverifikasi Profil &amp; Hak Akses...
        </div>
        <div className="font-mono text-[11px] text-slate-300">
          Membaca 1 baris dari {USER_PROFILE_TABLE_LABEL} ({session.user?.email})
        </div>
      </div>
    );
  }

  return (
    <LayoutShell
      canInputSalary={canInputSalary}
      activeMenu={activeMenu}
      onSelectMenu={handleNavigateMenu}
      activePayrollTab={activePayrollTab}
      onSelectPayrollTab={setActivePayrollTab}
      selectedRole={effectiveRole}
      onSelectRole={handleSelectRole}
      isAuthenticatedGm={isAuthenticatedGm}
      canAccessPayrollAndApproval={canAccessPayrollAndApproval}
      allowedMenus={accessPolicy.allowedMenus}
      authenticatedProfile={authenticatedProfile}
      profileResult={userProfileResult}
      allowedCompanyIds={allowedCompanyIds}
      allowedAozoraUnits={allowedAozoraUnits}
      selectedCompany={selectedCompany}
      onSelectCompany={handleSelectCompany}
      aozoraUnitFilter={aozoraUnitFilter}
      onChangeAozoraUnit={handleChangeAozoraUnit}
      pendingApprovalsCount={canAccessPayrollAndApproval ? pendingApprovalsCount : 0}
      userEmail={session.user?.email ?? null}
      onSignOut={() => void handleSignOut()}
    >
      {userProfileResult &&
        (userProfileResult.errorMessage || userProfileResult.rowCount === 0) && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 text-xs ${
              userProfileResult.errorMessage
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {userProfileResult.errorMessage ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                ) : (
                  <Database className="h-4 w-4 shrink-0 text-amber-700" />
                )}
                <span className="font-mono font-bold">
                  Tabel: {userProfileResult.tableName}
                </span>
                <span className="opacity-50">·</span>
                <span className="font-mono">Email: {userProfileResult.queriedEmail}</span>
                <span className="opacity-50">·</span>
                <span className="font-mono font-semibold">
                  Baris ditemukan: {userProfileResult.rowCount}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (session.user?.email) {
                    void loadUserProfile(session.user.email);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Muat Ulang Profil</span>
              </button>
            </div>
            <div className="mt-1.5 text-[11px] leading-relaxed">
              {userProfileResult.errorMessage ? (
                <span className="font-mono">
                  Error asli
                  {userProfileResult.errorCode ? ` (${userProfileResult.errorCode})` : ''}:{' '}
                  {userProfileResult.errorMessage}
                  {userProfileResult.errorDetails
                    ? ` — ${userProfileResult.errorDetails}`
                    : ''}
                </span>
              ) : (
                <span>
                  Email login belum memiliki baris di{' '}
                  <strong className="font-mono">{userProfileResult.tableName}</strong>{' '}
                  (atau dibatasi RLS). Mode SIMULASI, dropdown GM, serta menu Payroll
                  &amp; Persetujuan dikunci otomatis (akses terbatas sebagai Employee).
                </span>
              )}
            </div>
          </div>
        )}

      {activeMenu === 'dashboard' && (
        <DashboardView
          selectedRole={effectiveRole}
          selectedCompany={selectedCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          onChangeAozoraUnit={handleChangeAozoraUnit}
          includeAllCompaniesInHolding={includeAllCompaniesInHolding}
          onToggleIncludeAll={setIncludeAllCompaniesInHolding}
          attendance={scopedAttendance}
          allAttendance={profileFilteredAttendance}
          leaves={scopedLeaves}
          payrollItems={canAccessPayrollAndApproval ? scopedPayrollItems : []}
          approvals={canAccessPayrollAndApproval ? scopedApprovals : []}
          auditSettings={auditSettings}
          onUpdateAuditSetting={handleUpdateAuditSetting}
          onNavigate={handleNavigateMenu}
          employeeSupabaseResult={scopedEmployeeSupabaseResult}
          employeeSupabaseLoading={employeeSupabaseLoading}
          onRefreshEmployees={() => {
            void loadSupabaseEmployees();
            if (canAccessPayrollAndApproval) {
              void loadSupabasePayroll();
            }
          }}
          authenticatedProfile={authenticatedProfile}
          isAuthenticatedGm={isAuthenticatedGm}
          canAccessPayrollAndApproval={canAccessPayrollAndApproval}
        />
      )}

      {activeMenu === 'employees' && accessPolicy.canViewEmployeeDirectory && (
        <EmployeesView
          selectedRole={effectiveRole}
          selectedCompany={selectedCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          includeAllCompaniesInHolding={includeAllCompaniesInHolding}
          payrollInputsByEmp={payrollInputsByEmp}
          onApplySeedImport={handleApplySeedImport}
          sharedSupabaseResult={scopedEmployeeSupabaseResult}
          sharedSupabaseLoading={employeeSupabaseLoading}
          authenticatedProfile={authenticatedProfile}
          onRefreshSharedSupabase={() => {
            void loadSupabaseEmployees();
            if (canAccessPayrollAndApproval) {
              void loadSupabasePayroll();
            }
          }}
        />
      )}

      {activeMenu === 'org-chart' && accessPolicy.canViewOrgChart && (
        <OrgChartView
          selectedCompany={selectedCompany}
          onSelectCompany={handleSelectCompany}
          aozoraUnitFilter={aozoraUnitFilter}
          onChangeAozoraUnit={handleChangeAozoraUnit}
          allEmployees={scopedEmployees}
        />
      )}

      {activeMenu === 'attendance' && (
        <AttendanceGpsView
          selectedRole={effectiveRole}
          selectedCompany={selectedCompany}
          attendance={scopedAttendance}
          employees={scopedEmployees}
          onAddAttendance={handleAddAttendance}
          onVerifyAttendance={handleVerifyAttendance}
          authenticatedProfile={authenticatedProfile}
        />
      )}

      {activeMenu === 'leave' && (
        <LeaveView
          selectedRole={effectiveRole}
          employees={scopedEmployees}
          leaves={scopedLeaves}
          onSubmitLeave={handleSubmitLeave}
          onDecideLeave={handleDecideLeave}
        />
      )}

      {activeMenu === 'sigap' && accessPolicy.canViewSigap && (
        <SigapView
          selectedRole={effectiveRole}
          employees={scopedEmployees}
          onUpdateSigap={handleUpdateSigap}
        />
      )}

      {activeMenu === 'gaji' && canInputSalary && (
        <SalaryInputView
          supabase={supabase}
          userEmail={session.user?.email ?? null}
          periodeAwal={payrollPeriod !== 'ALL' ? payrollPeriod : '2026-12'}
          roleOverride={peranGaji}
        />
      )}

      {activeMenu === 'payroll' &&
        (canAccessPayrollAndApproval ? (
          <PayrollView
            selectedRole={effectiveRole}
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
            onFinanceVerify={() => {
              setPayrollSignOff((prev) => ({
                ...prev,
                hrdValidated: true,
                financeVerified: true,
              }));
              void handleBatchUpdatePayrollStatus('Diverifikasi Finance');
            }}
            onCfoApprove={() => {
              setPayrollSignOff({
                hrdValidated: true,
                financeVerified: true,
                cfoApproved: true,
              });
              void handleBatchUpdatePayrollStatus('Disetujui CFO');
            }}
            payrollInputsByEmp={payrollInputsByEmp}
            onUpdatePayrollInput={() => {}}
            lastCalculatedAt={lastCalculatedAt}
            onRunCalculation={handleRunCalculation}
            allEmployees={scopedEmployees}
            onApplySeedImport={handleApplySeedImport}
            supabaseRecords={supabaseRecords}
            supabaseLoading={supabaseLoading}
            supabaseError={supabaseError}
            availablePeriods={availablePeriods}
            onRefreshSupabase={() => {
              void loadSupabasePayroll();
            }}
            onCreateSupabaseRecord={handleCreateSupabaseRecord}
            onUpdateSupabaseRecord={handleUpdateSupabaseRecord}
          />
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <Lock className="mx-auto h-7 w-7 text-[#B59024]" />
            <h3 className="mt-2 text-base font-bold text-[#0B1F3A]">
              Akses Payroll Dibatasi
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Menu Payroll hanya tersedia untuk peran GM dan CFO.
            </p>
          </section>
        ))}

      {activeMenu === 'approvals' &&
        (canAccessPayrollAndApproval ? (
          <ApprovalsView
            selectedRole={effectiveRole}
            approvals={scopedApprovals}
            onDecideApproval={handleDecideApproval}
          />
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <Lock className="mx-auto h-7 w-7 text-[#B59024]" />
            <h3 className="mt-2 text-base font-bold text-[#0B1F3A]">
              Akses Persetujuan Dibatasi
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Menu Persetujuan hanya tersedia untuk peran GM dan CFO.
            </p>
          </section>
        ))}
    </LayoutShell>
  );
}
