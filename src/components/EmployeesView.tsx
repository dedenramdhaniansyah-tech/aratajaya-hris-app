import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Database,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { COMPANIES } from '../data/mockHrisData';
import {
  EMPLOYEE_SOURCE_TABLE_LABEL,
  EmployeesSupabaseResult,
  fetchEmployeesFromSupabase,
} from '../services/employeeSupabaseService';
import { insertPayrollRecord } from '../services/payrollSupabaseService';
import { UserProfileRecord } from '../services/userProfileService';
import {
  AozoraUnitFilter,
  CompanyId,
  Employee,
  ExcelEmployeeSeedResult,
  PayrollAdjustmentInput,
  TradeChannel,
  UserRole,
} from '../types/hris';
import {
  findEmployeeById,
  formatRupiah,
  getInitials,
  getReportingPathLabel,
  getSigapAverage,
} from '../utils/formatters';
import { ImportSeedModal } from './ImportSeedModal';

interface EmployeesViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  aozoraUnitFilter?: AozoraUnitFilter;
  includeAllCompaniesInHolding?: boolean;
  payrollInputsByEmp?: Record<string, PayrollAdjustmentInput>;
  onApplySeedImport?: (result: ExcelEmployeeSeedResult) => void;
  sharedSupabaseResult?: EmployeesSupabaseResult | null;
  sharedSupabaseLoading?: boolean;
  onRefreshSharedSupabase?: () => void;
  authenticatedProfile?: UserProfileRecord | null;
}

const COMPANY_ID_TO_ENTITY: Record<CompanyId, string> = {
  HOLDING: 'PT Arata Jaya Mandiri ( Corp )',
  AJM: 'PT Arata Jaya Mandiri',
  AML: 'PT Amerta Makmur Laksana',
  KJN: 'PT Kounna Jaya Nusantara',
  AOZORA: 'PT Aozora Karya',
};

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  selectedRole,
  selectedCompany,
  aozoraUnitFilter = 'ALL',
  includeAllCompaniesInHolding = true,
  payrollInputsByEmp,
  onApplySeedImport,
  sharedSupabaseResult,
  sharedSupabaseLoading,
  onRefreshSharedSupabase,
  authenticatedProfile = null,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [channelAutoApplied, setChannelAutoApplied] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [leaderFilter, setLeaderFilter] = useState<string>('ALL');
  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const canImportSeed =
    selectedRole === 'GM' || selectedRole === 'Head HRD' || selectedRole === 'IT Admin';

  // Auto-pilih jalur GT untuk akun SM/ASM/SPV dengan unit_bisnis BISNIS GT (sekali saja)
  useEffect(() => {
    if (channelAutoApplied) return;
    const unitNorm = (authenticatedProfile?.unitBisnisRaw ?? '').trim().toUpperCase();
    const titleNorm = `${authenticatedProfile?.roleRaw ?? ''} ${authenticatedProfile?.title ?? ''}`
      .trim()
      .toUpperCase();
    if (
      selectedRole === 'Supervisor' &&
      (unitNorm.includes('BISNIS GT') || unitNorm === 'GT' || /\bSM\s*GT\b/.test(titleNorm))
    ) {
      setChannelFilter('GT');
      setChannelAutoApplied(true);
    }
  }, [authenticatedProfile, channelAutoApplied, selectedRole]);

  // Sumber data Supabase langsung — tanpa fallback dummy
  const usesSharedState = onRefreshSharedSupabase !== undefined;
  const [localLoading, setLocalLoading] = useState<boolean>(!usesSharedState);
  const [localSupabaseResult, setLocalSupabaseResult] =
    useState<EmployeesSupabaseResult | null>(null);
  const loading = usesSharedState ? Boolean(sharedSupabaseLoading) : localLoading;
  const supabaseResult = usesSharedState
    ? sharedSupabaseResult ?? null
    : localSupabaseResult;

  // Override manual hanya jika user menjalankan Import Data (XLSX/CSV/JSON)
  const [manualImportEmployees, setManualImportEmployees] = useState<Employee[] | null>(
    null
  );
  const [manualImportLabel, setManualImportLabel] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState<CompanyId>(
    selectedCompany === 'HOLDING' ? 'AJM' : selectedCompany
  );
  const [newPosition, setNewPosition] = useState('Sales Representative GT');
  const [newLevel, setNewLevel] = useState<Employee['level']>('Sales');
  const [newChannel, setNewChannel] = useState<TradeChannel>('GT');
  const [newArea, setNewArea] = useState('Bandung Raya');
  const [newSalary, setNewSalary] = useState('5800000');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadFromSupabase = useCallback(async () => {
    if (usesSharedState) {
      onRefreshSharedSupabase?.();
      return;
    }
    setLocalLoading(true);
    const res = await fetchEmployeesFromSupabase();
    setLocalSupabaseResult(res);
    setLocalLoading(false);
  }, [usesSharedState, onRefreshSharedSupabase]);

  useEffect(() => {
    if (!usesSharedState) {
      void loadFromSupabase();
    }
  }, [usesSharedState, loadFromSupabase]);

  const canManageEmployees =
    selectedRole === 'GM' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'IT Admin';

  const canViewIndividualSalary =
    selectedRole === 'Head HRD' ||
    selectedRole === 'CFO' ||
    selectedRole === 'Finance';

  const isManualImportActive = manualImportEmployees !== null;
  const activeAllEmployees = useMemo<Employee[]>(() => {
    if (manualImportEmployees !== null) return manualImportEmployees;
    return supabaseResult?.employees ?? [];
  }, [manualImportEmployees, supabaseResult]);

  const scopedActiveEmployees = useMemo(() => {
    const isConsolidatedHolding =
      selectedCompany === 'HOLDING' && includeAllCompaniesInHolding;
    if (isConsolidatedHolding) return activeAllEmployees;

    const strictMatched = activeAllEmployees.filter((emp) => {
      if (emp.companyId !== selectedCompany) return false;
      if (selectedCompany === 'AOZORA' && aozoraUnitFilter !== 'ALL') {
        if (aozoraUnitFilter === 'MT') return emp.channel === 'MT';
        if (aozoraUnitFilter === 'LUCK_MILK') return emp.channel === 'Luck Milk';
      }
      return true;
    });

    // Jika Holding non-konsolidasi mengembalikan 0 baris padahal data live tersedia,
    // tampilkan seluruh baris aktif agar akun SM/ASM tidak terputus total.
    if (strictMatched.length === 0 && selectedCompany === 'HOLDING' && activeAllEmployees.length > 0) {
      return activeAllEmployees;
    }

    return strictMatched;
  }, [
    activeAllEmployees,
    selectedCompany,
    includeAllCompaniesInHolding,
    aozoraUnitFilter,
  ]);

  const leaderOptions = useMemo(() => {
    const byId = new Map<string, Employee>();
    activeAllEmployees.forEach((emp) => byId.set(emp.id, emp));

    const directCount = new Map<string, number>();
    scopedActiveEmployees.forEach((emp) => {
      if (emp.reportsToId && byId.has(emp.reportsToId)) {
        directCount.set(
          emp.reportsToId,
          (directCount.get(emp.reportsToId) ?? 0) + 1
        );
      }
    });

    return Array.from(directCount.entries())
      .map(([id, count]) => ({
        id,
        name: byId.get(id)?.name ?? id,
        position: byId.get(id)?.position ?? '',
        count,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeAllEmployees, scopedActiveEmployees]);

  const selectedTeamIds = useMemo(() => {
    if (leaderFilter === 'ALL' || leaderFilter === 'ROOT') return null;

    const childrenMap = new Map<string, string[]>();
    activeAllEmployees.forEach((emp) => {
      if (emp.reportsToId) {
        const list = childrenMap.get(emp.reportsToId) ?? [];
        list.push(emp.id);
        childrenMap.set(emp.reportsToId, list);
      }
    });

    const visited = new Set<string>([leaderFilter]);
    const queue = [leaderFilter];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const children = childrenMap.get(current) ?? [];
      for (const childId of children) {
        if (!visited.has(childId)) {
          visited.add(childId);
          queue.push(childId);
        }
      }
    }
    return visited;
  }, [activeAllEmployees, leaderFilter]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedActiveEmployees.filter((emp) => {
      const matchesSearch =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        emp.nip.toLowerCase().includes(q) ||
        emp.position.toLowerCase().includes(q) ||
        emp.locationArea.toLowerCase().includes(q);
      const matchesChannel = channelFilter === 'ALL' || emp.channel === channelFilter;
      const matchesStatus = statusFilter === 'ALL' || emp.status === statusFilter;
      const matchesLeader =
        leaderFilter === 'ALL'
          ? true
          : leaderFilter === 'ROOT'
          ? !emp.reportsToId
          : selectedTeamIds?.has(emp.id) ?? false;
      return matchesSearch && matchesChannel && matchesStatus && matchesLeader;
    });
  }, [
    scopedActiveEmployees,
    searchQuery,
    channelFilter,
    statusFilter,
    leaderFilter,
    selectedTeamIds,
  ]);

  const selectedLeaderOption = useMemo(
    () => leaderOptions.find((l) => l.id === leaderFilter) ?? null,
    [leaderOptions, leaderFilter]
  );

  const handleApplyManualImport = (result: ExcelEmployeeSeedResult) => {
    setManualImportEmployees(result.employees);
    setManualImportLabel(
      `Import manual (${result.employees.length} baris karyawan)`
    );
    onApplySeedImport?.(result);
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreateSubmitting(true);
    setCreateError(null);

    try {
      const periodLabel = 'Periode 3 s.d. 2';
      const unitLabel =
        newCompany === 'AOZORA'
          ? newChannel === 'MT'
            ? 'Bisnis MT'
            : 'Bisnis Luck Milk'
          : newArea.trim() || newChannel;

      await insertPayrollRecord({
        period: periodLabel,
        name: newName.trim(),
        entity: COMPANY_ID_TO_ENTITY[newCompany] || 'PT Arata Jaya Mandiri ( Corp )',
        unit: unitLabel,
        role: newPosition.trim() || newLevel,
        base: Math.max(0, Number(newSalary) || 0),
        allow: 0,
        ded: 0,
        status: 'Draft',
      });

      setManualImportEmployees(null);
      setManualImportLabel(null);
      setShowAddModal(false);
      setNewName('');
      await loadFromSupabase();
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan karyawan ke Supabase.'
      );
    } finally {
      setCreateSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar & Filters */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NIP, jabatan, atau wilayah..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:border-[#0B1F3A] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter Jalur atau Channel"
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
            >
              <option value="ALL">Semua Jalur / Unit</option>
              <option value="HO">Head Office (HO)</option>
              <option value="GT">General Trade (GT)</option>
              <option value="MT">Modern Trade (MT)</option>
              <option value="Luck Milk">Unit Luck Milk (Aozora)</option>
              <option value="Logistik">Logistik &amp; Armada</option>
            </select>

            <select
              value={leaderFilter}
              onChange={(e) => setLeaderFilter(e.target.value)}
              aria-label="Filter Tim atau Leader"
              className="max-w-[260px] rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
            >
              <option value="ALL">Semua Tim / Leader</option>
              <option value="ROOT">Langsung GM / Pucuk</option>
              {leaderOptions.map((leader) => (
                <option key={leader.id} value={leader.id}>
                  {leader.name} ({leader.count} langsung)
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {['ALL', 'Aktif', 'Cuti', 'Vacant'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {st === 'ALL' ? 'Semua' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canImportSeed && onApplySeedImport && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#FBF8EE] px-3.5 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#f4ecd3] whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4 text-[#B59024]" />
                <span>Import Data (XLSX/CSV/JSON)</span>
              </button>
            )}
            {canManageEmployees && (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 text-[#D4AF37]" />
                <span>Tambah Karyawan</span>
              </button>
            )}
          </div>
        </div>

        {/* Panel Diagnostik Sumber Data Supabase (Transparan — Tanpa Fallback Dummy) */}
        <div
          className={`mt-4 rounded-xl border p-3.5 text-xs ${
            isManualImportActive
              ? 'border-[#D4AF37]/60 bg-[#FBF8EE] text-[#6B5310]'
              : loading
              ? 'border-slate-200 bg-slate-50 text-slate-600'
              : supabaseResult?.errorMessage
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : (supabaseResult?.rawRowCount ?? 0) === 0
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#0B1F3A] shrink-0" />
              ) : supabaseResult?.errorMessage && !isManualImportActive ? (
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              ) : (
                <Database className="h-4 w-4 shrink-0" />
              )}
              <span className="font-mono font-bold">
                Tabel: {supabaseResult?.tableName ?? EMPLOYEE_SOURCE_TABLE_LABEL}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono font-semibold tabular-nums">
                Baris diambil: {loading ? '...' : supabaseResult?.rawRowCount ?? 0}
              </span>
              {!loading &&
                !supabaseResult?.errorMessage &&
                (supabaseResult?.rawRowCount ?? 0) > 0 && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums">
                      Karyawan unik: {supabaseResult?.employees.length ?? 0}
                    </span>
                    {supabaseResult?.totalTableCount !== null &&
                      supabaseResult?.totalTableCount !== undefined &&
                      supabaseResult.totalTableCount >
                        (supabaseResult.rawRowCount ?? 0) && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono font-semibold text-amber-800 tabular-nums">
                            Total di tabel: {supabaseResult.totalTableCount} baris
                            (terpotong batas halaman)
                          </span>
                        </>
                      )}
                  </>
                )}
              {isManualImportActive && (
                <span className="rounded border border-[#D4AF37] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  {manualImportLabel}
                </span>
              )}
              {!isManualImportActive && !loading && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    supabaseResult?.errorMessage
                      ? 'border-rose-300 bg-white text-rose-700'
                      : (supabaseResult?.rawRowCount ?? 0) === 0
                      ? 'border-amber-300 bg-white text-amber-800'
                      : 'border-emerald-300 bg-white text-emerald-800'
                  }`}
                >
                  {supabaseResult?.errorMessage
                    ? 'GAGAL QUERY SUPABASE'
                    : (supabaseResult?.rawRowCount ?? 0) === 0
                    ? 'SUPABASE KOSONG (0 BARIS)'
                    : 'SUPABASE LIVE'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {supabaseResult?.fetchedAt && !loading && (
                <span className="font-mono text-[11px] opacity-80">
                  {supabaseResult.fetchedAt}
                </span>
              )}
              {isManualImportActive && (
                <button
                  type="button"
                  onClick={() => {
                    setManualImportEmployees(null);
                    setManualImportLabel(null);
                  }}
                  className="rounded-md border border-[#D4AF37] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                >
                  Kembali ke Supabase Live
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadFromSupabase()}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-md border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`}
                />
                <span>Muat Ulang</span>
              </button>
            </div>
          </div>

          {!isManualImportActive && !loading && supabaseResult?.errorMessage && (
            <div className="mt-2.5 rounded-lg border border-rose-200 bg-white px-3 py-2 font-mono text-[11px] text-rose-800 break-words">
              <div className="font-bold">
                Pesan error asli
                {supabaseResult.errorCode ? ` (Kode: ${supabaseResult.errorCode})` : ''}:
              </div>
              <div className="mt-0.5">{supabaseResult.errorMessage}</div>
              {supabaseResult.errorDetails && (
                <div className="mt-1 text-rose-600">
                  {supabaseResult.errorDetails}
                </div>
              )}
            </div>
          )}

          {!isManualImportActive &&
            !loading &&
            !supabaseResult?.errorMessage &&
            (supabaseResult?.rawRowCount ?? 0) === 0 && (
              <div className="mt-2 text-[11px] leading-relaxed">
                Query ke{' '}
                <strong className="font-mono">
                  {supabaseResult?.tableName ?? EMPLOYEE_SOURCE_TABLE_LABEL}
                </strong>{' '}
                berhasil namun mengembalikan <strong>0 baris</strong> (tabel masih
                kosong atau dibatasi oleh kebijakan RLS akun yang login).
              </div>
            )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span>
              Menampilkan{' '}
              <strong className="text-[#0B1F3A]">{filteredEmployees.length}</strong>{' '}
              dari{' '}
              <strong className="text-[#0B1F3A]">
                {scopedActiveEmployees.length}
              </strong>{' '}
              karyawan sesuai filter entitas ({activeAllEmployees.length} total
              aktif di layar)
            </span>
            {channelFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setChannelFilter('ALL')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-100"
              >
                Reset Jalur ({channelFilter})
              </button>
            )}
            {leaderFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setLeaderFilter('ALL')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-100"
              >
                Reset Tim (
                {leaderFilter === 'ROOT'
                  ? 'Langsung GM / Pucuk'
                  : selectedLeaderOption?.name ?? leaderFilter}
                )
              </button>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            Sumber utama:{' '}
            <span className="font-mono font-semibold text-[#0B1F3A]">
              {EMPLOYEE_SOURCE_TABLE_LABEL}
            </span>{' '}
            · Tanpa fallback dummy otomatis
          </div>
        </div>
      </section>

      {/* Tabel Karyawan */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        {loading ? (
          <div className="p-12 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#0B1F3A]" />
            <div className="mt-2 text-sm font-semibold text-[#0B1F3A]">
              Membaca data dari {EMPLOYEE_SOURCE_TABLE_LABEL}...
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Menunggu respons langsung dari Supabase tanpa memuat data dummy.
            </p>
          </div>
        ) : !isManualImportActive && supabaseResult?.errorMessage ? (
          <div className="p-12 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
            <div className="mt-2 text-sm font-bold text-rose-900">
              Gagal Memuat Data Karyawan dari {supabaseResult.tableName}
            </div>
            <p className="mx-auto mt-1 max-w-xl font-mono text-xs text-rose-700 break-words">
              {supabaseResult.errorCode ? `[${supabaseResult.errorCode}] ` : ''}
              {supabaseResult.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => void loadFromSupabase()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Coba Muat Ulang</span>
            </button>
          </div>
        ) : !isManualImportActive && (supabaseResult?.rawRowCount ?? 0) === 0 ? (
          <div className="p-12 text-center">
            <Database className="mx-auto h-7 w-7 text-amber-600" />
            <div className="mt-2 text-sm font-bold text-[#0B1F3A]">
              Tabel{' '}
              {supabaseResult?.tableName ?? EMPLOYEE_SOURCE_TABLE_LABEL}{' '}
              Mengembalikan 0 Baris
            </div>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-sm font-semibold text-[#0B1F3A]">
              Tidak ada data karyawan yang sesuai filter
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Ubah kata kunci pencarian, reset jalur ({channelFilter}), reset tim,
              atau pilih perusahaan lain pada pemilih perusahaan di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Karyawan</th>
                  <th className="py-3.5 px-4">ID / NIP</th>
                  <th className="py-3.5 px-4">Entitas &amp; Unit</th>
                  <th className="py-3.5 px-4">Jabatan &amp; Atasan</th>
                  <th className="py-3.5 px-4">Wilayah / Unit</th>
                  <th className="py-3.5 px-4 text-right">Skor SIGAP</th>
                  <th className="py-3.5 pl-4 pr-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => {
                  const supervisor = findEmployeeById(
                    activeAllEmployees,
                    emp.reportsToId
                  );
                  const sigapAvg =
                    emp.status === 'Vacant' || emp.dataSource === 'SUPABASE'
                      ? 0
                      : getSigapAverage(emp.sigap);
                  const companyShort =
                    COMPANIES.find((c) => c.id === emp.companyId)?.shortName ??
                    emp.companyId;
                  return (
                    <tr
                      key={emp.id}
                      onClick={() => setDetailEmployee(emp)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          {emp.avatarUrl && selectedRole !== 'GM' ? (
                            <img
                              src={emp.avatarUrl}
                              alt={emp.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-lg object-cover border border-slate-200"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                emp.status === 'Vacant'
                                  ? 'border border-dashed border-[#D4AF37] bg-[#FBF8EE] text-[#8B6B11]'
                                  : 'bg-[#0B1F3A] text-[#D4AF37]'
                              }`}
                            >
                              {emp.status === 'Vacant'
                                ? 'VAC'
                                : getInitials(emp.name)}
                            </div>
                          )}
                          <div className="min-w-0 font-semibold text-[#0B1F3A] truncate">
                            {emp.name}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {emp.nip}
                      </td>
                      <td className="py-4 px-4 text-xs">
                        <div className="font-semibold text-[#0B1F3A]">
                          {companyShort}
                        </div>
                        <div className="text-slate-500">
                          {emp.companyId === 'AOZORA'
                            ? emp.channel === 'MT'
                              ? 'Bisnis MT (Modern Trade)'
                              : 'Bisnis Luck Milk'
                            : emp.brandUnit ?? emp.channel}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs">
                        <div className="font-medium text-[#0B1F3A]">
                          {emp.position}
                        </div>
                        <div className="text-slate-500">
                          {emp.companyId === 'AOZORA' &&
                          emp.channel === 'Luck Milk' &&
                          emp.level === 'Sales'
                            ? 'Lapor langsung: ASM (SPV Vacant)'
                            : supervisor
                            ? `Atasan: ${supervisor.name}`
                            : 'Pucuk Pimpinan Grup'}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs text-slate-600">
                        {emp.locationArea}
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                        {emp.status === 'Vacant' || emp.dataSource === 'SUPABASE'
                          ? '—'
                          : `${sigapAvg}`}
                      </td>
                      <td className="py-4 pl-4 pr-6 text-right">
                        {emp.status === 'Aktif' && (
                          <span className="inline-block rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                            Aktif
                          </span>
                        )}
                        {emp.status === 'Cuti' && (
                          <span className="inline-block rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                            Sedang Cuti
                          </span>
                        )}
                        {emp.status === 'Vacant' && (
                          <span className="inline-block rounded-md bg-[#FBF8EE] px-2.5 py-1 text-xs font-medium text-[#8B6B11] ring-1 ring-[#D4AF37]/40">
                            Vacant
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detail Drawer */}
      {detailEmployee && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#071426]/50">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1F3A] text-sm font-bold text-[#D4AF37]">
                  {detailEmployee.status === 'Vacant'
                    ? 'VAC'
                    : getInitials(detailEmployee.name)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0B1F3A]">
                    {detailEmployee.name}
                  </h3>
                  <div className="font-mono text-xs text-slate-500">
                    {detailEmployee.nip} · {detailEmployee.position}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailEmployee(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup detail karyawan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-sm">
              {(() => {
                const path = getReportingPathLabel(
                  detailEmployee.companyId,
                  detailEmployee.channel,
                  detailEmployee.brandUnit
                );
                const directSupervisor = findEmployeeById(
                  activeAllEmployees,
                  detailEmployee.reportsToId
                );
                return (
                  <div
                    className={`rounded-xl border p-4 ${
                      path.isLuckMilkBypass
                        ? 'border-[#D4AF37]/60 bg-[#FBF8EE]'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      Jalur Pelaporan &amp; Eskalasi Organisasi
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      Atasan langsung:{' '}
                      <strong className="text-[#0B1F3A]">
                        {directSupervisor
                          ? `${directSupervisor.name} (${directSupervisor.position})`
                          : 'Pucuk Pimpinan Grup'}
                      </strong>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#0B1F3A]">
                      {path.steps.map((step, idx) => (
                        <React.Fragment key={step}>
                          <span
                            className={`rounded-md px-2 py-1 ${
                              step.includes('VACANT')
                                ? 'border border-dashed border-[#B59024] bg-white text-[#8B6B11]'
                                : 'bg-white border border-slate-200'
                            }`}
                          >
                            {step}
                          </span>
                          {idx < path.steps.length - 1 && (
                            <span className="text-slate-400">→</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <Building2 className="h-4 w-4" /> Perusahaan
                  </span>
                  <span className="font-semibold text-[#0B1F3A]">
                    {COMPANIES.find((c) => c.id === detailEmployee.companyId)?.name}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <MapPin className="h-4 w-4" /> Wilayah Tugas
                  </span>
                  <span className="font-semibold text-[#0B1F3A]">
                    {detailEmployee.locationArea}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <Mail className="h-4 w-4" /> Email Kerja
                  </span>
                  <span
                    className={
                      detailEmployee.email
                        ? 'font-mono text-[#0B1F3A]'
                        : 'italic text-slate-400'
                    }
                  >
                    {detailEmployee.email ??
                      (detailEmployee.dataSource === 'SUPABASE'
                        ? 'Tidak tersedia di hris_payroll_records'
                        : 'Kosong (menunggu HRD)')}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <Phone className="h-4 w-4" /> Kontak
                  </span>
                  <span className="font-mono text-[#0B1F3A]">
                    {detailEmployee.phone ?? '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <UserCheck className="h-4 w-4" /> Jalur / Channel
                  </span>
                  <span className="font-semibold text-[#0B1F3A]">
                    {detailEmployee.channel}
                  </span>
                </div>
              </div>

              {canViewIndividualSalary ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="font-bold text-[#0B1F3A]">
                    Kompensasi Dasar (Tercatat)
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-sm font-bold text-[#0B1F3A]">
                    <span>Gaji Pokok</span>
                    <span>
                      {formatRupiah(
                        payrollInputsByEmp?.[detailEmployee.id]?.baseSalary ??
                          detailEmployee.baseSalary
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                  <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    Rincian gaji individu dibatasi untuk peran {selectedRole}.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Karyawan */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/65 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Tambah Karyawan Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Tutup modal tambah karyawan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateEmployee(e)} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0B1F3A]">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Entitas
                  </label>
                  <select
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value as CompanyId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                  >
                    <option value="AJM">AJM</option>
                    <option value="KJN">KJN</option>
                    <option value="AML">AML</option>
                    <option value="AOZORA">AOZORA</option>
                    <option value="HOLDING">HOLDING</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Jalur / Channel
                  </label>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as TradeChannel)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                  >
                    <option value="GT">GT</option>
                    <option value="MT">MT</option>
                    <option value="Luck Milk">Luck Milk</option>
                    <option value="HO">HO</option>
                    <option value="Logistik">Logistik</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    value={newPosition}
                    onChange={(e) => setNewPosition(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Level
                  </label>
                  <select
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value as Employee['level'])}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                  >
                    <option value="Sales">Sales</option>
                    <option value="SPV">SPV</option>
                    <option value="ASM">ASM</option>
                    <option value="SM">SM</option>
                    <option value="Staff">Staff</option>
                    <option value="Manager">Manager</option>
                    <option value="Director">Director</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Wilayah / Area
                  </label>
                  <input
                    type="text"
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0B1F3A]">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newSalary}
                    onChange={(e) => setNewSalary(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-[#0B1F3A]"
                  />
                </div>
              </div>

              {createError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {createError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 font-semibold text-white hover:bg-[#132D52] disabled:opacity-60"
                >
                  {createSubmitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Import Seed */}
      {showImportModal && onApplySeedImport && (
        <ImportSeedModal
          onClose={() => setShowImportModal(false)}
          onApply={(result) => {
            handleApplyManualImport(result);
            setShowImportModal(false);
          }}
        />
      )}
    </div>
  );
};
