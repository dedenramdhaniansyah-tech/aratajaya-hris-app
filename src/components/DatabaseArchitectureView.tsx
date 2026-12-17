import React, { useMemo, useState } from 'react';
import { Database, KeyRound, Lock, Search, ShieldAlert } from 'lucide-react';
import { POSTGRES_22_TABLES } from '../data/payrollArchitectureData';
import { PostgresTableSpec } from '../types/hris';

const DOMAINS: ('ALL' | PostgresTableSpec['domain'])[] = [
  'ALL',
  'Organisasi & Akses',
  'Master Karyawan',
  'Absensi & Cuti',
  'Payroll Engine',
  'Approval, Slip & Audit',
];

export const DatabaseArchitectureView: React.FC = () => {
  const [selectedDomain, setSelectedDomain] = useState<'ALL' | PostgresTableSpec['domain']>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedTableName, setFocusedTableName] = useState<string>('payroll_results');

  const filteredTables = useMemo(() => {
    return POSTGRES_22_TABLES.filter((tbl) => {
      const matchesDomain = selectedDomain === 'ALL' || tbl.domain === selectedDomain;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        tbl.name.toLowerCase().includes(q) ||
        tbl.description.toLowerCase().includes(q) ||
        tbl.columns.some((c) => c.name.toLowerCase().includes(q));
      return matchesDomain && matchesSearch;
    });
  }, [selectedDomain, searchQuery]);

  const focusedTable =
    POSTGRES_22_TABLES.find((t) => t.name === focusedTableName) ?? POSTGRES_22_TABLES[0];

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    POSTGRES_22_TABLES.forEach((t) => {
      counts[t.domain] = (counts[t.domain] ?? 0) + 1;
    });
    return counts;
  }, []);

  return (
    <div className="space-y-6">
      {/* Architecture Header & Relational Constraints */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B59024]">
                <Database className="h-4 w-4" />
                <span>PostgreSQL Relational Schema Blueprint</span>
              </span>
              <span className="rounded-md border border-[#D4AF37]/50 bg-[#FBF8EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                SIMULASI
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#0B1F3A]">
              Database Architecture — 22 Tabel Relasional PostgreSQL
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Rancangan skema relasional ARATAJAYA HRIS &amp; Payroll dengan zona waktu{' '}
              <span className="font-mono font-semibold text-[#0B1F3A]">Asia/Jakarta</span>, siklus{' '}
              <span className="font-mono font-semibold text-[#0B1F3A]">tgl 3 s.d. 2</span>, bayar{' '}
              <span className="font-mono font-semibold text-[#0B1F3A]">tgl 6</span>, denda telat &gt;10 menit = Rp5.000, pemisahan Pendapatan &amp; Potongan (Otomatis/Manual), serta kolom cadangan dinamis (<span className="font-mono font-semibold text-[#0B1F3A]">reserve_income_1..2</span>) yang otomatis masuk slip gaji saat diisi.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
              <div className="text-[11px] text-slate-500">Total Tabel</div>
              <div className="font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                {POSTGRES_22_TABLES.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
              <div className="text-[11px] text-slate-500">Domain</div>
              <div className="font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">5</div>
            </div>
            <div className="rounded-lg border border-[#D4AF37]/40 bg-[#FBF8EE] px-4 py-2.5 text-center">
              <div className="text-[11px] text-[#8B6B11]">Timezone</div>
              <div className="font-mono text-xs font-bold text-[#0B1F3A] mt-1">
                Asia/Jakarta
              </div>
            </div>
          </div>
        </div>

        {/* Search & Domain Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {DOMAINS.map((dom) => (
              <button
                key={dom}
                type="button"
                onClick={() => setSelectedDomain(dom)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedDomain === dom
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {dom === 'ALL'
                  ? `Semua (${POSTGRES_22_TABLES.length})`
                  : `${dom} (${domainCounts[dom] ?? 0})`}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama tabel atau kolom..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-[#0B1F3A] focus:border-[#0B1F3A] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Main Split: 22-Table Directory + Detailed Table Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Table List */}
        <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white xl:col-span-7">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Daftar Tabel Relasional PostgreSQL ({filteredTables.length} dari 22)
            </h3>
            <span className="font-mono text-[11px] text-slate-500">Klik baris untuk inspeksi skema</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500">
                  <th className="py-3 pl-6 pr-3 text-right w-12">#</th>
                  <th className="py-3 px-3">Nama Tabel</th>
                  <th className="py-3 px-3">Domain</th>
                  <th className="py-3 px-3 text-right">Baris (Simulasi)</th>
                  <th className="py-3 pl-3 pr-6 text-right">Relasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTables.map((tbl) => {
                  const isFocused = focusedTable.name === tbl.name;
                  const fkCount = tbl.columns.filter((c) => c.keyType === 'FK').length;
                  return (
                    <tr
                      key={tbl.name}
                      onClick={() => setFocusedTableName(tbl.name)}
                      className={`cursor-pointer transition-colors ${
                        isFocused ? 'bg-[#FBF8EE]/85' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 pl-6 pr-3 text-right font-mono tabular-nums text-slate-400">
                        {String(tbl.order).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-mono font-bold text-[#0B1F3A]">{tbl.name}</div>
                        <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                          {tbl.description}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">{tbl.domain}</td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#0B1F3A]">
                        {tbl.rowCountSim}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right font-mono text-[11px] text-slate-500">
                        {fkCount > 0 ? `${fkCount} FK` : 'Root PK'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Table Schema & Constraints Inspector */}
        <aside className="space-y-5 xl:col-span-5">
          <div className="rounded-xl border border-slate-200/80 bg-white p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-[#B59024]">
                  <span>TABEL #{String(focusedTable.order).padStart(2, '0')}</span>
                  <span>·</span>
                  <span>{focusedTable.domain}</span>
                </div>
                <h3 className="mt-1 font-mono text-lg font-bold text-[#0B1F3A]">
                  {focusedTable.name}
                </h3>
              </div>
              <span className="rounded-md border border-[#D4AF37]/50 bg-[#FBF8EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                SIMULASI
              </span>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              {focusedTable.description}
            </p>

            {/* Privacy / Governance Note */}
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B1F3A]" />
              <div>
                <span className="font-semibold text-[#0B1F3A]">Akses &amp; Privasi: </span>
                <span>{focusedTable.privacyRule}</span>
              </div>
            </div>

            {/* Columns */}
            <div className="mt-4">
              <div className="mb-2 text-xs font-bold text-[#0B1F3A]">Struktur Kolom &amp; Kunci</div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {focusedTable.columns.map((col) => (
                  <div key={col.name} className="p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-[#0B1F3A]">
                        {col.keyType && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              col.keyType === 'PK'
                                ? 'bg-[#0B1F3A] text-[#D4AF37]'
                                : col.keyType === 'FK'
                                ? 'bg-amber-50 text-[#8B6B11]'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <KeyRound className="h-2.5 w-2.5" />
                            {col.keyType}
                          </span>
                        )}
                        <span>{col.name}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">{col.type}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{col.note}</span>
                      {col.references && (
                        <span className="font-mono font-semibold text-[#0B1F3A]">
                          → {col.references}
                        </span>
                      )}
                    </div>
                    {col.note.includes('NEEDS CONFIRMATION') && (
                      <div className="mt-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                          <ShieldAlert className="h-3 w-3" />
                          [NEEDS CONFIRMATION]
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Check Constraints */}
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-[#0B1F3A]">
                Database CHECK / Integrity Constraints
              </div>
              <div className="space-y-1.5">
                {focusedTable.constraints.map((c) => (
                  <div
                    key={c}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-[#0B1F3A] break-all"
                  >
                    {c}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
