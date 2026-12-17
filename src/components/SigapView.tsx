import React, { useState } from 'react';
import { Award, CheckCircle2, Sliders, X } from 'lucide-react';
import { Employee, SigapScores, UserRole } from '../types/hris';
import { getSigapAverage, getSigapPredicate } from '../utils/formatters';

interface SigapViewProps {
  selectedRole: UserRole;
  employees: Employee[];
  onUpdateSigap: (employeeId: string, scores: SigapScores) => void;
}

const PILLARS: { key: keyof SigapScores; code: string; title: string; desc: string }[] = [
  {
    key: 'sigap',
    code: 'S',
    title: 'Sigap & Solutif',
    desc: 'Kecepatan merespons kebutuhan toko, pelanggan, dan kendala lapangan.',
  },
  {
    key: 'integritas',
    code: 'I',
    title: 'Integritas',
    desc: 'Kejujuran laporan stok, uang setoran, dan akurasi absensi GPS swafoto.',
  },
  {
    key: 'gigih',
    code: 'G',
    title: 'Gigih Capai Target',
    desc: 'Ketekunan mengejar omzet GT/MT serta pemerataan distribusi produk.',
  },
  {
    key: 'adaptif',
    code: 'A',
    title: 'Adaptif & Kolaboratif',
    desc: 'Keluwesan berkoordinasi lintas tim maupun saat terjadi struktur bypass.',
  },
  {
    key: 'profesional',
    code: 'P',
    title: 'Profesional & Disiplin',
    desc: 'Kepatuhan jam masuk 08:00 WIB, kerapian seragam, dan administrasi.',
  },
];

export const SigapView: React.FC<SigapViewProps> = ({
  selectedRole,
  employees,
  onUpdateSigap,
}) => {
  const activeEmployees = employees.filter((e) => e.status !== 'Vacant');
  const [focusedId, setFocusedId] = useState<string>(activeEmployees[0]?.id ?? 'EMP-Z02');
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [draftScores, setDraftScores] = useState<SigapScores>({
    sigap: 88,
    integritas: 90,
    gigih: 88,
    adaptif: 87,
    profesional: 88,
  });

  const focusedEmployee =
    activeEmployees.find((e) => e.id === focusedId) ?? activeEmployees[0];

  const canEvaluate =
    selectedRole === 'GM/Direksi' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'HRD Staff' ||
    selectedRole === 'Supervisor';

  // Compute radar polygon points for focusedEmployee
  const renderRadarChart = (scores: SigapScores) => {
    const cx = 130;
    const cy = 130;
    const radius = 92;
    const values = [
      scores.sigap,
      scores.integritas,
      scores.gigih,
      scores.adaptif,
      scores.profesional,
    ];
    const labels = ['S · Sigap', 'I · Integritas', 'G · Gigih', 'A · Adaptif', 'P · Profesional'];

    const getPoint = (index: number, val: number) => {
      const angle = (Math.PI * 2 * index) / 5 - Math.PI / 2;
      const r = (val / 100) * radius;
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
      };
    };

    const polygonPoints = values
      .map((val, idx) => {
        const pt = getPoint(idx, val);
        return `${pt.x},${pt.y}`;
      })
      .join(' ');

    return (
      <svg viewBox="0 0 260 260" className="mx-auto h-64 w-64">
        {/* Concentric grid rings */}
        {[20, 40, 60, 80, 100].map((level) => {
          const pts = [0, 1, 2, 3, 4]
            .map((idx) => {
              const pt = getPoint(idx, level);
              return `${pt.x},${pt.y}`;
            })
            .join(' ');
          return (
            <polygon
              key={level}
              points={pts}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="1"
            />
          );
        })}

        {/* Axis lines */}
        {[0, 1, 2, 3, 4].map((idx) => {
          const pt = getPoint(idx, 100);
          return (
            <line
              key={idx}
              x1={cx}
              y1={cy}
              x2={pt.x}
              y2={pt.y}
              stroke="#CBD5E1"
              strokeWidth="1"
            />
          );
        })}

        {/* Data polygon */}
        <polygon
          points={polygonPoints}
          fill="#D4AF37"
          fillOpacity="0.28"
          stroke="#0B1F3A"
          strokeWidth="2.5"
        />

        {/* Vertex dots + Labels */}
        {values.map((val, idx) => {
          const pt = getPoint(idx, val);
          const lbl = getPoint(idx, 118);
          return (
            <g key={labels[idx]}>
              <circle cx={pt.x} cy={pt.y} r="4" fill="#0B1F3A" stroke="#D4AF37" strokeWidth="1.5" />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-[#0B1F3A] text-[10px] font-bold"
              >
                {labels[idx]}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const openEditor = (emp: Employee) => {
    setEditingEmployee(emp);
    setDraftScores({ ...emp.sigap });
  };

  const handleSaveScores = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;
    onUpdateSigap(editingEmployee.id, draftScores);
    setFocusedId(editingEmployee.id);
    setEditingEmployee(null);
  };

  return (
    <div className="space-y-6">
      {/* SIGAP Framework Banner & Focused Radar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200/80 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#B59024]">
                <Award className="h-4 w-4" />
                <span>Profil Kompetensi SIGAP</span>
                <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  SIMULASI
                </span>
                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-800">
                  [NEEDS CONFIRMATION]
                </span>
              </div>
              <h2 className="mt-0.5 text-base font-bold text-[#0B1F3A]">
                {focusedEmployee ? focusedEmployee.name : 'Pilih Karyawan'}
              </h2>
            </div>
            {focusedEmployee && (
              <div className="text-right">
                <div className="font-mono text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {getSigapAverage(focusedEmployee.sigap)}
                </div>
                <div className="text-[11px] font-semibold text-[#B59024]">
                  {getSigapPredicate(getSigapAverage(focusedEmployee.sigap))}
                </div>
              </div>
            )}
          </div>

          {focusedEmployee && (
            <div className="mt-4">
              {renderRadarChart(focusedEmployee.sigap)}
              <div className="mt-3 space-y-2">
                {PILLARS.map((p) => (
                  <div key={p.key} className="flex items-center gap-3 text-xs">
                    <span className="w-28 shrink-0 font-semibold text-[#0B1F3A]">
                      {p.code} · {p.title.split(' ')[0]}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-[#0B1F3A]"
                        style={{ width: `${focusedEmployee.sigap[p.key]}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono font-bold tabular-nums text-[#0B1F3A]">
                      {focusedEmployee.sigap[p.key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Pillar Explanations & Roster Table */}
        <section className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              5 Pilar Penilaian Kinerja SIGAP Aratajaya
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PILLARS.map((p) => (
                <div key={p.key} className="rounded-lg border border-slate-100 bg-slate-50/80 p-3.5">
                  <div className="text-xs font-bold text-[#0B1F3A]">
                    {p.code} — {p.title}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    {p.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
            <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Daftar Nilai SIGAP Karyawan ({activeEmployees.length})
              </h3>
              <span className="text-xs text-slate-500">Pilih baris untuk melihat grafik radar</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                    <th className="py-3 pl-6 pr-3">Karyawan</th>
                    <th className="py-2.5 px-2 text-right">S</th>
                    <th className="py-2.5 px-2 text-right">I</th>
                    <th className="py-2.5 px-2 text-right">G</th>
                    <th className="py-2.5 px-2 text-right">A</th>
                    <th className="py-2.5 px-2 text-right">P</th>
                    <th className="py-2.5 px-3 text-right">Rata-Rata</th>
                    <th className="py-3 pl-2 pr-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeEmployees.map((emp) => {
                    const avg = getSigapAverage(emp.sigap);
                    const isFocused = focusedEmployee?.id === emp.id;
                    return (
                      <tr
                        key={emp.id}
                        onClick={() => setFocusedId(emp.id)}
                        className={`cursor-pointer transition-colors ${
                          isFocused ? 'bg-[#FBF8EE]/80' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 pl-6 pr-3">
                          <div className="font-semibold text-[#0B1F3A]">{emp.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {emp.companyId} · {emp.position}
                          </div>
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono tabular-nums">{emp.sigap.sigap}</td>
                        <td className="py-3.5 px-2 text-right font-mono tabular-nums">{emp.sigap.integritas}</td>
                        <td className="py-3.5 px-2 text-right font-mono tabular-nums">{emp.sigap.gigih}</td>
                        <td className="py-3.5 px-2 text-right font-mono tabular-nums">{emp.sigap.adaptif}</td>
                        <td className="py-3.5 px-2 text-right font-mono tabular-nums">{emp.sigap.profesional}</td>
                        <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums text-[#0B1F3A]">
                          {avg}
                        </td>
                        <td className="py-3.5 pl-2 pr-6 text-right">
                          {canEvaluate ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditor(emp);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] hover:bg-slate-100"
                            >
                              <Sliders className="h-3 w-3" />
                              <span>Nilai</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 font-medium">
                              <CheckCircle2 className="h-3 w-3" />
                              Tercatat
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* SIGAP Evaluation Modal */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/65 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-base font-bold text-[#0B1F3A]">
                  Evaluasi SIGAP — {editingEmployee.name}
                </h4>
                <div className="text-xs text-slate-500">{editingEmployee.position}</div>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Tutup form penilaian"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveScores} className="mt-4 space-y-4">
              {PILLARS.map((p) => (
                <div key={p.key}>
                  <div className="flex justify-between text-xs font-semibold text-[#0B1F3A]">
                    <span>
                      {p.code} — {p.title}
                    </span>
                    <span className="font-mono tabular-nums">{draftScores[p.key]}</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={draftScores[p.key]}
                    onChange={(e) =>
                      setDraftScores((prev) => ({
                        ...prev,
                        [p.key]: Number(e.target.value),
                      }))
                    }
                    className="mt-1.5 w-full accent-[#0B1F3A]"
                  />
                </div>
              ))}

              <div className="flex items-center justify-between rounded-lg bg-[#FBF6E6] px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#8B6B11]">Skor Akhir SIGAP</span>
                <span className="font-mono text-base font-bold tabular-nums text-[#0B1F3A]">
                  {getSigapAverage(draftScores)} / 100
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
                >
                  Simpan Penilaian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
