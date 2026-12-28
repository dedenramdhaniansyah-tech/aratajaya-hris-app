import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Lock, Plus, XCircle } from 'lucide-react';
import { Employee, LeaveRequest, UserRole } from '../types/hris';

interface LeaveViewProps {
  selectedRole: UserRole;
  employees: Employee[];
  leaves: LeaveRequest[];
  currentEmployee?: Employee | null;
  onSubmitLeave: (leave: LeaveRequest) => void;
  onDecideLeave: (id: string, status: 'Disetujui' | 'Ditolak', note?: string) => void;
}

function getWibDatePlusDays(daysToAdd: number): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '12');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '28');

  const utcDate = new Date(Date.UTC(year, month - 1, day + daysToAdd));
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWibNowTimestamp(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hh}:${get('minute')}`;
}

export const LeaveView: React.FC<LeaveViewProps> = ({
  selectedRole,
  employees,
  leaves,
  currentEmployee,
  onSubmitLeave,
  onDecideLeave,
}) => {
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status !== 'Vacant'),
    [employees]
  );

  // Wajib minimal H+7 (1 minggu dari hari ini WIB)
  const minStartDate = useMemo(() => getWibDatePlusDays(7), []);

  const selectedEmp =
    currentEmployee && currentEmployee.status !== 'Vacant'
      ? currentEmployee
      : activeEmployees[0];

  const [leaveType, setLeaveType] = useState<LeaveRequest['type']>('Cuti Tahunan');
  const [startDate, setStartDate] = useState<string>(minStartDate);
  const [endDate, setEndDate] = useState<string>(minStartDate);
  const [reason, setReason] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const canApprove =
    selectedRole === 'Supervisor' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'GM/Direksi' ||
    (selectedRole as string) === 'GM';

  const calcDays = (start: string, end: string) => {
    const s = new Date(`${start}T00:00:00Z`).getTime();
    const e = new Date(`${end}T00:00:00Z`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
    return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
  };

  const handleStartDateChange = (nextStart: string) => {
    setErrorMsg('');
    setStartDate(nextStart);
    if (endDate < nextStart) {
      setEndDate(nextStart);
    }
  };

  const handleEndDateChange = (nextEnd: string) => {
    setErrorMsg('');
    setEndDate(nextEnd < startDate ? startDate : nextEnd);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setErrorMsg('');

    if (!selectedEmp || !reason.trim()) return;

    // Validasi wajib +7 hari dari tanggal hari ini WIB
    if (startDate < minStartDate) {
      setErrorMsg(
        `Tanggal mulai cuti wajib minimal 7 hari dari hari ini (${minStartDate}).`
      );
      return;
    }

    if (endDate < startDate) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    const days = calcDays(startDate, endDate);
    const isLuckMilkBypass =
      selectedEmp.companyId === 'AOZORA' && selectedEmp.channel === 'Luck Milk';
    const isModernTrade =
      selectedEmp.companyId === 'KJN' ||
      (selectedEmp.companyId === 'AOZORA' && selectedEmp.channel === 'MT') ||
      selectedEmp.channel === 'MT';
    const approvalRoute = isLuckMilkBypass
      ? ['ASM (Arman Mahendra)', 'GM (Surya Pratama)']
      : isModernTrade
      ? ['SPV MT', 'ASM MT', 'SM MT (KJN & Aozora)']
      : ['SPV GT', 'ASM GT', 'SM GT (AJM & AML)'];

    const newLeave: LeaveRequest = {
      id: `CUTI-2026-${Math.floor(200 + Math.random() * 799)}`,
      employeeId: selectedEmp.id,
      employeeName: selectedEmp.name,
      companyId: selectedEmp.companyId,
      position: selectedEmp.position,
      channel: selectedEmp.channel,
      brandUnit: selectedEmp.brandUnit,
      type: leaveType,
      startDate,
      endDate,
      days,
      reason: reason.trim(),
      approvalRoute,
      currentApproverRole: isLuckMilkBypass ? 'ASM / GM' : 'Supervisor',
      status: 'Menunggu',
      submittedAt: getWibNowTimestamp(),
    };

    onSubmitLeave(newLeave);
    setReason('');
    setFeedback(`Pengajuan ${leaveType} untuk ${selectedEmp.name} berhasil dikirim.`);
  };

  const remainingQuota = selectedEmp
    ? Math.max(0, selectedEmp.leaveQuotaAnnual - selectedEmp.leaveUsedAnnual)
    : 12;

  return (
    <div className="space-y-6">
      {/* Top Split: Leave Form & Quota Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Pengajuan */}
        <section className="rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-7">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-[#0B1F3A]">
              Pengajuan Cuti &amp; Izin Karyawan
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tanggal mulai cuti wajib minimal 7 hari dari hari ini (Zona Waktu: Asia/Jakarta).
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Identitas Pemohon
                </label>
                <div className="mt-1 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div>
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      {selectedEmp ? selectedEmp.name : 'Akun tidak ditemukan'}
                    </div>
                    {selectedEmp && (
                      <div className="text-[11px] text-slate-500">
                        {selectedEmp.position} · {selectedEmp.companyId}
                      </div>
                    )}
                  </div>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Jenis Pengajuan
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveRequest['type'])}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#0B1F3A]"
                >
                  <option value="Cuti Tahunan">Cuti Tahunan</option>
                  <option value="Izin Sakit">Izin Sakit</option>
                  <option value="Izin Khusus">Izin Khusus</option>
                  <option value="Dinas Luar">Dinas Luar</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Tanggal Mulai (Min. +7 Hari)
                </label>
                <input
                  type="date"
                  required
                  min={minStartDate}
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Tanggal Selesai
                </label>
                <input
                  type="date"
                  required
                  min={startDate || minStartDate}
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Durasi Hari Kerja
                </label>
                <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-bold tabular-nums text-[#0B1F3A]">
                  {calcDays(startDate, endDate)} Hari
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F3A]">
                Keterangan / Alasan
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Tuliskan alasan cuti atau izin secara ringkas..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {errorMsg ? (
                <span className="text-xs font-semibold text-rose-700">{errorMsg}</span>
              ) : feedback ? (
                <span className="text-xs font-medium text-emerald-700">{feedback}</span>
              ) : (
                <span className="text-xs text-slate-500">
                  Pengajuan masuk ke antrean Persetujuan secara langsung.
                </span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap"
              >
                <Plus className="h-4 w-4 text-[#D4AF37]" />
                <span>Ajukan Cuti / Izin</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Quota Summary */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1F3A]">Saldo Cuti Saya</h3>
              <CalendarClock className="h-4 w-4 text-[#B59024]" />
            </div>
            {selectedEmp && (
              <div className="mt-3 space-y-3">
                <div>
                  <div className="text-sm font-bold text-[#0B1F3A]">{selectedEmp.name}</div>
                  <div className="text-xs text-slate-500">
                    {selectedEmp.position} · {selectedEmp.companyId}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-center">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Kuota Tahunan</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                      {selectedEmp.leaveQuotaAnnual}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-[11px] text-slate-500">Terpakai</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                      {selectedEmp.leaveUsedAnnual}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#FBF6E6] p-3">
                    <div className="text-[11px] text-[#8B6B11]">Sisa Cuti</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                      {remainingQuota}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Leave History Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-bold text-[#0B1F3A]">
            Daftar Pengajuan Cuti &amp; Izin ({leaves.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3.5 pl-6 pr-4">ID &amp; Pemohon</th>
                <th className="py-3.5 px-4">Jenis &amp; Tanggal</th>
                <th className="py-3.5 px-4">Alasan</th>
                <th className="py-3.5 px-4">Rute Eskalasi</th>
                <th className="py-3.5 pl-4 pr-6 text-right">Status / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaves.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80">
                  <td className="py-4 pl-6 pr-4">
                    <div className="font-semibold text-[#0B1F3A]">{item.employeeName}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {item.id} · {item.companyId} ({item.channel})
                    </div>
                  </td>
                  <td className="py-4 px-4 text-xs">
                    <div className="font-semibold text-[#0B1F3A]">
                      {item.type} ({item.days} hr)
                    </div>
                    <div className="font-mono tabular-nums text-slate-500">
                      {item.startDate} s.d. {item.endDate}
                    </div>
                  </td>
                  <td className="py-4 px-4 text-xs text-slate-600 max-w-xs">
                    {item.reason}
                  </td>
                  <td className="py-4 px-4 text-xs">
                    <div className="font-mono text-[11px] text-[#0B1F3A]">
                      {item.approvalRoute.join(' → ')}
                    </div>
                    {item.companyId === 'AOZORA' && item.channel === 'MT' && (
                      <span className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#0B1F3A]">
                        Bisnis MT (Modern Trade)
                      </span>
                    )}
                    {item.brandUnit === 'Luck Milk' && (
                      <span className="mt-1 inline-block rounded-md bg-[#FBF8EE] px-2 py-0.5 text-[11px] font-medium text-[#8B6B11]">
                        Bisnis Luck Milk · Bypass SPV Vacant
                      </span>
                    )}
                  </td>
                  <td className="py-4 pl-4 pr-6 text-right text-xs">
                    {item.status === 'Menunggu' && canApprove ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDecideLeave(item.id, 'Disetujui')}
                          className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideLeave(item.id, 'Ditolak')}
                          className="rounded-md border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Tolak
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                          item.status === 'Disetujui'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'Ditolak'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.status === 'Disetujui' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {item.status === 'Ditolak' && <XCircle className="h-3.5 w-3.5" />}
                        {item.status === 'Menunggu' && <Clock className="h-3.5 w-3.5" />}
                        {item.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
