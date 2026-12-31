import * as XLSX from 'xlsx';
import type { PayrollRow } from '../components/SalaryInputView';

const MONEY = [
  'gaji_pokok', 'tunjangan_jabatan', 'tunjangan_lainnya', 'total_uang_harian',
  'bonus_kerajinan_subsidi_motor', 'subsidi_pulsa', 'insentif_aice', 'insentif_luck_milk',
  'bonus_penjualan', 'point_delivery_rp', 'denda_terlambat', 'potongan_kasbon',
  'potongan_st_sp_cicilan', 'potongan_denda_returan', 'potongan_pph21', 'potongan_bpjs',
] as const;
const INFO = ['nama_karyawan', 'jabatan', 'entitas', 'lini_bisnis'] as const;

export function downloadTemplate(period: string, rows: PayrollRow[]) {
  const header = ['periode_gaji', 'nik', ...INFO, ...MONEY, 'hari_hadir_input'];
  const data = rows.map((r) =>
    header.map((k) => (k === 'periode_gaji' ? period : (r as unknown as Record<string, unknown>)[k] ?? ''))
  );
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([header, ...data]), 'Gaji');
  XLSX.writeFile(book, `template-gaji-${period}.xlsx`);
}

/** Sel kosong tidak mengubah apa pun. Jika ada satu kesalahan, tidak ada baris yang dipakai. */
export async function readPayrollExcel(
  file: File,
  period: string,
  current: PayrollRow[],
  canEdit: (r: PayrollRow) => boolean
): Promise<{ changed: PayrollRow[]; errors: string[] }> {
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const lines = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], { defval: '' });
  const byNik = new Map(current.map((r) => [r.nik, r]));
  const seen = new Set<string>();
  const changed: PayrollRow[] = [];
  const errors: string[] = [];
  const text = (v: unknown) => String(v ?? '').trim();

  lines.forEach((line, i) => {
    const at = `Baris ${i + 2}`;
    const nik = text(line.nik);
    if (!nik) return errors.push(`${at}: NIK kosong`);
    if (seen.has(nik)) return errors.push(`${at}: NIK ${nik} ganda`);
    seen.add(nik);
    if (text(line.periode_gaji) !== period) return errors.push(`${at}: periode_gaji harus ${period}`);

    const old = byNik.get(nik);
    if (old && !canEdit(old)) return errors.push(`${at}: NIK ${nik} sudah terkunci`);
    if (!old && (!text(line.nama_karyawan) || text(line.gaji_pokok) === ''))
      return errors.push(`${at}: NIK ${nik} belum ada di periode ini, isi nama_karyawan dan gaji_pokok`);

    const next = {
      ...(old ?? {
        periode_gaji: period, nik, nama_karyawan: '', jabatan: null, entitas: null, lini_bisnis: null,
        status_persetujuan: 'draft', hari_terkunci: false, hari_hadir_input: null,
        hari_hadir_absensi: null, hari_hadir_final: null, sumber_hari: 'import',
        gaji_pokok_override: false, denda_terlambat_override: false,
        insentif_sales: 0, point_delivery_pct: 0,
        ...Object.fromEntries(MONEY.map((k) => [k, 0])),
      }),
    } as unknown as Record<string, unknown>;

    let touched = !old;
    for (const k of INFO) {
      if (!old && text(line[k])) next[k] = text(line[k]);
    }
    for (const k of [...MONEY, 'hari_hadir_input'] as const) {
      if (text(line[k]) === '') continue;
      const n = line[k];
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0)
        return errors.push(`${at}: ${k} harus angka (bukan teks, tidak minus)`);
      if (k === 'hari_hadir_input' && n > 31) return errors.push(`${at}: hari_hadir_input maksimal 31`);
      if (next[k] !== n) {
        next[k] = n;
        touched = true;
        if (k === 'gaji_pokok') next.gaji_pokok_override = true;
        if (k === 'denda_terlambat') next.denda_terlambat_override = true;
        if (k === 'insentif_aice' || k === 'insentif_luck_milk')
          next.insentif_sales = Number(next.insentif_aice || 0) + Number(next.insentif_luck_milk || 0);
      }
    }
    if (touched) changed.push(next as unknown as PayrollRow);
  });

  return errors.length ? { changed: [], errors } : { changed, errors };
}
