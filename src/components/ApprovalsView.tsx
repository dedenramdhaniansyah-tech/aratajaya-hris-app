import React, { useState } from 'react';
import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { ApprovalItem, UserRole } from '../types/hris';

interface ApprovalsViewProps {
  selectedRole: UserRole;
  approvals: ApprovalItem[];
  onDecideApproval: (
    id: string,
    decision: 'Disetujui' | 'Ditolak',
    note: string
  ) => void;
}

export const ApprovalsView: React.FC<ApprovalsViewProps> = ({
  selectedRole,
  approvals,
  onDecideApproval,
}) => {
  const [filterMode, setFilterMode] = useState<'ALL' | 'MINE' | 'DONE'>('ALL');
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const visibleApprovals = approvals.filter((item) => {
    if (filterMode === 'MINE') {
      return item.status === 'Menunggu' && item.requiredRoles.includes(selectedRole);
    }
    if (filterMode === 'DONE') {
      return item.status !== 'Menunggu';
    }
    return true;
  });

  const actionableCount = approvals.filter(
    (a) => a.status === 'Menunggu' && a.requiredRoles.includes(selectedRole)
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#B59024]">
              <ShieldCheck className="h-4 w-4" />
              <span>Otorisasi Berjenjang · Peran Aktif: {selectedRole}</span>
              <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                SIMULASI
              </span>
              <span className="font-mono text-[11px] font-normal text-slate-500">
                · Asia/Jakarta (WIB)
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#0B1F3A]">
              Pusat Persetujuan Terpadu
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {actionableCount > 0
                ? `Terdapat ${actionableCount} pengajuan menunggu tindakan dari peran ${selectedRole}.`
                : `Tidak ada antrean wajib untuk peran ${selectedRole} saat ini; Anda dapat meninjau seluruh riwayat di bawah.`}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'ALL', label: `Semua (${approvals.length})` },
              { id: 'MINE', label: `Tugas Saya (${actionableCount})` },
              {
                id: 'DONE',
                label: `Selesai (${approvals.filter((a) => a.status !== 'Menunggu').length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id as 'ALL' | 'MINE' | 'DONE')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Approval Cards List */}
      <section className="space-y-4">
        {visibleApprovals.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <div className="text-sm font-bold text-[#0B1F3A]">
              Antrean Persetujuan Bersih
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tidak ada pengajuan pada kategori ini. Ubah filter atau pilih peran lain di kanan atas untuk simulasi persetujuan berjenjang.
            </p>
          </div>
        ) : (
          visibleApprovals.map((item) => {
            const isRoleAuthorized =
              selectedRole === 'GM/Direksi' || item.requiredRoles.includes(selectedRole);

            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-white p-6 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1F3A]">{item.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#B59024]">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.companyId}
                        {item.brandUnit ? ` (${item.brandUnit})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.createdAt}</span>
                    </div>

                    <h3 className="text-base font-bold text-[#0B1F3A]">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
                      <span className="text-slate-500">
                        Pemohon: <strong className="text-[#0B1F3A]">{item.requesterName}</strong> ({item.requesterPosition})
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#0B1F3A]">
                        Rute: {item.routeSummary}
                      </span>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-col items-stretch gap-2.5 lg:w-72 shrink-0">
                    {item.status === 'Menunggu' ? (
                      <>
                        <input
                          type="text"
                          value={notesById[item.id] ?? ''}
                          onChange={(e) =>
                            setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Catatan persetujuan (opsional)..."
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
                        />
                        {isRoleAuthorized ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onDecideApproval(
                                  item.id,
                                  'Disetujui',
                                  notesById[item.id] || `Disetujui oleh ${selectedRole}`
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDecideApproval(
                                  item.id,
                                  'Ditolak',
                                  notesById[item.id] || `Ditolak oleh ${selectedRole}`
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Tolak</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                            <span>
                              Menunggu otorisasi: {item.requiredRoles.join(' / ')}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div
                        className={`rounded-lg border p-3 text-xs ${
                          item.status === 'Disetujui'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          {item.status === 'Disetujui' ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <XCircle className="h-4 w-4" />
                          )}
                          <span>Status: {item.status}</span>
                        </div>
                        {item.decisionNote && (
                          <div className="mt-1 text-[11px]">{item.decisionNote}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
