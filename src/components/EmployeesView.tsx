import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { COMPANIES } from '../data/mockHrisData';
import { CompanyId, Employee, TradeChannel, UserRole } from '../types/hris';
import {
  findEmployeeById,
  formatRupiah,
  getInitials,
  getReportingPathLabel,
  getSigapAverage,
} from '../utils/formatters';

interface EmployeesViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  employees: Employee[];
  allEmployees: Employee[];
  onAddEmployee: (employee: Employee) => void;
}

interface FeedbackNotice {
  type: 'success' | 'error';
  message: string;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  selectedRole,
  selectedCompany,
  employees,
  allEmployees,
  onAddEmployee,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);

  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState<CompanyId>(selectedCompany);
  const [newPosition, setNewPosition] = useState('Sales Representative GT');
  const [newLevel, setNewLevel] = useState<Employee['level']>('Sales');
  const [newChannel, setNewChannel] = useState<TradeChannel>('GT');
  const [newArea, setNewArea] = useState('Jakarta Selatan');
  const [newSalary, setNewSalary] = useState('5800000');

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const canManageEmployees =
    selectedRole === 'GM/Direksi' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'IT Admin';

  // GM/Direksi explicitly DOES NOT view individual salary details
  const canViewIndividualSalary =
    selectedRole === 'Head HRD' ||
    selectedRole === 'CFO' ||
    selectedRole === 'Finance';

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const matchesSearch =
        emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.nip.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.position.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.locationArea.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesChannel = channelFilter === 'ALL' || emp.channel === channelFilter;
      const matchesStatus = statusFilter === 'ALL' || emp.status === statusFilter;
      return matchesSearch && matchesChannel && matchesStatus;
    });
  }, [employees, searchQuery, channelFilter, statusFilter]);

  const handleOpenAddModal = () => {
    setNewCompany(selectedCompany);
    setFeedback(null);
    setShowAddModal(true);
  };

  const handleCreateEmployee = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFeedback({ type: 'error', message: 'Gagal: Nama lengkap wajib diisi.' });
      return;
    }

    const parsedSalary = newSalary.trim() === '' ? 0 : Number(newSalary);
    if (!Number.isFinite(parsedSalary) || parsedSalary < 0) {
      setFeedback({
        type: 'error',
        message: 'Gagal: Gaji pokok harus berupa angka 0 atau lebih.',
      });
      return;
    }

    try {
      const companyShort = COMPANIES.find((c) => c.id === newCompany)?.shortName ?? 'ARJ';
      const nextNum = allEmployees.length + 101;
      const defaultSupervisor =
        allEmployees.find((emp) => emp.companyId === newCompany && emp.level === 'ASM')?.id ??
        'EMP-H01';

      const created: Employee = {
        id: `EMP-NEW-${nextNum}`,
        nip: `${companyShort.toUpperCase()}-NEW-${nextNum}`,
        name: trimmedName,
        companyId: newCompany,
        position: newPosition.trim() || 'Sales Representative',
        level: newLevel,
        department: newChannel === 'Luck Milk' ? 'Divisi Luck Milk' : `Komersial ${newChannel}`,
        channel: newChannel,
        brandUnit: newChannel === 'Luck Milk' ? 'Luck Milk' : undefined,
        reportsToId: defaultSupervisor,
        status: 'Aktif',
        joinDate: '2026-12-17',
        email: `${trimmedName.toLowerCase().replace(/\s+/g, '.')}@aratajaya-fiktif.co.id`,
        phone: '0812-0000-8899',
        baseSalary: parsedSalary,
        allowance: 1250000,
        bpjsDeduction: 175000,
        leaveQuotaAnnual: 12,
        leaveUsedAnnual: 0,
        sigap: { sigap: 85, integritas: 88, gigih: 85, adaptif: 85, profesional: 85 },
        locationArea: newArea.trim() || 'Jakarta',
      };

      onAddEmployee(created);
      setShowAddModal(false);
      setNewName('');
      setFeedback({
        type: 'success',
        message: `Berhasil: ${trimmedName} tersimpan (Gaji Pokok ${formatRupiah(parsedSalary)}).`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.';
      setFeedback({ type: 'error', message: `Gagal: ${message}` });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-rose-300 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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

          {canManageEmployees && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-[#D4AF37]" />
              <span>Tambah Karyawan</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
              SIMULASI
            </span>
            <span>
              Menampilkan <strong className="text-[#0B1F3A]">{filteredEmployees.length}</strong> dari{' '}
              <strong className="text-[#0B1F3A]">{employees.length}</strong> data karyawan fiktif
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span>Nominal gaji/tunjangan &amp; kuota cuti bersifat estimasi</span>
            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
              [NEEDS CONFIRMATION]
            </span>
          </div>
        </div>
      </section>

      {/* Aligned Enterprise Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        {filteredEmployees.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-sm font-semibold text-[#0B1F3A]">
              Tidak ada data karyawan yang sesuai filter
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Ubah kata kunci pencarian atau pilih perusahaan lain pada pemilih perusahaan di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3.5 pl-6 pr-4">Karyawan</th>
                  <th className="py-3.5 px-4">NIP</th>
                  <th className="py-3.5 px-4">Entitas &amp; Unit</th>
                  <th className="py-3.5 px-4">Jabatan &amp; Atasan</th>
                  <th className="py-3.5 px-4">Wilayah</th>
                  <th className="py-3.5 px-4 text-right">Skor SIGAP</th>
                  <th className="py-3.5 pl-4 pr-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => {
                  const supervisor = findEmployeeById(allEmployees, emp.reportsToId);
                  const sigapAvg = emp.status === 'Vacant' ? 0 : getSigapAverage(emp.sigap);
                  const companyShort =
                    COMPANIES.find((c) => c.id === emp.companyId)?.shortName ?? emp.companyId;
                  return (
                    <tr
                      key={emp.id}
                      onClick={() => setDetailEmployee(emp)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          {emp.avatarUrl && selectedRole !== 'GM/Direksi' ? (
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
                              {emp.status === 'Vacant' ? 'VAC' : getInitials(emp.name)}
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
                        <div className="font-semibold text-[#0B1F3A]">{companyShort}</div>
                        <div className="text-slate-500">
                          {emp.companyId === 'AOZORA'
                            ? emp.channel === 'MT'
                              ? 'Bisnis MT (Modern Trade)'
                              : 'Bisnis Luck Milk'
                            : emp.brandUnit ?? emp.channel}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs">
                        <div className="font-medium text-[#0B1F3A]">{emp.position}</div>
                        <div className="text-slate-500">
                          {emp.companyId === 'AOZORA' && emp.channel === 'Luck Milk' && emp.level === 'Sales'
                            ? 'Lapor langsung: ASM (SPV Vacant)'
                            : supervisor
                            ? `Atasan: ${supervisor.name}`
                            : 'Pucuk Pimpinan Grup'}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs text-slate-600">{emp.locationArea}</td>
                      <td className="py-4 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                        {emp.status === 'Vacant' ? '—' : `${sigapAvg}`}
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
                  <h3 className="text-lg font-bold text-[#0B1F3A]">{detailEmployee.name}</h3>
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
                  <span className="font-mono text-[#0B1F3A]">{detailEmployee.email}</span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <Phone className="h-4 w-4" /> Telepon
                  </span>
                  <span className="font-mono text-[#0B1F3A] tabular-nums">
                    {detailEmployee.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-xs">
                  <span className="flex items-center gap-2 text-slate-500">
                    <UserCheck className="h-4 w-4" /> Sisa Cuti Tahunan
                  </span>
                  <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                    {Math.max(0, detailEmployee.leaveQuotaAnnual - detailEmployee.leaveUsedAnnual)} hari
                  </span>
                </div>
              </div>

              {detailEmployee.status !== 'Vacant' && (
                canViewIndividualSalary ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      Komponen Kompensasi (Periode Tgl 3–2 · Bayar Tgl 6)
                    </div>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Gaji Pokok</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatRupiah(detailEmployee.baseSalary)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Tunjangan Tetap / Lapangan</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatRupiah(detailEmployee.allowance)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Pinjaman / Kasbon</span>
                        <span className="font-mono font-semibold text-amber-800 tabular-nums">
                          Rp0 [NEEDS CONFIRMATION]
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>
                      Rincian gaji individu disembunyikan untuk peran <strong>{selectedRole}</strong> sesuai tata kelola privasi kompensasi perusahaan.
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Fictional Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Tambah Data Karyawan Fiktif
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} noValidate className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Reza Pahlevi"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Perusahaan
                  </label>
                  <select
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value as CompanyId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium"
                  >
                    {COMPANIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Jalur / Channel
                  </label>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as TradeChannel)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium"
                  >
                    <option value="GT">GT (General Trade)</option>
                    <option value="MT">MT (Modern Trade)</option>
                    <option value="Luck Milk">Luck Milk (Aozora)</option>
                    <option value="Logistik">Logistik</option>
                    <option value="HO">HO (Kantor Pusat)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Level Jabatan
                  </label>
                  <select
                    value={newLevel}
                    onChange={(e) => setNewLevel(e.target.value as Employee['level'])}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium"
                  >
                    <option value="Sales">Sales</option>
                    <option value="SPV">SPV</option>
                    <option value="ASM">ASM</option>
                    <option value="SM">SM</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={newSalary}
                    onChange={(e) => setNewSalary(e.target.value)}
                    placeholder="Contoh: 850000 atau 1600000"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Nama Jabatan
                </label>
                <input
                  type="text"
                  value={newPosition}
                  onChange={(e) => setNewPosition(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Wilayah Penempatan
                </label>
                <input
                  type="text"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
                >
                  Simpan Karyawan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
