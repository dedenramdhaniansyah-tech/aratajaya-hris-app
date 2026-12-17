import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Plus, XCircle } from 'lucide-react';
import { Employee, LeaveRequest, UserRole } from '../types/hris';
import { getReportingPathLabel } from '../utils/formatters';

interface LeaveViewProps {
  selectedRole: UserRole;
  employees: Employee[];
  leaves: LeaveRequest[];
  onSubmitLeave: (leave: LeaveRequest) => void;
  onDecideLeave: (id: string, status: 'Disetujui' | 'Ditolak', note?: string) => void;
}

export const LeaveView: React.FC<LeaveViewProps> = ({
  selectedRole,
  employees,
  leaves,
  onSubmitLeave,
  onDecideLeave,
}) => {
  const activeEmployees = employees.filter((e) => e.status !== 'Vacant');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    activeEmployees[0]?.id ?? 'EMP-Z02'
  );
  const [leaveType, setLeaveType] = useState<LeaveRequest['type']>('Cuti Tahunan');
  const [startDate, setStartDate] = useState<string>('2026-12-28');
  const [endDate, setEndDate] = useState<string>('2026-12-29');
  const [reason, setReason] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');

  const effectiveSelectedEmpId = activeEmployees.some((e) => e.id === selectedEmpId)
    ? selectedEmpId
    : activeEmployees[0]?.id ?? '';

  const selectedEmp =
    activeEmployees.find((e) => e.id === effectiveSelectedEmpId) ?? activeEmployees[0];

  const routePreview = selectedEmp
    ? getReportingPathLabel(selectedEmp.companyId, selectedEmp.channel, selectedEmp.brandUnit)
    : null;

  const canApprove =
    selectedRole === 'Supervisor' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'GM/Direksi';

  const calcDays = (start: string, end: string) => {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
    return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !reason.trim()) return;

    const days = calcDays(startDate, endDate);
    const isLuckMilkBypass =
      selectedEmp.companyId === 'AOZORA' && selectedEmp.channel === 'Luck Milk';
    const isModernTrade =
      selectedEmp.companyId === 'KJN' ||
      (selectedEmp.companyId === 'AOZORA' && selectedEmp.channel === 'MT') ||
      selectedEmp.channel === 'MT';
    const approvalRoute = isLuckMilkBypass
      ? ['ASM (Arman Mahendra)', 'GM/Direksi (Surya Pratama)']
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
      currentApproverRole: isLuckMilkBypass ? 'ASM / GM/Direksi' : 'Supervisor',
      status: 'Menunggu',
      submittedAt: '2026-12-17 09:00',
    };

    onSubmitLeave(newLeave);
    setReason('');
    setFeedback(
      `Pengajuan ${leaveType} untuk ${selectedEmp.name} berhasil dikirim melalui rute ${approvalRoute.join(' → ')}.`
    );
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
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0B1F3A]">
                Pengajuan Cuti &amp; Izin Karyawan
              </h2>
              <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                SIMULASI
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Rute persetujuan mengikuti struktur organisasi perusahaan masing-masing secara otomatis (Zona Waktu: Asia/Jakarta).
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Pemohon
                </label>
                <select
                  value={effectiveSelectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#0B1F3A]"
                >
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} (
                      {emp.companyId === 'AOZORA'
                        ? emp.channel === 'MT'
                          ? 'Aozora · Bisnis MT'
                          : 'Aozora · Bisnis Luck Milk'
                        : `${emp.companyId} · ${emp.channel}`}
                      )
                    </option>
                  ))}
                </select>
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
                  Tanggal Mulai
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Tanggal Selesai
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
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

            {routePreview && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  routePreview.isLuckMilkBypass
                    ? 'border-[#D4AF37] bg-[#FBF6E6]'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="font-bold text-[#0B1F3A]">
                  Pratinjau Rute Persetujuan Otomatis
                </div>
                <div className="mt-1 font-mono text-[11px] font-semibold text-[#0B1F3A]">
                  {routePreview.summary}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {feedback ? (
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

        {/* Right: Quota & Policy Summary */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Saldo Cuti Pemohon Terpilih
              </h3>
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
                    <div className="mt-1">
                      <span className="rounded border border-amber-300 bg-amber-50 px-1 py-0.5 font-mono text-[8px] font-bold text-amber-800">
                        [NEEDS CONFIRMATION]
                      </span>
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

          <div className="rounded-xl border border-slate-200/80 bg-white p-6 text-xs">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Ketentuan Cuti &amp; Ketidakhadiran
            </h3>
            <ul className="mt-2.5 space-y-2 text-slate-600">
              <li>1. Cuti tahunan diajukan minimal H-3 sebelum tanggal cuti, kecuali izin sakit mendadak.</li>
              <li>2. Jalur Modern Trade (<span className="font-semibold text-[#0B1F3A]">KJN &amp; Aozora Bisnis MT</span>) mengikuti rute <span className="font-mono font-semibold text-[#0B1F3A]">Sales → SPV → ASM → SM MT</span>.</li>
              <li>3. Jalur General Trade (<span className="font-semibold text-[#0B1F3A]">AJM &amp; AML</span>) mengikuti rute <span className="font-mono font-semibold text-[#0B1F3A]">Sales → SPV → ASM → SM GT</span>.</li>
              <li>4. Unit <span className="font-semibold text-[#0B1F3A]">Bisnis Luck Milk (Aozora)</span> otomatis melewati SPV (Vacant) langsung ke <span className="font-mono font-semibold text-[#0B1F3A]">ASM → GM/Direksi</span>.</li>
            </ul>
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
