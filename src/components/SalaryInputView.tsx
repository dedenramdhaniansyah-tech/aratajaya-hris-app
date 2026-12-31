import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { downloadTemplate, readPayrollExcel } from "../utils/payrollImport";

export interface SalaryInputViewProps {
  role?: string;
  userRole?: string;
  actorRole?: string;
  userNik?: string | null;
  userName?: string | null;
  entityFilter?: string | null;
  defaultPeriod?: string;
  periodeAwal?: string;
  roleOverride?: string;
  onPrintPayslips?: (layout: 2 | 4, period: string, niks: string[]) => void;
}

export type PayrollRow = {
  periode_gaji: string;
  nik: string;
  nama_karyawan: string;
  jabatan: string | null;
  entitas: string | null;
  lini_bisnis: string | null;
  status_persetujuan: string | null;
  hari_terkunci: boolean;

  hari_hadir_input: number | null;
  hari_hadir_absensi: number | null;
  hari_hadir_final: number | null;
  sumber_hari: string | null;
  total_uang_harian: number;
  uang_harian?: number;

  tunjangan_jabatan: number;
  tunjangan_lainnya: number;
  bonus_kerajinan_subsidi_motor: number;

  gaji_pokok: number;
  gaji_pokok_override: boolean;
  denda_terlambat: number;
  denda_terlambat_override: boolean;

  bonus_penjualan: number;
  insentif_sales: number;
  point_delivery_pct: number;
  point_delivery_rp: number;

  potongan_kasbon: number;
  potongan_st_sp_cicilan: number;
  potongan_denda_returan: number;
  potongan_pph21: number;
  potongan_bpjs: number;

  subsidi_pulsa: number;
  insentif_aice: number;
  insentif_luck_milk: number;

  gaji_bersih?: number;
  updated_at?: string;
};

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const formatRp = (v: number): string =>
  "Rp " + Math.round(toNum(v)).toLocaleString("id-ID");

export function calcGrossAdd(row: PayrollRow): number {
  return (
    toNum(row.total_uang_harian) +
    toNum(row.tunjangan_jabatan) +
    toNum(row.tunjangan_lainnya) +
    toNum(row.bonus_kerajinan_subsidi_motor) +
    toNum(row.bonus_penjualan) +
    toNum(row.insentif_sales) +
    toNum(row.point_delivery_rp) +
    toNum(row.subsidi_pulsa)
  );
}

export function calcDeductions(row: PayrollRow): number {
  return (
    toNum(row.denda_terlambat) +
    toNum(row.potongan_kasbon) +
    toNum(row.potongan_st_sp_cicilan) +
    toNum(row.potongan_denda_returan) +
    toNum(row.potongan_pph21) +
    toNum(row.potongan_bpjs)
  );
}

export function calcNetSalary(row: PayrollRow): number {
  return toNum(row.gaji_pokok) + calcGrossAdd(row) - calcDeductions(row);
}

function normalizeRow(raw: Record<string, any>): PayrollRow {
  const pointRp =
    toNum(raw.point_delivery_rp) > 0
      ? toNum(raw.point_delivery_rp)
      : toNum(raw.point_delivery);
  const stSp =
    toNum(raw.potongan_st_sp_cicilan) > 0
      ? toNum(raw.potongan_st_sp_cicilan)
      : toNum(raw.st_sp_faktur);
  const returan =
    toNum(raw.potongan_denda_returan) > 0
      ? toNum(raw.potongan_denda_returan)
      : toNum(raw.denda_retur);
  const bpjs =
    toNum(raw.potongan_bpjs) > 0
      ? toNum(raw.potongan_bpjs)
      : toNum(raw.premi_bpjs);

  return {
    periode_gaji: String(raw.periode_gaji || ""),
    nik: String(raw.nik || ""),
    nama_karyawan: String(raw.nama_karyawan || ""),
    jabatan: raw.jabatan ?? null,
    entitas: raw.entitas ?? null,
    lini_bisnis: raw.lini_bisnis ?? null,
    status_persetujuan: raw.status_persetujuan ?? "draft",
    hari_terkunci: Boolean(raw.hari_terkunci),

    hari_hadir_input:
      raw.hari_hadir_input === null || raw.hari_hadir_input === undefined
        ? null
        : Number(raw.hari_hadir_input),
    hari_hadir_absensi:
      raw.hari_hadir_absensi === null || raw.hari_hadir_absensi === undefined
        ? null
        : Number(raw.hari_hadir_absensi),
    hari_hadir_final:
      raw.hari_hadir_final === null || raw.hari_hadir_final === undefined
        ? 26
        : Number(raw.hari_hadir_final),
    sumber_hari: raw.sumber_hari ?? "default_26",
    total_uang_harian: toNum(raw.total_uang_harian),
    uang_harian: toNum(raw.uang_harian),

    tunjangan_jabatan: toNum(raw.tunjangan_jabatan),
    tunjangan_lainnya: toNum(raw.tunjangan_lainnya),
    bonus_kerajinan_subsidi_motor: toNum(raw.bonus_kerajinan_subsidi_motor),

    gaji_pokok: toNum(raw.gaji_pokok),
    gaji_pokok_override: Boolean(raw.gaji_pokok_override),
    denda_terlambat: toNum(raw.denda_terlambat),
    denda_terlambat_override: Boolean(raw.denda_terlambat_override),

    bonus_penjualan: toNum(raw.bonus_penjualan),
    insentif_sales: toNum(raw.insentif_sales),
    point_delivery_pct: toNum(raw.point_delivery_pct),
    point_delivery_rp: pointRp,

    potongan_kasbon: toNum(raw.potongan_kasbon),
    potongan_st_sp_cicilan: stSp,
    potongan_denda_returan: returan,
    potongan_pph21: toNum(raw.potongan_pph21),
    potongan_bpjs: bpjs,

    subsidi_pulsa: toNum(raw.subsidi_pulsa),
    insentif_aice: toNum(raw.insentif_aice),
    insentif_luck_milk: toNum(raw.insentif_luck_milk),
  };
}

function toUpsertPayload(row: PayrollRow, overrideStatus?: string) {
  const status = overrideStatus ?? row.status_persetujuan ?? "draft";
  return {
    periode_gaji: row.periode_gaji,
    nik: row.nik,
    nama_karyawan: row.nama_karyawan,
    jabatan: row.jabatan,
    entitas: row.entitas,
    lini_bisnis: row.lini_bisnis,
    status_persetujuan: status,
    hari_terkunci:
      overrideStatus === "MENUNGGU_HEAD_HRD" ? true : row.hari_terkunci,

    hari_hadir_input: row.hari_hadir_input,
    hari_hadir_final:
      row.hari_hadir_input !== null
        ? row.hari_hadir_input
        : row.hari_hadir_final,
    total_uang_harian: toNum(row.total_uang_harian),
    uang_harian: toNum(row.total_uang_harian),

    tunjangan_jabatan: toNum(row.tunjangan_jabatan),
    tunjangan_lainnya: toNum(row.tunjangan_lainnya),
    bonus_kerajinan_subsidi_motor: toNum(row.bonus_kerajinan_subsidi_motor),

    gaji_pokok: toNum(row.gaji_pokok),
    gaji_pokok_override: Boolean(row.gaji_pokok_override),
    denda_terlambat: toNum(row.denda_terlambat),
    denda_terlambat_override: Boolean(row.denda_terlambat_override),

    bonus_penjualan: toNum(row.bonus_penjualan),
    insentif_sales: toNum(row.insentif_sales),
    point_delivery_pct: toNum(row.point_delivery_pct),
    point_delivery_rp: toNum(row.point_delivery_rp),
    point_delivery: toNum(row.point_delivery_rp),

    potongan_kasbon: toNum(row.potongan_kasbon),
    potongan_st_sp_cicilan: toNum(row.potongan_st_sp_cicilan),
    st_sp_faktur: toNum(row.potongan_st_sp_cicilan),

    potongan_denda_returan: toNum(row.potongan_denda_returan),
    denda_retur: toNum(row.potongan_denda_returan),

    potongan_pph21: toNum(row.potongan_pph21),

    potongan_bpjs: toNum(row.potongan_bpjs),
    premi_bpjs: toNum(row.potongan_bpjs),

    subsidi_pulsa: toNum(row.subsidi_pulsa),
    insentif_aice: toNum(row.insentif_aice),
    insentif_luck_milk: toNum(row.insentif_luck_milk),

    gaji_bersih: calcNetSalary(row),
    updated_at: new Date().toISOString(),
  };
}

function isRowEditable(row: PayrollRow, isHrdStaff: boolean): boolean {
  if (!isHrdStaff) return false;
  if (row.hari_terkunci) return false;
  const st = (row.status_persetujuan || "draft").toUpperCase();
  return st !== "MENUNGGU_HEAD_HRD" && st !== "DISETUJUI";
}

function csvEscape(value: unknown): string {
  const s = String(value ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function SalaryInputView(props: SalaryInputViewProps) {
  const effectiveRole = (
    props.roleOverride ||
    props.role ||
    props.userRole ||
    props.actorRole ||
    "HRD_STAFF"
  ).toUpperCase();

  const isHeadHrd = effectiveRole === "HEAD";
  // "Boleh mengisi": Staff HRD dan Head HRD.
  const isHrdStaff = isHeadHrd || effectiveRole === "STAFF";

  const [period, setPeriod] = useState(props.periodeAwal || props.defaultPeriod || "2026-12");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<PayrollRow[]>([]);
  const [originalByNik, setOriginalByNik] = useState<
    Record<string, PayrollRow>
  >({});
  const [dirtyNiks, setDirtyNiks] = useState<Set<string>>(new Set());
  const [selectedNiks, setSelectedNiks] = useState<Set<string>>(new Set());
  const [activeNik, setActiveNik] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      let query = supabase
        .from("hris_payroll_components")
        .select("*")
        .eq("periode_gaji", period)
        .order("nik", { ascending: true });

      if (props.entityFilter && props.entityFilter !== "ALL") {
        query = query.eq("entitas", props.entityFilter);
      }

      const { data, error } = await query;
      if (error) throw error;

      const normalized = (data || []).map((r: any) => normalizeRow(r));
      const origMap: Record<string, PayrollRow> = {};
      normalized.forEach((r) => {
        origMap[r.nik] = r;
      });

      setRows(normalized);
      setOriginalByNik(origMap);
      setDirtyNiks(new Set());
      setSelectedNiks(new Set());
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err?.message || "Gagal memuat data payroll.",
      });
    } finally {
      setLoading(false);
    }
  }, [period, props.entityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.nik.toLowerCase().includes(q) ||
        r.nama_karyawan.toLowerCase().includes(q) ||
        (r.jabatan || "").toLowerCase().includes(q)
    );
  }, [rows, search]);

  const activeRow = useMemo(
    () => rows.find((r) => r.nik === activeNik) || null,
    [rows, activeNik]
  );

  const updateRowField = useCallback(
    <K extends keyof PayrollRow>(
      nik: string,
      field: K,
      value: PayrollRow[K],
      overrideFlag?: "gaji_pokok_override" | "denda_terlambat_override"
    ) => {
      setRows((prev) =>
        prev.map((row) => {
          if (row.nik !== nik) return row;
          if (!isRowEditable(row, isHrdStaff)) return row;
          const next: PayrollRow = { ...row, [field]: value };
          if (overrideFlag) next[overrideFlag] = true;
          return next;
        })
      );
      setDirtyNiks((prev) => {
        const next = new Set(prev);
        next.add(nik);
        return next;
      });
    },
    [isHrdStaff]
  );

  const toggleSelectAll = () => {
    if (selectedNiks.size === filteredRows.length) {
      setSelectedNiks(new Set());
    } else {
      setSelectedNiks(new Set(filteredRows.map((r) => r.nik)));
    }
  };

  const toggleSelectOne = (nik: string) => {
    setSelectedNiks((prev) => {
      const next = new Set(prev);
      if (next.has(nik)) next.delete(nik);
      else next.add(nik);
      return next;
    });
  };

  const writeAuditLogs = async (
    action: string,
    targetRows: PayrollRow[],
    overrideStatus?: string
  ) => {
    try {
      const entries = targetRows.map((row) => ({
        periode_gaji: period,
        nik: row.nik,
        nama_karyawan: row.nama_karyawan,
        action,
        actor_role: effectiveRole,
        actor_nik: props.userNik ?? null,
        actor_name: props.userName ?? null,
        before_data: originalByNik[row.nik] ?? null,
        after_data: toUpsertPayload(row, overrideStatus),
        created_at: new Date().toISOString(),
      }));
      if (entries.length > 0) {
        await supabase.from("hris_payroll_audit_logs").insert(entries);
      }
    } catch {
      // Tidak memblokir penyimpanan utama jika kolom audit berbeda
    }
  };

  const handleSave = async () => {
    if (!isHrdStaff || dirtyNiks.size === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      const rowsToSave = rows.filter(
        (r) => dirtyNiks.has(r.nik) && isRowEditable(r, isHrdStaff)
      );
      if (rowsToSave.length === 0) {
        setMessage({
          type: "ok",
          text: "Tidak ada baris editable yang berubah.",
        });
        return;
      }

      const payloads = rowsToSave.map((r) => toUpsertPayload(r));
      const { error } = await supabase
        .from("hris_payroll_components")
        .upsert(payloads, { onConflict: "periode_gaji,nik" });
      if (error) throw error;

      await writeAuditLogs("SAVE_DRAFT", rowsToSave);

      setOriginalByNik((prev) => {
        const next = { ...prev };
        rowsToSave.forEach((r) => {
          next[r.nik] = r;
        });
        return next;
      });
      setDirtyNiks(new Set());
      setMessage({
        type: "ok",
        text: `Berhasil menyimpan ${rowsToSave.length} karyawan.`,
      });
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err?.message || "Gagal menyimpan perubahan.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitToHeadHrd = async () => {
    if (!isHrdStaff) return;
    const baseTargets =
      selectedNiks.size > 0
        ? rows.filter((r) => selectedNiks.has(r.nik))
        : rows.filter((r) => dirtyNiks.has(r.nik) || isRowEditable(r, true));

    const eligible = baseTargets.filter((r) => isRowEditable(r, true));
    if (eligible.length === 0) {
      setMessage({
        type: "err",
        text: "Tidak ada baris draft yang siap diajukan ke Head HRD.",
      });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const payloads = eligible.map((r) =>
        toUpsertPayload(r, "MENUNGGU_HEAD_HRD")
      );
      const { error } = await supabase
        .from("hris_payroll_components")
        .upsert(payloads, { onConflict: "periode_gaji,nik" });
      if (error) throw error;

      await writeAuditLogs("SUBMIT_TO_HEAD_HRD", eligible, "MENUNGGU_HEAD_HRD");
      await loadData();
      setMessage({
        type: "ok",
        text: `${eligible.length} karyawan diajukan ke Head HRD dan dikunci.`,
      });
    } catch (err: any) {
      setMessage({
        type: "err",
        text: err?.message || "Gagal mengajukan ke Head HRD.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (dirtyNiks.size > 0) {
      setMessage({ type: "err", text: "Simpan atau muat ulang perubahan yang ada sebelum import." });
      return;
    }
    try {
      const { changed, errors } = await readPayrollExcel(file, period, rows, (r) =>
        isRowEditable(r, isHrdStaff)
      );
      if (errors.length) {
        setMessage({
          type: "err",
          text: `Import dibatalkan (${errors.length} kesalahan). ${errors.slice(0, 5).join("; ")}`,
        });
        return;
      }
      const byNik = new Map(changed.map((r) => [r.nik, r]));
      setRows((prev) => [
        ...prev.map((r) => byNik.get(r.nik) ?? r),
        ...changed.filter((r) => !prev.some((p) => p.nik === r.nik)),
      ]);
      setDirtyNiks(new Set(byNik.keys()));
      setMessage({
        type: "ok",
        text: `${changed.length} karyawan berubah dari Excel. Periksa, lalu klik Simpan.`,
      });
    } catch {
      setMessage({ type: "err", text: "File tidak bisa dibaca. Pakai template .xlsx." });
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "periode_gaji",
      "nik",
      "nama_karyawan",
      "entitas",
      "jabatan",
      "status_persetujuan",
      "hari_input",
      "hari_final",
      "total_uang_harian",
      "tunjangan_jabatan",
      "tunjangan_lainnya",
      "bonus_kerajinan_subsidi_motor",
      "gaji_pokok",
      "gaji_pokok_override",
      "denda_terlambat",
      "denda_terlambat_override",
      "bonus_penjualan",
      "insentif_sales",
      "point_delivery_pct",
      "point_delivery_rp",
      "potongan_kasbon",
      "potongan_st_sp_cicilan",
      "potongan_denda_returan",
      "potongan_pph21",
      "potongan_bpjs",
      "total_tambahan",
      "total_potongan",
      "gaji_bersih",
    ];

    const lines = [headers.join(",")];
    filteredRows.forEach((r) => {
      lines.push(
        [
          r.periode_gaji,
          r.nik,
          r.nama_karyawan,
          r.entitas ?? "",
          r.jabatan ?? "",
          r.status_persetujuan ?? "draft",
          r.hari_hadir_input ?? "",
          r.hari_hadir_final ?? 26,
          r.total_uang_harian,
          r.tunjangan_jabatan,
          r.tunjangan_lainnya,
          r.bonus_kerajinan_subsidi_motor,
          r.gaji_pokok,
          r.gaji_pokok_override,
          r.denda_terlambat,
          r.denda_terlambat_override,
          r.bonus_penjualan,
          r.insentif_sales,
          r.point_delivery_pct,
          r.point_delivery_rp,
          r.potongan_kasbon,
          r.potongan_st_sp_cicilan,
          r.potongan_denda_returan,
          r.potongan_pph21,
          r.potongan_bpjs,
          calcGrossAdd(r),
          calcDeductions(r),
          calcNetSalary(r),
        ]
          .map(csvEscape)
          .join(",")
      );
    });

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll-input-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Input gaji</h2>
          <p className="text-xs text-slate-500">
            {isHrdStaff
              ? "Mode HRD: isi manual atau import Excel, lalu Simpan."
              : "Mode Pantau (Read-only): hanya dapat melihat data."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            placeholder="YYYY-MM"
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md w-28"
          />
          <button
            onClick={loadData}
            disabled={loading}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
          >
            {loading ? "Memuat..." : "Muat"}
          </button>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NIK / nama"
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md w-52"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isHrdStaff && (
          <>
            <button
              onClick={handleSave}
              disabled={saving || dirtyNiks.size === 0}
              className="px-3 py-1.5 text-sm rounded-md bg-blue-600 text-white disabled:opacity-40"
            >
              Simpan ({dirtyNiks.size})
            </button>
            <label className="px-3 py-1.5 text-sm rounded-md bg-[#0B1F3A] text-white cursor-pointer">
              Import Excel
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImport} />
            </label>
            <button
              onClick={() => downloadTemplate(period, rows)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Unduh template
            </button>
            {!isHeadHrd && (
            <button
              onClick={handleSubmitToHeadHrd}
              disabled={saving}
              className="px-3 py-1.5 text-sm rounded-md bg-emerald-600 text-white disabled:opacity-40"
            >
              Ajukan ke Head HRD
            </button>
            )}
          </>
        )}
        <button
          onClick={handleExportCsv}
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
        >
          Ekspor CSV
        </button>
        {props.onPrintPayslips && (
          <>
            <button
              onClick={() =>
                props.onPrintPayslips!(2, period, Array.from(selectedNiks))
              }
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cetak 2 per A4
            </button>
            <button
              onClick={() =>
                props.onPrintPayslips!(4, period, Array.from(selectedNiks))
              }
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cetak 4 per A4
            </button>
          </>
        )}
      </div>

      {message && (
        <div
          className={`px-3 py-2 text-sm rounded-md ${
            message.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="text-xs text-slate-500">
        {filteredRows.length} karyawan, {selectedNiks.size} dipilih.
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-700 text-xs">
            <tr>
              <th className="p-2 text-left">
                <input
                  type="checkbox"
                  checked={
                    filteredRows.length > 0 &&
                    selectedNiks.size === filteredRows.length
                  }
                  onChange={toggleSelectAll}
                />
              </th>
              <th className="p-2 text-left">NIK</th>
              <th className="p-2 text-left">Nama</th>
              <th className="p-2 text-left whitespace-nowrap">Hari input</th>
              <th className="p-2 text-right whitespace-nowrap">Gaji pokok</th>
              <th className="p-2 text-right whitespace-nowrap">
                Denda terlambat
              </th>
              <th className="p-2 text-right whitespace-nowrap">Tambahan</th>
              <th className="p-2 text-right whitespace-nowrap">Potongan</th>
              <th className="p-2 text-right whitespace-nowrap">Gaji bersih</th>
              <th className="p-2 text-left">Status</th>
              <th className="p-2 text-center">Rincian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRows.map((row) => {
              const editable = isRowEditable(row, isHrdStaff);
              const dirty = dirtyNiks.has(row.nik);
              return (
                <tr
                  key={row.nik}
                  className={dirty ? "bg-amber-50/40" : "hover:bg-slate-50/60"}
                >
                  <td className="p-2">
                    <input
                      type="checkbox"
                      checked={selectedNiks.has(row.nik)}
                      onChange={() => toggleSelectOne(row.nik)}
                    />
                  </td>
                  <td className="p-2 font-mono text-xs">{row.nik}</td>
                  <td className="p-2 font-medium text-slate-900">
                    {row.nama_karyawan}
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min={0}
                      max={31}
                      disabled={!editable}
                      value={row.hari_hadir_input ?? ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateRowField(
                          row.nik,
                          "hari_hadir_input",
                          raw === "" ? null : Number(raw)
                        );
                      }}
                      className="w-16 px-2 py-1 border border-slate-300 rounded text-right disabled:bg-slate-100"
                    />
                  </td>
                  <td className="p-2 text-right">
                    <input
                      type="number"
                      disabled={!editable}
                      value={row.gaji_pokok}
                      onChange={(e) =>
                        updateRowField(
                          row.nik,
                          "gaji_pokok",
                          toNum(e.target.value),
                          "gaji_pokok_override"
                        )
                      }
                      className="w-24 px-2 py-1 border border-slate-300 rounded text-right disabled:bg-slate-100"
                    />
                    {row.gaji_pokok_override && (
                      <div className="text-[10px] text-amber-700">override</div>
                    )}
                  </td>
                  <td className="p-2 text-right">
                    <input
                      type="number"
                      disabled={!editable}
                      value={row.denda_terlambat}
                      onChange={(e) =>
                        updateRowField(
                          row.nik,
                          "denda_terlambat",
                          toNum(e.target.value),
                          "denda_terlambat_override"
                        )
                      }
                      className="w-20 px-2 py-1 border border-slate-300 rounded text-right disabled:bg-slate-100"
                    />
                    {row.denda_terlambat_override && (
                      <div className="text-[10px] text-amber-700">override</div>
                    )}
                  </td>
                  <td className="p-2 text-right text-emerald-700 whitespace-nowrap">
                    {formatRp(calcGrossAdd(row))}
                  </td>
                  <td className="p-2 text-right text-red-700 whitespace-nowrap">
                    {formatRp(calcDeductions(row))}
                  </td>
                  <td className="p-2 text-right font-semibold whitespace-nowrap">
                    {formatRp(calcNetSalary(row))}
                  </td>
                  <td className="p-2 text-xs whitespace-nowrap">
                    {row.status_persetujuan || "draft"}
                  </td>
                  <td className="p-2 text-center whitespace-nowrap">
                    <button
                      onClick={() => setActiveNik(row.nik)}
                      className="px-2 py-1 text-xs border border-slate-300 rounded hover:bg-slate-100"
                    >
                      {editable ? "Edit" : "Lihat"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal Rincian Komponen */}
      {activeRow && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {activeRow.nama_karyawan} ({activeRow.nik})
                </h3>
                <p className="text-xs text-slate-500">
                  {activeRow.jabatan || "-"} · {activeRow.entitas || "-"}
                </p>
              </div>
              <button
                onClick={() => setActiveNik(null)}
                className="text-sm text-slate-500 hover:text-slate-800"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase text-emerald-700">
                  Tambahan & Tunjangan
                </h4>
                <FieldNumber
                  label="Bonus penjualan (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.bonus_penjualan}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "bonus_penjualan", v)
                  }
                />
                <FieldNumber
                  label="Insentif sales (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.insentif_sales}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "insentif_sales", v)
                  }
                />
                <FieldNumber
                  label="Persentase point delivery (%)"
                  step="0.01"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.point_delivery_pct}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "point_delivery_pct", v)
                  }
                />
                <FieldNumber
                  label="Rupiah point delivery (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.point_delivery_rp}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "point_delivery_rp", v)
                  }
                />
                <FieldNumber
                  label="Tunjangan jabatan (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.tunjangan_jabatan}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "tunjangan_jabatan", v)
                  }
                />
                <FieldNumber
                  label="Tunjangan lainnya (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.tunjangan_lainnya}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "tunjangan_lainnya", v)
                  }
                />
                <FieldNumber
                  label="Tunjangan / bonus kerajinan (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.bonus_kerajinan_subsidi_motor}
                  onChange={(v) =>
                    updateRowField(
                      activeRow.nik,
                      "bonus_kerajinan_subsidi_motor",
                      v
                    )
                  }
                />
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase text-red-700">
                  Potongan Manual (Staff HRD)
                </h4>
                <FieldNumber
                  label="Pinjaman / kasbon (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.potongan_kasbon}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "potongan_kasbon", v)
                  }
                />
                <FieldNumber
                  label="ST / SP / Cicilan (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.potongan_st_sp_cicilan}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "potongan_st_sp_cicilan", v)
                  }
                />
                <FieldNumber
                  label="Denda returan (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.potongan_denda_returan}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "potongan_denda_returan", v)
                  }
                />
                <FieldNumber
                  label="PPh Pasal 21 (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.potongan_pph21}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "potongan_pph21", v)
                  }
                />
                <FieldNumber
                  label="Premi BPJS (Rp)"
                  disabled={!isRowEditable(activeRow, isHrdStaff)}
                  value={activeRow.potongan_bpjs}
                  onChange={(v) =>
                    updateRowField(activeRow.nik, "potongan_bpjs", v)
                  }
                />
              </div>
            </div>

            <div className="border-t pt-3 flex items-center justify-between">
              <div className="text-sm">
                Gaji bersih:{" "}
                <span className="font-semibold">
                  {formatRp(calcNetSalary(activeRow))}
                </span>
              </div>
              <button
                onClick={() => setActiveNik(null)}
                className="px-4 py-1.5 text-sm rounded-md bg-slate-900 text-white"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FieldNumber({
  label,
  value,
  disabled,
  step = "1",
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  step?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-xs text-slate-600 space-y-1">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(toNum(e.target.value))}
        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md text-right disabled:bg-slate-100"
      />
    </label>
  );
}

export default SalaryInputView;
