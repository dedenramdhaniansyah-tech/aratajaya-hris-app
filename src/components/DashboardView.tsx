import React from 'react';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  GitFork,
  Layers,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { COMPANIES, ROLES } from '../data/mockHrisData';
import {
  AozoraUnitFilter,
  ApprovalItem,
  AttendanceRecord,
  AuditSetting,
  CompanyId,
  Employee,
  LeaveRequest,
  MenuKey,
  PayrollItem,
  UserRole,
} from '../types/hris';
import { formatRupiah, getSigapAverage } from '../utils/formatters';

interface DashboardViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  aozoraUnitFilter: AozoraUnitFilter;
  onChangeAozoraUnit: (unit: AozoraUnitFilter) => void;
  includeAllCompaniesInHolding: boolean;
  onToggleIncludeAll: (val: boolean) => void;
  employees: Employee[];
  allEmployees: Employee[];
  attendance: AttendanceRecord[];
  allAttendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  payrollItems: PayrollItem[];
  approvals: ApprovalItem[];
  auditSettings: AuditSetting[];
  onUpdateAuditSetting: (id: string, newValue: string) => void;
  onNavigate: (menu: MenuKey) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedRole,
  selectedCompany,
  aozoraUnitFilter,
  onChangeAozoraUnit,
  includeAllCompaniesInHolding,
  onToggleIncludeAll,
  employees,
  allEmployees,
  attendance,
  allAttendance,
  leaves,
  payrollItems,
  approvals,
  auditSettings,
  onUpdateAuditSetting,
  onNavigate,
}) => {
  const companyInfo = COMPANIES.find((c) => c.id === selectedCompany) ?? COMPANIES[0];
  const roleMeta = ROLES.find((r) => r.role === selectedRole) ?? ROLES[0];

  const displayEntityName =
    selectedCompany === 'HOLDING'
      ? 'PT Arata Jaya Mandiri ( Corp )'
      : companyInfo.name;
  const displayRoleTitle = selectedRole === 'GM/Direksi' ? 'GM' : roleMeta.title;

  const activeEmployees = employees.filter((e) => e.status !== 'Vacant');
  const vacantEmployees = employees.filter((e) => e.status === 'Vacant');
  const lateAttendance = attendance.filter((a) => a.lateMinutes > 10);
  const totalNetPayroll = payrollItems.reduce((sum, item) => sum + item.netSalary, 0);
  const pendingApprovals = approvals.filter((a) => a.status === 'Menunggu');
  const pendingLeaves = leaves.filter((l) => l.status === 'Menunggu');

  const avgSigap =
    activeEmployees.length > 0
      ? Math.round(
          (activeEmployees.reduce((sum, emp) => sum + getSigapAverage(emp.sigap), 0) /
            activeEmployees.length) *
            10
        ) / 10
      : 0;

  // Aozora 2-unit breakdown metrics
  const aozoraMtEmps = allEmployees.filter(
    (e) => e.companyId === 'AOZORA' && e.channel === 'MT' && e.status !== 'Vacant'
  );
  const aozoraLuckEmps = allEmployees.filter(
    (e) => e.companyId === 'AOZORA' && e.channel === 'Luck Milk' && e.status !== 'Vacant'
  );
  const aozoraMtAttendance = allAttendance.filter(
    (a) => a.companyId === 'AOZORA' && a.channel === 'MT'
  );
  const aozoraLuckAttendance = allAttendance.filter(
    (a) => a.companyId === 'AOZORA' && a.channel === 'Luck Milk'
  );
  const aozoraMtSigap =
    aozoraMtEmps.length > 0
      ? Math.round(
          (aozoraMtEmps.reduce((s, e) => s + getSigapAverage(e.sigap), 0) /
            aozoraMtEmps.length) *
            10
        ) / 10
      : 0;
  const aozoraLuckSigap =
    aozoraLuckEmps.length > 0
      ? Math.round(
          (aozoraLuckEmps.reduce((s, e) => s + getSigapAverage(e.sigap), 0) /
            aozoraLuckEmps.length) *
            10
        ) / 10
      : 0;

  return (
    <div className="space-y-6 overflow-x-hidden">
      {/* Executive Welcome Strip */}
      <section className="rounded-xl border border-[#0B1F3A]/10 bg-gradient-to-br from-[#0B1F3A] via-[#0B1F3A] to-[#122B4D] px-6 py-6 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-semibold text-[#D4AF37]">{displayEntityName}</span>
              {selectedCompany === 'AOZORA' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-white">
                    {aozoraUnitFilter === 'ALL'
                      ? 'Semua Unit (Bisnis MT & Luck Milk)'
                      : aozoraUnitFilter === 'MT'
                      ? 'Unit 1: Bisnis MT (Modern Trade)'
                      : 'Unit 2: Bisnis Luck Milk'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{companyInfo.headquarters}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#D4AF37]">Asia/Jakarta (WIB)</span>
              <span className="rounded border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#E5C45D]">
                MULTI-ENTITAS
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Ringkasan Eksekutif — {roleMeta.holderName}
            </h2>
            <p className="text-sm text-slate-300">
              {displayRoleTitle} · {roleMeta.scopeNote}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {selectedCompany === 'HOLDING' && (
              <div className="flex items-center rounded-lg border border-white/15 bg-[#071426]/70 p-1">
                <button
                  type="button"
                  onClick={() => onToggleIncludeAll(false)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    !includeAllCompaniesInHolding
                      ? 'bg-white font-semibold text-[#0B1F3A]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Holding Saja
                </button>
                <button
                  type="button"
                  onClick={() => onToggleIncludeAll(true)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    includeAllCompaniesInHolding
                      ? 'bg-[#D4AF37] text-[#0B1F3A]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Konsolidasi Grup
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onNavigate(selectedRole === 'Employee' ? 'attendance' : 'approvals')
              }
              className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0B1F3A] shadow-xs transition-colors hover:bg-[#c5a02f]"
            >
              <span>
                {selectedRole === 'Employee'
                  ? 'Absensi Hari Ini'
                  : `Tinjau Persetujuan (${pendingApprovals.length})`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Dedicated Aozora 2-Business-Line Separation Cards */}
      {selectedCompany === 'AOZORA' && (
        <section className="rounded-xl border border-slate-200/90 bg-white p-6 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Layers className="h-5 w-5 text-[#0B1F3A]" />
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Pemisahan 2 Lini Bisnis — PT Aozora Karya Makmur
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih unit bisnis di bawah untuk memisahkan data dan alur pelaporan di seluruh menu.
                </p>
              </div>
            </div>
            {aozoraUnitFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => onChangeAozoraUnit('ALL')}
                className="whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
              >
                Tampilkan Gabungan Aozora
              </button>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* 1. Bisnis MT (Modern Trade) */}
            <div
              className={`rounded-xl border p-5 transition-colors ${
                aozoraUnitFilter === 'MT'
                  ? 'border-[#0B1F3A] bg-slate-50/90 ring-1 ring-[#0B1F3A]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1F3A]">
                    Lini Bisnis 1 · Jalur Reguler
                  </span>
                  <h4 className="mt-2 text-base font-bold text-[#0B1F3A]">
                    Bisnis MT (Modern Trade)
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAozoraUnit(aozoraUnitFilter === 'MT' ? 'ALL' : 'MT')
                  }
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    aozoraUnitFilter === 'MT'
                      ? 'bg-[#0B1F3A] text-white'
                      : 'border border-slate-200 bg-white text-[#0B1F3A] hover:bg-slate-50'
                  }`}
                >
                  {aozoraUnitFilter === 'MT' ? 'Sedang Aktif' : 'Fokus Bisnis MT'}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Karyawan</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraMtEmps.length} Aktif
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Hadir Hari Ini</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraMtAttendance.length} Org
                  </div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Rata SIGAP</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraMtSigap}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <span className="font-mono font-semibold text-[#0B1F3A]">
                  Sales → SPV → ASM → SM MT → GM
                </span>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  Struktur Lengkap
                </span>
              </div>
            </div>

            {/* 2. Bisnis Luck Milk */}
            <div
              className={`rounded-xl border p-5 transition-colors ${
                aozoraUnitFilter === 'LUCK_MILK'
                  ? 'border-[#D4AF37] bg-[#FBF8EE]/80 ring-1 ring-[#D4AF37]'
                  : 'border-[#D4AF37]/40 bg-[#FBF8EE]/35'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block rounded-md bg-[#D4AF37]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B6B11]">
                    Lini Bisnis 2 · Aturan Bypass Aktif
                  </span>
                  <h4 className="mt-2 text-base font-bold text-[#0B1F3A]">
                    Bisnis Luck Milk
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAozoraUnit(aozoraUnitFilter === 'LUCK_MILK' ? 'ALL' : 'LUCK_MILK')
                  }
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    aozoraUnitFilter === 'LUCK_MILK'
                      ? 'bg-[#D4AF37] font-bold text-[#0B1F3A]'
                      : 'border border-[#D4AF37]/60 bg-white text-[#0B1F3A] hover:bg-[#FBF8EE]'
                  }`}
                >
                  {aozoraUnitFilter === 'LUCK_MILK' ? 'Sedang Aktif' : 'Fokus Luck Milk'}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-[#D4AF37]/30 bg-white p-3">
                  <div className="text-[11px] text-slate-500">Karyawan</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraLuckEmps.length} Aktif
                  </div>
                </div>
                <div className="rounded-lg border border-[#D4AF37]/30 bg-white p-3">
                  <div className="text-[11px] text-slate-500">Hadir Hari Ini</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraLuckAttendance.length} Org
                  </div>
                </div>
                <div className="rounded-lg border border-[#D4AF37]/30 bg-white p-3">
                  <div className="text-[11px] text-slate-500">Rata SIGAP</div>
                  <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                    {aozoraLuckSigap}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#D4AF37]/25 pt-3 text-xs">
                <span className="font-mono font-semibold text-[#0B1F3A]">
                  Sales → ASM → GM
                </span>
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-[#8B6B11]">
                  SPV Vacant (Bypass)
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4-Column Executive KPI Grid */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Karyawan Aktif</span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0B1F3A]">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-[#0B1F3A]">
            {activeEmployees.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {vacantEmployees.length > 0
              ? `${vacantEmployees.length} posisi Vacant (SPV Luck Milk)`
              : 'Seluruh posisi struktural terisi'}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Kehadiran Hari Ini</span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0B1F3A]">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-[#0B1F3A]">
            {attendance.length} Hadir
          </div>
          <div className="mt-1.5 text-xs tabular-nums text-slate-500">
            {lateAttendance.length} terlambat di atas 10 menit
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-slate-500">
              {selectedRole === 'GM/Direksi' ? 'Total Anggaran Payroll' : 'Estimasi Payroll (Tgl 6)'}
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FBF8EE] text-[#B59024]">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div
            className="mt-3 truncate font-mono text-xl font-bold tracking-tight tabular-nums text-[#0B1F3A] xl:text-2xl"
            title={formatRupiah(totalNetPayroll)}
          >
            {formatRupiah(totalNetPayroll)}
          </div>
          <div className="mt-1.5 truncate text-xs text-slate-500">
            Periode tgl 3–2 · Kasbon Perlu Konfirmasi
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Indeks Kinerja SIGAP</span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-[#0B1F3A]">
            {avgSigap}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </div>
          <div className="mt-1.5 text-xs tabular-nums text-slate-500">
            {pendingApprovals.length} persetujuan &amp; {pendingLeaves.length} cuti menunggu
          </div>
        </div>
      </section>

      {/* Main Executive Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Clean Attendance Summary Table */}
        <section className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-6 shadow-2xs xl:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Rekap Kehadiran Harian
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Ketepatan waktu masuk pukul 08:00 WIB dengan toleransi 10 menit
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#0B1F3A] hover:text-[#B59024]"
            >
              Selengkapnya
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-3">Karyawan</th>
                  <th className="px-3 py-3">Unit Bisnis</th>
                  <th className="px-3 py-3">Area Kunjungan</th>
                  <th className="px-3 py-3 text-right">Jam Masuk</th>
                  <th className="py-3 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.slice(0, 6).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 pr-3">
                      <div className="font-semibold text-[#0B1F3A]">{item.employeeName}</div>
                      <div className="text-xs text-slate-500">{item.position}</div>
                    </td>
                    <td className="px-3 py-3.5 text-xs font-medium text-slate-600">
                      {item.companyId === 'AOZORA'
                        ? item.channel === 'MT'
                          ? 'Bisnis MT'
                          : 'Bisnis Luck Milk'
                        : `${item.companyId} · ${item.channel}`}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-slate-600">
                      {item.locationLabel}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                      {item.clockIn}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      {item.lateMinutes > 10 ? (
                        <span className="inline-block rounded-md bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
                          Terlambat ({item.lateMinutes} mnt)
                        </span>
                      ) : item.lateMinutes > 0 ? (
                        <span className="inline-block rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                          Dalam Toleransi
                        </span>
                      ) : (
                        <span className="inline-block rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          Tepat Waktu
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Organizational Governance & Quick Summary */}
        <section className="min-w-0 space-y-5 xl:col-span-5">
          <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FBF8EE] p-6 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-md bg-[#D4AF37]/20 px-2 py-0.5 text-[11px] font-semibold text-[#8B6B11]">
                  Jalur Komersial Lintas Entitas
                </span>
                <h3 className="mt-2 text-base font-bold text-[#0B1F3A]">
                  {selectedCompany === 'AOZORA'
                    ? 'Aozora: Bisnis MT vs Bisnis Luck Milk'
                    : 'Pembagian SM MT, SM GT & Luck Milk'}
                </h3>
              </div>
              <GitFork className="h-5 w-5 shrink-0 text-[#B59024]" />
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
              <li>
                <strong className="text-[#0B1F3A]">SM MT:</strong> Membawahi Modern Trade pada{' '}
                <span className="font-semibold text-[#0B1F3A]">KJN</span> &amp;{' '}
                <span className="font-semibold text-[#0B1F3A]">Aozora (Bisnis MT)</span>.
              </li>
              <li>
                <strong className="text-[#0B1F3A]">SM GT:</strong> Membawahi General Trade pada{' '}
                <span className="font-semibold text-[#0B1F3A]">AJM</span> &amp;{' '}
                <span className="font-semibold text-[#0B1F3A]">AML</span>.
              </li>
              <li>
                <strong className="text-[#0B1F3A]">Bisnis Luck Milk (Aozora):</strong> Aturan khusus{' '}
                <span className="font-mono font-semibold text-[#8B6B11]">
                  Sales → ASM → GM
                </span>{' '}
                (SPV Vacant).
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('org-chart')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
              >
                <span>Lihat Bagan Struktur</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
              >
                <span>Antrean Persetujuan</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Persetujuan Menunggu Tindakan
              </h3>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                {pendingApprovals.length} Item
              </span>
            </div>

            {pendingApprovals.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                <CheckCircle2 className="mx-auto mb-2 h-5 w-5 text-emerald-600" />
                Seluruh pengajuan pada unit ini telah diproses.
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {pendingApprovals.slice(0, 3).map((item) => (
                  <li key={item.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#0B1F3A]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.category} · {item.brandUnit ?? item.companyId}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        Menunggu
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => onNavigate('payroll')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
              >
                <Wallet className="h-3.5 w-3.5 text-slate-500" />
                <span>{selectedRole === 'GM/Direksi' ? 'Ringkasan Payroll' : 'Payroll Tgl 3–2'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('employees')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
              >
                <Building2 className="h-3.5 w-3.5 text-slate-500" />
                <span>Data Karyawan</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {selectedRole === 'IT Admin' && (
        <section className="rounded-xl border border-slate-200/90 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <Settings className="h-5 w-5 text-[#0B1F3A]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Konfigurasi Parameter Sistem (Akses IT Admin)
                </h3>
                <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  KONFIGURASI
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Pengaturan geofence GPS, zona waktu Asia/Jakarta, dan parameter aturan payroll grup.
              </p>
            </div>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {auditSettings.map((setting) => {
              const needsConfirmation =
                setting.id === 'SET-03' ||
                setting.id === 'SET-04' ||
                setting.id === 'SET-05';
              return (
                <div
                  key={setting.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0B1F3A]">
                        {setting.label}
                      </span>
                      {needsConfirmation && (
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                          Perlu Konfirmasi
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">{setting.category}</div>
                  </div>
                  <input
                    type="text"
                    value={setting.value}
                    onChange={(e) => onUpdateAuditSetting(setting.id, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none sm:w-96"
                    aria-label={setting.label}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
