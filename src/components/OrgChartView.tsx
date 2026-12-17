import React, { useState } from 'react';
import { ArrowDown, ArrowRight, GitFork, Info, UserCheck, UserX } from 'lucide-react';
import { COMPANIES } from '../data/mockHrisData';
import { AozoraUnitFilter, CompanyId, Employee } from '../types/hris';
import { getInitials } from '../utils/formatters';

interface OrgChartViewProps {
  selectedCompany: CompanyId;
  onSelectCompany: (companyId: CompanyId) => void;
  aozoraUnitFilter: AozoraUnitFilter;
  onChangeAozoraUnit: (unit: AozoraUnitFilter) => void;
  allEmployees: Employee[];
}

export const OrgChartView: React.FC<OrgChartViewProps> = ({
  selectedCompany,
  onSelectCompany,
  aozoraUnitFilter,
  onChangeAozoraUnit,
  allEmployees,
}) => {
  const [focusedNodeId, setFocusedNodeId] = useState<string>('EMP-Z02');

  const gm = allEmployees.find((e) => e.id === 'EMP-H01');
  const smGt = allEmployees.find((e) => e.id === 'EMP-A01'); // Membawahi AJM & AML
  const smMt = allEmployees.find((e) => e.id === 'EMP-Z04'); // Membawahi KJN & Aozora Bisnis MT

  const companyInfo = COMPANIES.find((c) => c.id === selectedCompany) ?? COMPANIES[0];
  const companyEmployees = allEmployees.filter((e) => e.companyId === selectedCompany);

  // Determine entity SM from cross-entity Sales Managers
  const isModernTradeEntity = selectedCompany === 'KJN' || selectedCompany === 'AOZORA';
  const isGeneralTradeEntity = selectedCompany === 'AJM' || selectedCompany === 'AML';

  const smList = isModernTradeEntity
    ? smMt
      ? [smMt]
      : []
    : isGeneralTradeEntity
    ? smGt
      ? [smGt]
      : []
    : [];

  const asmList = companyEmployees.filter(
    (e) => e.level === 'ASM' && (selectedCompany !== 'AOZORA' || e.channel === 'MT')
  );
  const spvList = companyEmployees.filter(
    (e) => e.level === 'SPV' && (selectedCompany !== 'AOZORA' || e.channel === 'MT')
  );
  const salesList = companyEmployees.filter(
    (e) => e.level === 'Sales' && (selectedCompany !== 'AOZORA' || e.channel === 'MT')
  );

  // Aozora Luck Milk hierarchy nodes
  const luckMilkAsm = allEmployees.find((e) => e.id === 'EMP-Z01');
  const luckMilkSpvVacant = allEmployees.find((e) => e.id === 'EMP-Z00');
  const luckMilkSales = allEmployees.filter(
    (e) => e.companyId === 'AOZORA' && e.channel === 'Luck Milk' && e.level === 'Sales'
  );

  const focusedEmp = allEmployees.find((e) => e.id === focusedNodeId) ?? gm;

  const renderAozoraMtTree = () => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1F3A]">
            Lini Bisnis 1 · PT Aozora Karya Makmur (Di bawah SM MT)
          </span>
          <h3 className="mt-1 text-base font-bold text-[#0B1F3A]">
            Bisnis MT (Modern Trade) — Jalur Standar Lengkap
          </h3>
        </div>
        <span className="font-mono text-xs font-semibold text-[#0B1F3A]">
          Sales → SPV → ASM → SM MT → GM
        </span>
      </div>

      <div className="space-y-4">
        {gm && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setFocusedNodeId(gm.id)}
              className="w-full max-w-sm rounded-xl bg-[#0B1F3A] p-3.5 text-left text-white"
            >
              <div className="text-[11px] font-semibold text-[#D4AF37]">GM / DIREKSI GRUP</div>
              <div className="text-sm font-bold">{gm.name}</div>
            </button>
          </div>
        )}

        <div>
          <div className="mb-2 text-[11px] font-bold text-slate-500">
            SALES MANAGER MT (SM MT — LINTAS ENTITAS KJN &amp; AOZORA BISNIS MT)
          </div>
          <div className="grid grid-cols-1 gap-3">
            {smMt && (
              <button
                type="button"
                onClick={() => setFocusedNodeId(smMt.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  focusedNodeId === smMt.id
                    ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                    : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                }`}
              >
                <div className="flex justify-between text-[11px] font-semibold text-[#B59024]">
                  <span>SM MT · Membawahi KJN &amp; Aozora (Bisnis MT)</span>
                  <span className="font-mono">{smMt.nip}</span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{smMt.name}</div>
                <div className="text-xs text-slate-600">{smMt.position}</div>
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[11px] font-bold text-slate-500">
            AREA SALES MANAGER (ASM MT — AOZORA)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {asmList.map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => setFocusedNodeId(emp.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  focusedNodeId === emp.id
                    ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                    : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                }`}
              >
                <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>Bisnis MT</span>
                  <span className="font-mono">{emp.nip}</span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                <div className="text-xs text-slate-600">{emp.position}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[11px] font-bold text-slate-500">
            SUPERVISOR (SPV MT — AKTIF)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {spvList.map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => setFocusedNodeId(emp.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  focusedNodeId === emp.id
                    ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                    : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                }`}
              >
                <div className="flex justify-between text-[11px] font-semibold text-emerald-700">
                  <span>SPV Terisi</span>
                  <span className="font-mono">{emp.nip}</span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                <div className="text-xs text-slate-600">{emp.position}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[11px] font-bold text-slate-500">
            TIM SALES MODERN TRADE (AOZORA)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {salesList.map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => setFocusedNodeId(emp.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  focusedNodeId === emp.id
                    ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                    : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                }`}
              >
                <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>Bisnis MT</span>
                  <span className="font-mono">{emp.nip}</span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                <div className="text-xs text-slate-600">
                  {emp.position} · {emp.locationArea}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderAozoraLuckMilkTree = () => (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <span className="inline-block rounded-md bg-[#D4AF37]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B6B11]">
            Lini Bisnis 2 · PT Aozora Karya Makmur
          </span>
          <h3 className="mt-1 text-base font-bold text-[#0B1F3A]">
            Bisnis Luck Milk — Aturan Khusus Bypass SPV Vacant
          </h3>
        </div>
        <span className="font-mono text-xs font-semibold text-[#8B6B11]">
          Sales → ASM → GM/Direksi
        </span>
      </div>

      <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FBF8EE] p-4">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8B6B11]" />
          <div className="text-xs leading-relaxed text-[#0B1F3A]">
            <strong className="font-bold">
              Aturan Khusus Bisnis Luck Milk (Aozora):
            </strong>{' '}
            Berbeda dengan Bisnis MT (di bawah SM MT) yang memiliki jalur lengkap, lini Luck Milk tidak melalui SM dan posisi Sales Supervisor (SPV) saat ini berstatus <strong>VACANT</strong>. Seluruh pelaporan, verifikasi absensi, dan persetujuan Sales Luck Milk berjalan langsung melalui rute{' '}
            <span className="font-mono font-bold">Sales → ASM → GM/Direksi</span>.
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center space-y-4 py-1">
        {gm && (
          <button
            type="button"
            onClick={() => setFocusedNodeId(gm.id)}
            className={`w-full max-w-sm rounded-xl border p-4 text-left transition-colors ${
              focusedNodeId === gm.id
                ? 'border-[#D4AF37] bg-[#0B1F3A] text-white'
                : 'border-slate-200 bg-[#0B1F3A] text-white hover:border-[#D4AF37]'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#D4AF37]">
              <span>TINGKAT 1 · DIREKSI GRUP</span>
              <span className="font-mono">{gm.nip}</span>
            </div>
            <div className="mt-1 text-sm font-bold">{gm.name}</div>
            <div className="text-xs text-slate-300">{gm.position}</div>
          </button>
        )}

        <div className="flex flex-col items-center text-xs font-semibold text-[#0B1F3A]">
          <ArrowDown className="h-5 w-5 text-[#0B1F3A]" />
          <span className="text-[11px] text-slate-500">
            Pelaporan Langsung ASM Luck Milk ke GM / Direksi
          </span>
        </div>

        {luckMilkAsm && (
          <button
            type="button"
            onClick={() => setFocusedNodeId(luckMilkAsm.id)}
            className={`w-full max-w-sm rounded-xl border p-4 text-left transition-colors ${
              focusedNodeId === luckMilkAsm.id
                ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                : 'border-slate-200 bg-white hover:border-[#0B1F3A]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#B59024]">
              <span>TINGKAT 2 · AREA SALES MANAGER</span>
              <span className="font-mono">{luckMilkAsm.nip}</span>
            </div>
            <div className="mt-1 text-sm font-bold text-[#0B1F3A]">{luckMilkAsm.name}</div>
            <div className="text-xs text-slate-600">{luckMilkAsm.position}</div>
          </button>
        )}

        <div className="grid w-full max-w-xl grid-cols-1 gap-4 sm:grid-cols-2 items-center">
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4AF37] bg-[#FBF8EE]/70 p-3.5 text-center">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#8B6B11]">
              <UserX className="h-4 w-4" />
              <span>SPV LUCK MILK — VACANT</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-600">
              Posisi belum terisi ({luckMilkSpvVacant?.nip}). Sistem otomatis melewati tingkat SPV.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <UserCheck className="h-4 w-4" />
              <span>JALUR BYPASS AKTIF</span>
            </div>
            <p className="mt-1 font-mono text-[11px] font-semibold text-emerald-900">
              Sales → ASM → GM/Direksi
            </p>
          </div>
        </div>

        <ArrowDown className="h-5 w-5 text-[#B59024]" />

        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
          {luckMilkSales.map((sales) => (
            <button
              key={sales.id}
              type="button"
              onClick={() => setFocusedNodeId(sales.id)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                focusedNodeId === sales.id
                  ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                  : 'border-slate-200 bg-white hover:border-[#0B1F3A]/50'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>TINGKAT 3 · SALES LUCK MILK</span>
                <span className="font-mono">{sales.nip}</span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#0B1F3A]">{sales.name}</div>
              <div className="text-xs text-slate-600">{sales.locationArea}</div>
              <div className="mt-2 font-mono text-[11px] font-semibold text-[#B59024]">
                Lapor ke: Arman Mahendra (ASM)
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header & Unit Selector */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#B59024]">
              <GitFork className="h-4 w-4" />
              <span>Arsitektur Pelaporan &amp; Pembagian Sales Manager Lintas Entitas</span>
              <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                SIMULASI
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#0B1F3A]">{companyInfo.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedCompany === 'AOZORA'
                ? 'Memisahkan Bisnis MT (di bawah SM MT lintas KJN & Aozora) dan Bisnis Luck Milk (Sales → ASM → GM/Direksi, SPV Vacant).'
                : selectedCompany === 'KJN'
                ? 'PT Kounna Jaya Nusantara berada di bawah naungan SM MT (bersama PT Aozora Karya Makmur — Bisnis MT).'
                : selectedCompany === 'AJM' || selectedCompany === 'AML'
                ? `${companyInfo.shortName} berada pada jalur General Trade di bawah naungan SM GT (bersama ${
                    selectedCompany === 'AJM' ? 'AML' : 'AJM'
                  }).`
                : 'Menampilkan tata kelola korporat Holding serta pembagian jalur komersial SM GT, SM MT, dan Bisnis Luck Milk.'}
            </p>
          </div>

          {selectedCompany === 'AOZORA' && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[
                { id: 'ALL', label: 'Bandingkan 2 Lini Aozora' },
                { id: 'MT', label: '1. Bisnis MT (Modern Trade)' },
                { id: 'LUCK_MILK', label: '2. Bisnis Luck Milk' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onChangeAozoraUnit(tab.id as AozoraUnitFilter);
                    if (tab.id === 'MT') setFocusedNodeId('EMP-Z07');
                    if (tab.id === 'LUCK_MILK') setFocusedNodeId('EMP-Z02');
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    aozoraUnitFilter === tab.id
                      ? tab.id === 'LUCK_MILK'
                        ? 'bg-[#D4AF37] text-[#0B1F3A]'
                        : 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3-Column Cross-Entity Sales Manager Allocation Strip */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              onSelectCompany('KJN');
              setFocusedNodeId('EMP-Z04');
            }}
            className={`rounded-xl border p-4 text-left transition-colors ${
              selectedCompany === 'KJN' ||
              (selectedCompany === 'AOZORA' && aozoraUnitFilter === 'MT')
                ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#B59024]">
              01. JALUR MODERN TRADE · SM MT
            </div>
            <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
              {smMt?.name ?? 'Putri Maharani'} (SM MT)
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Membawahi Modern Trade pada <strong>PT Kounna Jaya Nusantara (KJN)</strong> &amp;{' '}
              <strong>PT Aozora Karya Makmur (Bisnis MT)</strong>.
            </p>
            <div className="mt-2 font-mono text-[11px] font-semibold text-[#0B1F3A]">
              Sales → SPV → ASM → SM MT → GM
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectCompany('AJM');
              setFocusedNodeId('EMP-A01');
            }}
            className={`rounded-xl border p-4 text-left transition-colors ${
              selectedCompany === 'AJM' || selectedCompany === 'AML'
                ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#B59024]">
              02. JALUR GENERAL TRADE · SM GT
            </div>
            <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
              {smGt?.name ?? 'Teguh Prasetyo'} (SM GT)
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Membawahi General Trade pada <strong>PT Arata Jaya Mandiri (AJM)</strong> &amp;{' '}
              <strong>PT Amerta Makmur Laksana (AML)</strong>.
            </p>
            <div className="mt-2 font-mono text-[11px] font-semibold text-[#0B1F3A]">
              Sales → SPV → ASM → SM GT → GM
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectCompany('AOZORA');
              onChangeAozoraUnit('LUCK_MILK');
              setFocusedNodeId('EMP-Z02');
            }}
            className={`rounded-xl border p-4 text-left transition-colors ${
              selectedCompany === 'AOZORA' && aozoraUnitFilter === 'LUCK_MILK'
                ? 'border-[#D4AF37] bg-[#FBF8EE] ring-1 ring-[#D4AF37]'
                : 'border-[#D4AF37]/40 bg-[#FBF8EE]/45 hover:border-[#D4AF37]'
            }`}
          >
            <div className="text-[11px] font-semibold text-[#8B6B11]">
              03. ATURAN KHUSUS AOZORA · LUCK MILK
            </div>
            <div className="mt-1 text-sm font-bold text-[#0B1F3A]">
              Bisnis Luck Milk (SPV Vacant)
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Khusus unit Luck Milk di <strong>Aozora</strong> tanpa SM dan posisi SPV berstatus{' '}
              <strong>Vacant</strong>.
            </p>
            <div className="mt-2 font-mono text-[11px] font-semibold text-[#8B6B11]">
              Sales → ASM → GM/Direksi
            </div>
          </button>
        </div>
      </section>

      {/* Main Org Visualization + Node Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="space-y-6 xl:col-span-8">
          {selectedCompany === 'AOZORA' ? (
            <>
              {(aozoraUnitFilter === 'ALL' || aozoraUnitFilter === 'MT') && (
                <div className="rounded-xl border border-slate-200/80 bg-white p-6">
                  {renderAozoraMtTree()}
                </div>
              )}
              {(aozoraUnitFilter === 'ALL' || aozoraUnitFilter === 'LUCK_MILK') && (
                <div className="rounded-xl border border-[#D4AF37]/50 bg-white p-6">
                  {renderAozoraLuckMilkTree()}
                </div>
              )}
            </>
          ) : selectedCompany === 'HOLDING' ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200/80 bg-white p-6 space-y-6">
                <div className="text-xs font-semibold text-slate-500">
                  Struktur Tata Kelola Korporat &amp; Komersial Grup — PT Aratajaya Mandiri Corp Holding
                </div>
                <div className="flex flex-col items-center space-y-5">
                  {gm && (
                    <button
                      type="button"
                      onClick={() => setFocusedNodeId(gm.id)}
                      className="w-full max-w-md rounded-xl border border-[#D4AF37] bg-[#0B1F3A] p-4 text-left text-white"
                    >
                      <div className="text-[11px] font-semibold text-[#D4AF37]">
                        DIREKSI GRUP · {gm.nip}
                      </div>
                      <div className="mt-1 text-base font-bold">{gm.name}</div>
                      <div className="text-xs text-slate-300">{gm.position}</div>
                    </button>
                  )}

                  <ArrowDown className="h-5 w-5 text-slate-400" />

                  <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {companyEmployees
                      .filter((e) => e.id !== 'EMP-H01')
                      .map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => setFocusedNodeId(emp.id)}
                          className={`rounded-xl border p-4 text-left transition-colors ${
                            focusedNodeId === emp.id
                              ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                              : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                          }`}
                        >
                          <div className="font-mono text-[11px] text-slate-500">{emp.nip}</div>
                          <div className="mt-1 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                          <div className="text-xs text-slate-600">{emp.position}</div>
                          <div className="mt-2 text-[11px] font-medium text-[#B59024]">
                            {emp.department}
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              {/* Holding Cross-Entity Commercial Tree Summary */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-[#0B1F3A]">
                    Bagan Rentang Kendali Komersial Lintas Entitas
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Pemetaan komando GM/Direksi terhadap SM MT, SM GT, dan jalur khusus Bisnis Luck Milk.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      SM MT ({smMt?.name ?? 'Putri Maharani'})
                    </div>
                    <div className="text-[11px] text-slate-500">Jalur Modern Trade</div>
                    <ul className="space-y-1.5 text-xs text-[#0B1F3A]">
                      <li className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium">
                        PT Kounna Jaya Nusantara (KJN)
                      </li>
                      <li className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium">
                        PT Aozora Karya Makmur — Bisnis MT
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      SM GT ({smGt?.name ?? 'Teguh Prasetyo'})
                    </div>
                    <div className="text-[11px] text-slate-500">Jalur General Trade</div>
                    <ul className="space-y-1.5 text-xs text-[#0B1F3A]">
                      <li className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium">
                        PT Arata Jaya Mandiri (AJM)
                      </li>
                      <li className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium">
                        PT Amerta Makmur Laksana (AML)
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FBF8EE]/60 p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#0B1F3A]">
                      ASM Luck Milk ({luckMilkAsm?.name ?? 'Arman Mahendra'})
                    </div>
                    <div className="text-[11px] text-[#8B6B11]">Jalur Khusus Langsung GM</div>
                    <ul className="space-y-1.5 text-xs text-[#0B1F3A]">
                      <li className="rounded-md border border-[#D4AF37]/40 bg-white px-2.5 py-1.5 font-medium">
                        Aozora — Bisnis Luck Milk
                      </li>
                      <li className="rounded-md border border-dashed border-[#D4AF37] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#8B6B11]">
                        SPV Vacant · Sales → ASM → GM
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="text-xs font-semibold text-slate-600">
                  Jalur Resmi {companyInfo.shortName}:{' '}
                  <span className="font-mono text-[#0B1F3A]">
                    {isModernTradeEntity
                      ? 'Sales → SPV → ASM → SM MT (KJN & Aozora) → GM'
                      : 'Sales → SPV → ASM → SM GT (AJM & AML) → GM'}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  {isModernTradeEntity ? 'Channel Modern Trade' : 'Channel General Trade'}
                </span>
              </div>

              <div className="space-y-5">
                {gm && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setFocusedNodeId(gm.id)}
                      className="w-full max-w-sm rounded-xl bg-[#0B1F3A] p-3.5 text-left text-white"
                    >
                      <div className="text-[11px] font-semibold text-[#D4AF37]">
                        GM / DIREKSI GRUP
                      </div>
                      <div className="text-sm font-bold">{gm.name}</div>
                    </button>
                  </div>
                )}

                <div>
                  <div className="mb-2 text-[11px] font-bold text-slate-500">
                    {isModernTradeEntity
                      ? 'SALES MANAGER MT (SM MT · MEMBAWAHI KJN & AOZORA BISNIS MT)'
                      : 'SALES MANAGER GT (SM GT · MEMBAWAHI AJM & AML)'}
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {smList.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setFocusedNodeId(emp.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          focusedNodeId === emp.id
                            ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                            : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] font-semibold text-[#B59024]">
                          <span>
                            {emp.brandUnit ?? `Channel ${emp.channel}`}
                          </span>
                          <span className="font-mono">{emp.nip}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                        <div className="text-xs text-slate-600">{emp.position}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-bold text-slate-500">
                    AREA SALES MANAGER (ASM) — {companyInfo.shortName.toUpperCase()}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {asmList.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setFocusedNodeId(emp.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          focusedNodeId === emp.id
                            ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                            : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Channel {emp.channel}</span>
                          <span className="font-mono">{emp.nip}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                        <div className="text-xs text-slate-600">{emp.position}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-bold text-slate-500">
                    SUPERVISOR (SPV) — {companyInfo.shortName.toUpperCase()}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {spvList.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setFocusedNodeId(emp.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          focusedNodeId === emp.id
                            ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                            : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Channel {emp.channel}</span>
                          <span className="font-mono">{emp.nip}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                        <div className="text-xs text-slate-600">{emp.position}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-bold text-slate-500">
                    TIM SALES LAPANGAN — {companyInfo.shortName.toUpperCase()}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {salesList.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => setFocusedNodeId(emp.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          focusedNodeId === emp.id
                            ? 'border-[#0B1F3A] bg-slate-50 ring-1 ring-[#0B1F3A]'
                            : 'border-slate-200 bg-white hover:border-[#0B1F3A]/40'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Channel {emp.channel}</span>
                          <span className="font-mono">{emp.nip}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{emp.name}</div>
                        <div className="text-xs text-slate-600">
                          {emp.position} · {emp.locationArea}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Focused Node & Escalation Chain Inspector */}
        <aside className="space-y-5 xl:col-span-4">
          {focusedEmp && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6">
              <div className="text-xs font-bold text-slate-500">Detail Simpul Organisasi</div>
              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-xs font-bold text-[#D4AF37]">
                  {getInitials(focusedEmp.name)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-base font-bold text-[#0B1F3A]">
                    {focusedEmp.name}
                  </div>
                  <div className="truncate text-xs text-slate-500">{focusedEmp.position}</div>
                </div>
              </div>

              <dl className="mt-4 divide-y divide-slate-100 text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">NIP</dt>
                  <dd className="font-mono font-semibold text-[#0B1F3A]">{focusedEmp.nip}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Entitas</dt>
                  <dd className="font-semibold text-[#0B1F3A]">{focusedEmp.companyId}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Lini / Channel</dt>
                  <dd className="font-semibold text-[#0B1F3A]">
                    {focusedEmp.brandUnit ?? focusedEmp.channel}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-slate-500">Wilayah</dt>
                  <dd className="font-semibold text-[#0B1F3A]">{focusedEmp.locationArea}</dd>
                </div>
              </dl>

              <div className="mt-4 rounded-lg bg-slate-50 p-3.5 text-xs">
                <div className="font-bold text-[#0B1F3A]">Rute Persetujuan &amp; Pelaporan</div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 font-medium text-[#0B1F3A]">
                  {focusedEmp.companyId === 'AOZORA' && focusedEmp.channel === 'Luck Milk' ? (
                    <>
                      <span>Sales Luck Milk</span>
                      <ArrowRight className="h-3 w-3 text-[#B59024]" />
                      <span className="line-through text-slate-400">SPV (Vacant)</span>
                      <ArrowRight className="h-3 w-3 text-[#B59024]" />
                      <span className="font-bold">ASM</span>
                      <ArrowRight className="h-3 w-3 text-[#B59024]" />
                      <span className="font-bold">GM/Direksi</span>
                    </>
                  ) : focusedEmp.channel === 'MT' || focusedEmp.companyId === 'KJN' ? (
                    <>
                      <span>Sales MT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span>SPV MT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span>ASM MT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="font-bold">SM MT (KJN &amp; Aozora)</span>
                    </>
                  ) : focusedEmp.channel === 'GT' ||
                    focusedEmp.companyId === 'AJM' ||
                    focusedEmp.companyId === 'AML' ? (
                    <>
                      <span>Sales GT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span>SPV GT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span>ASM GT</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="font-bold">SM GT (AJM &amp; AML)</span>
                    </>
                  ) : (
                    <>
                      <span>Korporat Holding</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="font-bold">GM / Direksi</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Quick Matrix across Entities & Sales Manager Span */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Matriks Jalur Lintas Entitas &amp; SM
            </h3>
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => onSelectCompany('HOLDING')}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#0B1F3A]">Holding</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Korporat · SM GT &amp; SM MT
                  </span>
                </button>
              </li>
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => onSelectCompany('AJM')}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#0B1F3A]">AJM (GT)</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Sales→SPV→ASM→SM GT
                  </span>
                </button>
              </li>
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => onSelectCompany('AML')}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#0B1F3A]">AML (GT)</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Sales→SPV→ASM→SM GT
                  </span>
                </button>
              </li>
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => onSelectCompany('KJN')}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#0B1F3A]">KJN (MT)</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Sales→SPV→ASM→SM MT
                  </span>
                </button>
              </li>
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCompany('AOZORA');
                    onChangeAozoraUnit('MT');
                    setFocusedNodeId('EMP-Z07');
                  }}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#0B1F3A]">Aozora · Bisnis MT</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Sales→SPV→ASM→SM MT
                  </span>
                </button>
              </li>
              <li className="py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCompany('AOZORA');
                    onChangeAozoraUnit('LUCK_MILK');
                    setFocusedNodeId('EMP-Z02');
                  }}
                  className="flex w-full items-center justify-between text-left hover:text-[#B59024]"
                >
                  <span className="font-semibold text-[#8B6B11]">Aozora · Luck Milk</span>
                  <span className="font-mono text-[11px] text-[#8B6B11]">
                    Sales→ASM→GM (SPV Vacant)
                  </span>
                </button>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};
