import { supabase } from '../lib/supabaseClient';
import { AttendanceRecord, CompanyId, TradeChannel } from '../types/hris';

export const ATTENDANCE_TABLE = 'attendance_records';
export const ATTENDANCE_TABLE_LABEL = `public.${ATTENDANCE_TABLE}`;
export const ATTENDANCE_SELFIE_BUCKET = 'attendance-selfies';

export const MAX_SELFIE_WIDTH_PX = 800;
export const DEFAULT_SELFIE_JPEG_QUALITY = 0.65;
export const MAX_SELFIE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB batas aman sebelum upload
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 menit

const VALID_VERIFICATION_STATUSES: ReadonlySet<AttendanceRecord['verificationStatus']> =
  new Set(['Terverifikasi', 'Menunggu Verifikasi', 'Luar Radius']);

const ALLOWED_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const SELECT_COLUMNS = [
  'id',
  'employee_id',
  'employee_name',
  'company_id',
  'position',
  'channel',
  'work_date',
  'clock_in',
  'clock_out',
  'shift_start',
  'late_minutes',
  'penalty_amount',
  'latitude',
  'longitude',
  'distance_meters',
  'location_label',
  'selfie_url',
  'verification_status',
].join(', ');

export interface CompressSelfieOptions {
  maxWidth?: number;
  quality?: number;
}

export interface UploadSelfieOptions {
  bucket?: string;
  date?: string; // YYYY-MM-DD (default: tanggal hari ini WIB)
}

export interface UploadSelfieResult {
  path: string;
  bucket: string;
  sizeBytes: number;
}

export interface CreateAttendanceRecordPayload {
  employeeId: string;
  employeeName: string;
  companyId: CompanyId;
  position: string;
  channel: TradeChannel;
  workDate?: string; // YYYY-MM-DD (kolom public.attendance_records.work_date)
  date?: string; // Alias kompatibilitas untuk workDate
  clockIn: string; // HH:mm
  clockOut?: string | null;
  shiftStart?: string;
  lateMinutes: number;
  penaltyAmount: number;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  locationLabel: string;
  selfieUrl: string; // Wajib berupa storage path / URL (bukan data:image/... base64)
  verificationStatus: AttendanceRecord['verificationStatus'];
}

export interface AttendanceFetchFilters {
  employeeId?: string;
  companyId?: CompanyId;
  channel?: TradeChannel;
  workDate?: string;
  date?: string; // Alias kompatibilitas untuk workDate
  dateFrom?: string;
  dateTo?: string;
  verificationStatus?: AttendanceRecord['verificationStatus'];
  limit?: number;
}

export interface AttendanceFetchResult {
  tableName: string;
  rowCount: number;
  totalTableCount: number | null;
  records: AttendanceRecord[];
  errorMessage: string | null;
  errorCode: string | null;
  errorDetails: string | null;
  fetchedAt: string;
}

export interface SignedUrlOptions {
  bucket?: string;
  expiresInSeconds?: number;
}

function formatWibTimestamp(date: Date): string {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)} WIB`;
}

function getTodayWibDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizePathSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.\.+/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function generateUniqueFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isSafeStoragePath(path: string): boolean {
  if (!path || path.length > 512) return false;
  if (path.includes('..') || path.includes('\\')) return false;
  if (/^\s*(data:|javascript:|vbscript:)/i.test(path)) return false;
  return true;
}

function isSafeDirectUrl(raw: string): boolean {
  if (raw.startsWith('/')) return !raw.startsWith('//');
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizeVerificationStatus(raw: unknown): AttendanceRecord['verificationStatus'] {
  const value = String(raw ?? '').trim();
  if (VALID_VERIFICATION_STATUSES.has(value as AttendanceRecord['verificationStatus'])) {
    return value as AttendanceRecord['verificationStatus'];
  }
  return 'Menunggu Verifikasi';
}

function normalizeRow(row: Record<string, unknown>): AttendanceRecord {
  const rawCompany = String(row.company_id ?? 'HOLDING').trim().toUpperCase();
  const validCompanies: ReadonlySet<CompanyId> = new Set([
    'HOLDING',
    'AJM',
    'AML',
    'KJN',
    'AOZORA',
  ]);
  const companyId: CompanyId = validCompanies.has(rawCompany as CompanyId)
    ? (rawCompany as CompanyId)
    : 'HOLDING';

  const rawChannel = String(row.channel ?? 'GT').trim();
  const validChannels: ReadonlySet<TradeChannel> = new Set([
    'HO',
    'GT',
    'MT',
    'Logistik',
    'Luck Milk',
  ]);
  const channel: TradeChannel = validChannels.has(rawChannel as TradeChannel)
    ? (rawChannel as TradeChannel)
    : 'GT';

  return {
    id: String(row.id ?? ''),
    employeeId: String(row.employee_id ?? ''),
    employeeName: String(row.employee_name ?? ''),
    companyId,
    position: String(row.position ?? ''),
    channel,
    date: row.work_date == null ? '' : String(row.work_date).trim(),
    clockIn: String(row.clock_in ?? ''),
    clockOut: row.clock_out ? String(row.clock_out) : null,
    shiftStart: String(row.shift_start ?? '08:00'),
    lateMinutes: Math.max(0, Math.round(toFiniteNumber(row.late_minutes))),
    penaltyAmount: Math.max(0, toFiniteNumber(row.penalty_amount)),
    latitude: toFiniteNumber(row.latitude),
    longitude: toFiniteNumber(row.longitude),
    distanceMeters: Math.max(0, Math.round(toFiniteNumber(row.distance_meters))),
    locationLabel: String(row.location_label ?? ''),
    selfieUrl: String(row.selfie_url ?? ''),
    verificationStatus: normalizeVerificationStatus(row.verification_status),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat sumber gambar swafoto untuk kompresi.'));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengompres swafoto ke format Blob JPEG.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * 1. Kompresi swafoto di sisi klien dari HTMLCanvasElement atau data URL/URL gambar
 * menjadi Blob JPEG (lebar maks 800px, kualitas default 0.65).
 */
export async function compressSelfieToJpegBlob(
  source: HTMLCanvasElement | string,
  options: CompressSelfieOptions = {}
): Promise<Blob> {
  const maxWidth = Math.max(120, Math.min(2000, Math.round(options.maxWidth ?? MAX_SELFIE_WIDTH_PX)));
  const quality = Math.max(0.1, Math.min(1, options.quality ?? DEFAULT_SELFIE_JPEG_QUALITY));

  let srcWidth = 0;
  let srcHeight = 0;
  let drawSource: CanvasImageSource;

  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) {
      throw new Error('Sumber gambar swafoto kosong.');
    }
    const img = await loadImageElement(trimmed);
    srcWidth = img.naturalWidth || img.width;
    srcHeight = img.naturalHeight || img.height;
    drawSource = img;
  } else {
    srcWidth = source.width;
    srcHeight = source.height;
    drawSource = source;
  }

  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Dimensi gambar swafoto tidak valid.');
  }

  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = targetWidth;
  outputCanvas.height = targetHeight;

  const ctx = outputCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Context canvas 2D tidak tersedia di browser.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

  return canvasToJpegBlob(outputCanvas, quality);
}

function getIsoWeekPrefix(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  const dayNum = utc.getUTCDay() || 7; // Senin = 1 .. Minggu = 7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getWibCompactTimestamp(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}${get('month')}${get('day')}-${hh}${get('minute')}${get('second')}`;
}

/**
 * 2. Upload foto swafoto ke bucket privat Supabase Storage (`attendance-selfies`)
 * menggunakan prefix mingguan (`YYYY-Www/NIK_timestamp.jpg`) agar mudah diunduh
 * 1 ZIP per minggu dan dibersihkan. Mengembalikan `path` file (bukan string base64).
 */
export async function uploadAttendanceSelfie(
  fileOrBlob: Blob | File,
  employeeKey: string,
  options: UploadSelfieOptions = {}
): Promise<UploadSelfieResult> {
  if (!(fileOrBlob instanceof Blob) || fileOrBlob.size === 0) {
    throw new Error('File atau Blob swafoto tidak valid atau kosong.');
  }

  if (fileOrBlob.size > MAX_SELFIE_UPLOAD_BYTES) {
    throw new Error('Ukuran swafoto melebihi batas maksimal 5 MB setelah kompresi.');
  }

  const rawMime = (fileOrBlob.type || 'image/jpeg').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(rawMime)) {
    throw new Error(`Format gambar tidak didukung (${rawMime}). Gunakan JPEG, PNG, atau WebP.`);
  }

  const bucket = (options.bucket ?? ATTENDANCE_SELFIE_BUCKET).trim() || ATTENDANCE_SELFIE_BUCKET;
  const dateKey =
    options.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date)
      ? options.date
      : getTodayWibDateKey();
  const weekPrefix = getIsoWeekPrefix(dateKey);
  const safeEmployeeKey = sanitizePathSegment(employeeKey, 'karyawan');
  const stamp = getWibCompactTimestamp();
  const shortNonce = generateUniqueFileId().replace(/-/g, '').slice(0, 4);
  const ext = rawMime === 'image/png' ? 'png' : rawMime === 'image/webp' ? 'webp' : 'jpg';
  const objectPath = `${weekPrefix}/${safeEmployeeKey}_${stamp}-${shortNonce}.${ext}`;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(objectPath, fileOrBlob, {
      contentType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || 'Gagal mengunggah foto swafoto ke Supabase Storage.');
  }

  return {
    path: data?.path || objectPath,
    bucket,
    sizeBytes: fileOrBlob.size,
  };
}

/**
 * 3. Insert baris baru ke `public.attendance_records` dengan `selfie_url` berisi path/URL file.
 * Menolak string base64 `data:` agar database tetap ringan dan aman.
 */
export async function createAttendanceRecord(
  payload: CreateAttendanceRecordPayload
): Promise<AttendanceRecord> {
  const employeeId = payload.employeeId.trim();
  const employeeName = payload.employeeName.trim();
  const workDate = String(payload.workDate ?? payload.date ?? '').trim();
  const clockIn = payload.clockIn.trim();
  const locationLabel = payload.locationLabel.trim();
  const selfieUrl = payload.selfieUrl.trim();

  if (!employeeId) throw new Error('employeeId wajib diisi.');
  if (!employeeName) throw new Error('employeeName wajib diisi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
    throw new Error('Format tanggal absensi (work_date) tidak valid (gunakan YYYY-MM-DD).');
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(clockIn)) {
    throw new Error('Format jam masuk tidak valid (gunakan HH:mm).');
  }
  if (!locationLabel) throw new Error('Lokasi kunjungan wajib diisi.');
  if (!selfieUrl) throw new Error('Path atau URL swafoto wajib diisi.');
  if (/^\s*data:/i.test(selfieUrl)) {
    throw new Error(
      'selfie_url tidak boleh berisi string base64. Unggah foto ke Storage terlebih dahulu lalu simpan path file-nya.'
    );
  }
  if (!isSafeStoragePath(selfieUrl)) {
    throw new Error('Path/URL swafoto mengandung karakter atau skema yang tidak valid.');
  }
  if (!VALID_VERIFICATION_STATUSES.has(payload.verificationStatus)) {
    throw new Error('Status verifikasi absensi tidak valid.');
  }

  const rowPayload = {
    employee_id: employeeId,
    employee_name: employeeName,
    company_id: payload.companyId,
    position: payload.position.trim() || '-',
    channel: payload.channel,
    work_date: workDate,
    clock_in: clockIn,
    clock_out: payload.clockOut ? payload.clockOut.trim() : null,
    shift_start: (payload.shiftStart ?? '08:00').trim() || '08:00',
    late_minutes: Math.max(0, Math.round(toFiniteNumber(payload.lateMinutes))),
    penalty_amount: Math.max(0, toFiniteNumber(payload.penaltyAmount)),
    latitude: toFiniteNumber(payload.latitude),
    longitude: toFiniteNumber(payload.longitude),
    distance_meters: Math.max(0, Math.round(toFiniteNumber(payload.distanceMeters))),
    location_label: locationLabel,
    selfie_url: selfieUrl,
    verification_status: payload.verificationStatus,
  };

  const { data, error } = await supabase
    .from(ATTENDANCE_TABLE)
    .insert([rowPayload])
    .select(SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan catatan absensi ke public.attendance_records.');
  }

  return normalizeRow(data as unknown as Record<string, unknown>);
}

/**
 * 4a. Membaca catatan absensi langsung dari `public.attendance_records` dengan filter opsional.
 * Tidak pernah jatuh diam-diam ke data dummy bila kosong atau gagal.
 */
export async function fetchAttendanceRecords(
  filters: AttendanceFetchFilters = {}
): Promise<AttendanceFetchResult> {
  const fetchedAt = formatWibTimestamp(new Date());

  try {
    let query = supabase
      .from(ATTENDANCE_TABLE)
      .select(SELECT_COLUMNS, { count: 'exact' })
      .order('work_date', { ascending: false })
      .order('clock_in', { ascending: false });

    if (filters.employeeId?.trim()) {
      query = query.eq('employee_id', filters.employeeId.trim());
    }
    if (filters.companyId) {
      query = query.eq('company_id', filters.companyId);
    }
    if (filters.channel) {
      query = query.eq('channel', filters.channel);
    }
    const targetWorkDate = (filters.workDate ?? filters.date ?? '').trim();
    if (targetWorkDate && /^\d{4}-\d{2}-\d{2}$/.test(targetWorkDate)) {
      query = query.eq('work_date', targetWorkDate);
    }
    if (filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
      query = query.gte('work_date', filters.dateFrom);
    }
    if (filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
      query = query.lte('work_date', filters.dateTo);
    }
    if (filters.verificationStatus && VALID_VERIFICATION_STATUSES.has(filters.verificationStatus)) {
      query = query.eq('verification_status', filters.verificationStatus);
    }
    if (typeof filters.limit === 'number' && Number.isFinite(filters.limit) && filters.limit > 0) {
      query = query.limit(Math.min(1000, Math.round(filters.limit)));
    }

    const { data, error, count } = await query;

    if (error) {
      const detailParts = [error.details, error.hint]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' | ');

      return {
        tableName: ATTENDANCE_TABLE_LABEL,
        rowCount: 0,
        totalTableCount: null,
        records: [],
        errorMessage: error.message || 'Query absensi mengembalikan error tanpa pesan.',
        errorCode: error.code || null,
        errorDetails: detailParts || null,
        fetchedAt,
      };
    }

    const rows = Array.isArray(data)
      ? (data as unknown as Record<string, unknown>[]).map(normalizeRow)
      : [];

    return {
      tableName: ATTENDANCE_TABLE_LABEL,
      rowCount: rows.length,
      totalTableCount: typeof count === 'number' ? count : rows.length,
      records: rows,
      errorMessage: null,
      errorCode: null,
      errorDetails: null,
      fetchedAt,
    };
  } catch (err) {
    return {
      tableName: ATTENDANCE_TABLE_LABEL,
      rowCount: 0,
      totalTableCount: null,
      records: [],
      errorMessage:
        err instanceof Error
          ? err.message
          : String(err || 'Terjadi kegagalan jaringan saat membaca public.attendance_records.'),
      errorCode: null,
      errorDetails: null,
      fetchedAt,
    };
  }
}

/**
 * 4b. Memperbarui status verifikasi baris absensi pada `public.attendance_records`.
 */
export async function updateAttendanceVerification(
  id: string | number,
  status: AttendanceRecord['verificationStatus']
): Promise<AttendanceRecord> {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) {
    throw new Error('ID catatan absensi tidak valid.');
  }
  if (!VALID_VERIFICATION_STATUSES.has(status)) {
    throw new Error('Status verifikasi tidak valid.');
  }

  const { data, error } = await supabase
    .from(ATTENDANCE_TABLE)
    .update({ verification_status: status })
    .eq('id', id)
    .select(SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status verifikasi absensi.');
  }

  return normalizeRow(data as unknown as Record<string, unknown>);
}

/**
 * 5. Menghasilkan signed URL sementara (default 5 menit) untuk pratinjau swafoto
 * dari bucket privat Supabase Storage.
 */
export async function getSelfieSignedUrl(
  path: string,
  options: SignedUrlOptions = {}
): Promise<string> {
  const trimmed = path.trim();
  if (!trimmed) {
    throw new Error('Path swafoto kosong.');
  }
  if (!isSafeStoragePath(trimmed)) {
    throw new Error('Path swafoto tidak valid.');
  }

  // Jika nilai sudah berupa URL http(s) atau path aset lokal statis, kembalikan setelah validasi
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    if (!isSafeDirectUrl(trimmed)) {
      throw new Error('URL swafoto tidak aman atau formatnya tidak valid.');
    }
    return trimmed;
  }

  const bucket = (options.bucket ?? ATTENDANCE_SELFIE_BUCKET).trim() || ATTENDANCE_SELFIE_BUCKET;
  const expiresInSeconds = Math.max(
    30,
    Math.min(3600, Math.round(options.expiresInSeconds ?? DEFAULT_SIGNED_URL_TTL_SECONDS))
  );

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(trimmed, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Gagal membuat signed URL pratinjau swafoto.');
  }

  return data.signedUrl;
}
