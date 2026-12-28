import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { COMPANIES, SELFIE_SALES_SAMPLE } from '../data/mockHrisData';
import { AttendanceRecord, CompanyId, Employee, UserRole } from '../types/hris';
import {
  calculateLateMinutes,
  calculateLatePenalty,
  formatRupiah,
} from '../utils/formatters';
import { compressSelfieForUpload } from '../utils/imageCompressor';
import { supabase } from '../lib/supabase';

interface AttendanceGpsViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  attendance: AttendanceRecord[];
  employees: Employee[];
  onAddAttendance: (record: AttendanceRecord) => void;
  onVerifyAttendance: (id: string, status: AttendanceRecord['verificationStatus']) => void;
}

const LEGACY_ATTENDANCE_DATE = '2026-12-17';

const SHIFT_START_MAP: Record<string, string> = {
  PAGI: '08:00',
  SIANG: '13:00',
  MALAM: '21:00',
  SHIFT_1: '07:00',
  SHIFT_2: '15:00',
  SHIFT_3: '23:00',
};

function getTodayIsoDate(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseHhMm(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function getIsoWeekFolder(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function resolveEmployeeShiftStart(emp?: Employee): string {
  const raw =
    (emp as { shift?: string; shiftCode?: string; shiftStart?: string } | undefined)?.shiftStart ??
    (emp as { shift?: string; shiftCode?: string } | undefined)?.shiftCode ??
    (emp as { shift?: string } | undefined)?.shift;

  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim().toUpperCase();
    if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
    if (SHIFT_START_MAP[trimmed]) return SHIFT_START_MAP[trimmed];
  }
  return '08:00';
}

function calculateShiftLateMinutes(clockIn: string, shiftStart: string): number {
  const diff = parseHhMm(clockIn) - parseHhMm(shiftStart);
  if (diff <= 0) return 0;
  return shiftStart === '08:00' ? calculateLateMinutes(clockIn) : diff;
}

function readLocalClockInLock(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

function writeLocalClockInLock(storageKey: string): void {
  try {
    window.localStorage.setItem(storageKey, '1');
  } catch {
    // Abaikan jika storage diblokir browser
  }
}

async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/jpeg' });
}

export const AttendanceGpsView: React.FC<AttendanceGpsViewProps> = ({
  selectedRole,
  selectedCompany,
  attendance,
  employees,
  onAddAttendance,
  onVerifyAttendance,
}) => {
  const todayDate = useMemo(() => getTodayIsoDate(), []);
  const companyMeta = COMPANIES.find((c) => c.id === selectedCompany) ?? COMPANIES[0];
  const activeEmployees = employees.filter((e) => e.status !== 'Vacant');

  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    activeEmployees[0]?.id ?? 'EMP-Z02'
  );
  const effectiveSelectedEmpId = activeEmployees.some((e) => e.id === selectedEmpId)
    ? selectedEmpId
    : activeEmployees[0]?.id ?? '';

  const selectedEmployee = useMemo(
    () => activeEmployees.find((item) => item.id === effectiveSelectedEmpId) ?? activeEmployees[0],
    [activeEmployees, effectiveSelectedEmpId]
  );

  const activeShiftStart = useMemo(
    () => resolveEmployeeShiftStart(selectedEmployee),
    [selectedEmployee]
  );

  const lockStorageKey = useMemo(() => {
    const empKey = selectedEmployee?.id ?? 'UNKNOWN';
    return `arata_hris_clockin_${selectedCompany}_${empKey}_${todayDate}`;
  }, [selectedCompany, selectedEmployee?.id, todayDate]);

  const [localLocked, setLocalLocked] = useState<boolean>(() => readLocalClockInLock(lockStorageKey));

  useEffect(() => {
    setLocalLocked(readLocalClockInLock(lockStorageKey));
  }, [lockStorageKey]);

  const alreadyClockedIn = useMemo(() => {
    if (localLocked) return true;
    const empId = selectedEmployee?.id;
    const empName = selectedEmployee?.name?.trim().toLowerCase();
    if (!empId && !empName) return false;

    return attendance.some((rec) => {
      const sameDate = rec.date === todayDate || rec.date === LEGACY_ATTENDANCE_DATE;
      if (!sameDate || !rec.clockIn) return false;
      const sameEmp =
        (empId && rec.employeeId === empId) ||
        (empName && rec.employeeName?.trim().toLowerCase() === empName);
      return Boolean(sameEmp);
    });
  }, [attendance, localLocked, selectedEmployee?.id, selectedEmployee?.name, todayDate]);

  const [simulatedClockIn, setSimulatedClockIn] = useState<string>('08:15');
  const [locationLabel, setLocationLabel] = useState<string>(
    `Titik Kunjungan Lapangan ${companyMeta.shortName}`
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number; distance: number }>({
    lat: companyMeta.lat,
    lng: companyMeta.lng,
    distance: 32,
  });
  const [capturedPhoto, setCapturedPhoto] = useState<string>(SELFIE_SALES_SAMPLE);
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cameraNote, setCameraNote] = useState<string>('');
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LATE' | 'ON_TIME'>('ALL');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isExecutiveRestricted =
    selectedRole === 'GM/Direksi' ||
    selectedRole === 'Finance' ||
    selectedRole === 'CFO';

  const canVerify =
    selectedRole === 'HRD Staff' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'Supervisor';

  const previewLateMinutes = calculateShiftLateMinutes(simulatedClockIn, activeShiftStart);
  const previewPenalty = calculateLatePenalty(previewLateMinutes);

  const handleGetRealGps = () => {
    if (!navigator.geolocation) {
      setCoords({
        lat: Number((companyMeta.lat + 0.0004).toFixed(4)),
        lng: Number((companyMeta.lng - 0.0003).toFixed(4)),
        distance: 45,
      });
      setCameraNote('Koordinat lokasi cabang simulasi diterapkan.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
          distance: 18,
        });
        setCameraNote('Lokasi GPS perangkat berhasil diperbarui.');
      },
      () => {
        setCoords({
          lat: Number((companyMeta.lat + 0.0005).toFixed(4)),
          lng: Number((companyMeta.lng + 0.0002).toFixed(4)),
          distance: 38,
        });
        setCameraNote('Koordinat geofence cabang fiktif digunakan.');
      }
    );
  };

  const handleStartCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraActive(true);
      setCameraNote('Kamera aktif. Klik "Ambil Swafoto" untuk merekam foto absen.');
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 80);
    } catch {
      setCameraActive(false);
      setRawPhotoFile(null);
      setCapturedPhoto(SELFIE_SALES_SAMPLE);
      setCameraNote('Menggunakan foto swafoto simulasi lapangan.');
    }
  };

  const handleCaptureSelfie = () => {
    if (videoRef.current && cameraActive) {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, 480, 360);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedPhoto(dataUrl);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              setRawPhotoFile(new File([blob], `selfie-${Date.now()}.jpg`, { type: 'image/jpeg' }));
            }
          },
          'image/jpeg',
          0.85
        );
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      setCameraActive(false);
      setCameraNote('Swafoto berhasil direkam.');
    }
  };

  const uploadCompressedSelfie = async (empId: string): Promise<{ url: string; kb: number | null }> => {
    const sourceFile = rawPhotoFile ?? (await dataUrlToFile(capturedPhoto, `${empId}.jpg`));
    const compressed = await compressSelfieForUpload(sourceFile, {
      maxWidth: 720,
      maxBytes: 140 * 1024,
      initialQuality: 0.72,
      minQuality: 0.4,
    });

    const compressedKb = Math.round(compressed.size / 1024);

    if (!supabase) {
      return { url: capturedPhoto, kb: compressedKb };
    }

    const weekFolder = getIsoWeekFolder(todayDate);
    const ext = compressed.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${weekFolder}/${empId}_masuk_${Date.now()}.${ext}`;

    try {
      const { error } = await supabase.storage
        .from('attendance-selfies')
        .upload(path, compressed, {
          contentType: compressed.type || 'image/jpeg',
          upsert: false,
          cacheControl: '3600',
        });

      if (!error) {
        const { data: signed } = await supabase.storage
          .from('attendance-selfies')
          .createSignedUrl(path, 60 * 60 * 24);
        const { data: pub } = supabase.storage
          .from('attendance-selfies')
          .getPublicUrl(path);
        return {
          url: signed?.signedUrl || pub?.publicUrl || capturedPhoto,
          kb: compressedKb,
        };
      }
    } catch {
      // Fallback ke preview lokal jika storage belum siap di mode simulasi
    }

    return { url: capturedPhoto, kb: compressedKb };
  };

  const handleSubmitClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alreadyClockedIn || isSubmitting) {
      setCameraNote('Karyawan ini sudah mencatat absen masuk pada tanggal tersebut.');
      return;
    }
    const emp = selectedEmployee;
    if (!emp) return;

    setIsSubmitting(true);
    setLocalLocked(true);
    writeLocalClockInLock(lockStorageKey);

    try {
      const lateMinutes = calculateShiftLateMinutes(simulatedClockIn, activeShiftStart);
      const penaltyAmount = calculateLatePenalty(lateMinutes);
      const outOfRadius = coords.distance > companyMeta.radiusMeters;
      const uploaded = await uploadCompressedSelfie(emp.id);

      const newRecord: AttendanceRecord = {
        id: `ATT-${Date.now().toString().slice(-4)}`,
        employeeId: emp.id,
        employeeName: emp.name,
        companyId: emp.companyId,
        position: emp.position,
        channel: emp.channel,
        date: todayDate,
        clockIn: simulatedClockIn,
        clockOut: null,
        shiftStart: activeShiftStart,
        lateMinutes,
        penaltyAmount,
        latitude: coords.lat,
        longitude: coords.lng,
        distanceMeters: coords.distance,
        locationLabel: locationLabel.trim() || companyMeta.headquarters,
        selfieUrl: uploaded.url,
        verificationStatus: outOfRadius ? 'Luar Radius' : 'Menunggu Verifikasi',
      };

      onAddAttendance(newRecord);
      const sizeText = uploaded.kb ? ` (${uploaded.kb} KB)` : '';
      setCameraNote(
        penaltyAmount > 0
          ? `Absen tercatat (${simulatedClockIn}, shift ${activeShiftStart})${sizeText}. Terlambat ${lateMinutes} menit: potongan Rp5.000 otomatis ditambahkan.`
          : `Absen tercatat (${simulatedClockIn}, shift ${activeShiftStart})${sizeText}. Tepat waktu / dalam toleransi 10 menit.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredRecords = attendance.filter((rec) => {
    if (statusFilter === 'LATE') return rec.lateMinutes > 10;
    if (statusFilter === 'ON_TIME') return rec.lateMinutes <= 10;
    return true;
  });

  const onTimeCount = attendance.filter((a) => a.lateMinutes <= 10).length;
  const lateCount = attendance.filter((a) => a.lateMinutes > 10).length;
  const verifiedCount = attendance.filter((a) => a.verificationStatus === 'Terverifikasi').length;

  return (
    <div className="min-w-0 space-y-6">
      {isExecutiveRestricted ? (
        <section className="rounded-xl border border-slate-200/80 bg-white p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#B59024]">
                <Lock className="h-4 w-4 shrink-0" />
                <span>Pembatasan Privasi Peran {selectedRole} — Swafoto Disembunyikan</span>
              </div>
              <h2 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-bold text-[#0B1F3A]">
                <span>Ringkasan Kepatuhan Absensi Karyawan</span>
                <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  SIMULASI
                </span>
              </h2>
              <p className="mt-1 max-w-2xl text-xs text-slate-500">
                Sesuai kebijakan privasi ARATAJAYA HRIS, peran <strong>{selectedRole}</strong> (GM/Direksi, Finance &amp; CFO) hanya meninjau rekapitulasi ketepatan waktu (Zona Waktu: <strong>Asia/Jakarta</strong>) dan status radius lokasi tanpa menampilkan foto swafoto individu karyawan.
              </p>
            </div>
            <div className="grid shrink-0 grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-center">
                <div className="text-[11px] text-slate-500">Tepat / Toleransi</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700">
                  {onTimeCount}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-center">
                <div className="text-[11px] text-slate-500">Telat &gt;10 mnt</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-rose-700">
                  {lateCount}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-center">
                <div className="text-[11px] text-slate-500">Terverifikasi HRD</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#0B1F3A]">
                  {verifiedCount}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 lg:col-span-7">
            <div className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  Catat Absensi GPS + Swafoto Lapangan
                </h2>
                <span className="max-w-full truncate rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  {companyMeta.shortName} · SIMULASI
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>Zona waktu: <strong className="text-[#0B1F3A]">Asia/Jakarta</strong> ·</span>
                <span>Jam masuk shift <strong className="text-[#0B1F3A]">{activeShiftStart} WIB</strong></span>
                <span>· Denda telat &gt;10 mnt = <strong className="text-[#0B1F3A]">Rp5.000</strong></span>
              </p>
            </div>

            <form onSubmit={handleSubmitClockIn} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Nama Karyawan
                  </label>
                  <select
                    value={effectiveSelectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
                  >
                    {activeEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} — {emp.position}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Jam Clock-In (WIB)
                  </label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      value={simulatedClockIn}
                      onChange={(e) => setSimulatedClockIn(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]"
                    />
                    <button
                      type="button"
                      onClick={() => setSimulatedClockIn('08:05')}
                      className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      08:05
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimulatedClockIn('08:15')}
                      className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      08:15
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Lokasi Kunjungan / Cabang
                  </label>
                  <input
                    type="text"
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Status Radius Lokasi
                  </label>
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="truncate font-mono text-xs tabular-nums text-[#0B1F3A]">
                      Jarak {coords.distance}m (Maks {companyMeta.radiusMeters}m)
                    </span>
                    <button
                      type="button"
                      onClick={handleGetRealGps}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[#0B1F3A] hover:text-[#B59024]"
                    >
                      <Navigation className="h-3 w-3" />
                      <span>Perbarui GPS</span>
                    </button>
                  </div>
                </div>
              </div>

              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-xs ${
                  previewPenalty > 0
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  <Clock className="h-4 w-4 shrink-0" />
                  {previewLateMinutes === 0 && <span>Tepat Waktu (Shift {activeShiftStart} WIB)</span>}
                  {previewLateMinutes > 0 && previewLateMinutes <= 10 && (
                    <span>Telat {previewLateMinutes} menit (Dalam toleransi 10 menit)</span>
                  )}
                  {previewLateMinutes > 10 && (
                    <span>Telat {previewLateMinutes} menit (&gt;10 menit batas toleransi)</span>
                  )}
                </div>
                <div className="font-mono font-bold tabular-nums">
                  Potongan: {formatRupiah(previewPenalty)}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
                >
                  <Camera className="h-4 w-4" />
                  <span>Kamera Swafoto</span>
                </button>
                {cameraActive && (
                  <button
                    type="button"
                    onClick={handleCaptureSelfie}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#c5a02f]"
                  >
                    <span>Ambil Swafoto</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={alreadyClockedIn || isSubmitting}
                  aria-disabled={alreadyClockedIn || isSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <MapPin className="h-4 w-4 text-[#D4AF37]" />
                  <span>
                    {isSubmitting
                      ? 'Mengompres & Mengupload...'
                      : alreadyClockedIn
                      ? 'Absen Masuk Tercatat'
                      : 'Catat Absen Masuk'}
                  </span>
                </button>
              </div>

              {cameraNote && (
                <p className="break-words text-xs font-medium text-[#0B1F3A]">{cameraNote}</p>
              )}
            </form>
          </section>

          <section className="flex min-w-0 flex-col rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Pratinjau Swafoto Lapangan
              </h3>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                {simulatedClockIn} WIB
              </span>
            </div>

            <div className="relative mt-4 min-h-[230px] flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {cameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={capturedPhoto}
                  alt="Bukti swafoto absensi GPS"
                  referrerPolicy="no-referrer"
                  className="h-full max-h-[270px] w-full object-cover"
                />
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071426]/90 via-[#071426]/55 to-transparent p-3.5 text-white">
                <div className="text-xs font-semibold">{locationLabel}</div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#D4AF37]">
                  Radius {coords.distance}m · {simulatedClockIn} WIB
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div>
            <h3 className="text-base font-bold text-[#0B1F3A]">
              Daftar Kehadiran Karyawan
            </h3>
            <p className="text-xs text-slate-500">
              Menampilkan {filteredRecords.length} catatan kehadiran
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'ON_TIME', label: 'Tepat / Toleransi' },
              { id: 'LATE', label: 'Telat >10 mnt' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as 'ALL' | 'LATE' | 'ON_TIME')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="whitespace-nowrap py-3.5 pl-6 pr-4">Karyawan</th>
                <th className="whitespace-nowrap px-4 py-3.5">Area Kunjungan</th>
                <th className="whitespace-nowrap px-4 py-3.5 text-right">Masuk</th>
                <th className="whitespace-nowrap px-4 py-3.5 text-right">Ketepatan</th>
                <th className="whitespace-nowrap px-4 py-3.5 text-right">Potongan</th>
                {!isExecutiveRestricted && <th className="whitespace-nowrap px-4 py-3.5">Swafoto</th>}
                <th className="whitespace-nowrap py-3.5 pl-4 pr-6 text-right">Status Verifikasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/80">
                  <td className="py-4 pl-6 pr-4">
                    <div className="font-semibold text-[#0B1F3A]">{rec.employeeName}</div>
                    <div className="text-xs text-slate-500">
                      {rec.companyId === 'AOZORA'
                        ? `Aozora (${rec.channel === 'MT' ? 'Bisnis MT' : 'Bisnis Luck Milk'})`
                        : rec.companyId}{' '}
                      · {rec.position}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-xs">
                    <div className="font-medium text-[#0B1F3A]">{rec.locationLabel}</div>
                    <div className="tabular-nums text-slate-500">
                      Jarak {rec.distanceMeters}m dari titik cabang
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                    {rec.clockIn}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right text-xs">
                    {rec.lateMinutes > 10 ? (
                      <span className="inline-block rounded-md bg-rose-50 px-2.5 py-1 font-medium tabular-nums text-rose-700">
                        Telat {rec.lateMinutes} mnt
                      </span>
                    ) : rec.lateMinutes > 0 ? (
                      <span className="inline-block rounded-md bg-amber-50 px-2.5 py-1 font-medium tabular-nums text-amber-700">
                        Toleransi ({rec.lateMinutes} mnt)
                      </span>
                    ) : (
                      <span className="inline-block rounded-md bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                        Tepat Waktu
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]">
                    {rec.penaltyAmount > 0 ? (
                      <span className="text-rose-700">-{formatRupiah(rec.penaltyAmount)}</span>
                    ) : (
                      <span className="text-slate-400">Rp0</span>
                    )}
                  </td>
                  {!isExecutiveRestricted && (
                    <td className="whitespace-nowrap px-4 py-4">
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#0B1F3A] hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Lihat Foto</span>
                      </button>
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-4 pl-4 pr-6 text-right text-xs">
                    {rec.verificationStatus === 'Terverifikasi' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terverifikasi
                      </span>
                    ) : canVerify ? (
                      <button
                        type="button"
                        onClick={() => onVerifyAttendance(rec.id, 'Terverifikasi')}
                        className="rounded-md bg-[#0B1F3A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132D52]"
                      >
                        Verifikasi
                      </button>
                    ) : (
                      <span className="inline-block rounded-md bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                        {rec.verificationStatus}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {!isExecutiveRestricted && previewRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/65 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div>
                <h4 className="text-sm font-bold text-[#0B1F3A]">
                  Swafoto Absensi — {previewRecord.employeeName}
                </h4>
                <div className="font-mono text-xs text-slate-500">
                  {previewRecord.date} · Jam {previewRecord.clockIn} WIB
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Tutup pratinjau swafoto"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewRecord.selfieUrl}
              alt={`Swafoto ${previewRecord.employeeName}`}
              referrerPolicy="no-referrer"
              className="h-72 w-full object-cover"
            />
            <div className="space-y-2 p-5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Titik Kunjungan</span>
                <span className="font-semibold text-[#0B1F3A]">
                  {previewRecord.locationLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Jarak Geofence</span>
                <span className="font-mono tabular-nums text-[#0B1F3A]">
                  {previewRecord.distanceMeters} meter
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Potongan Keterlambatan</span>
                <span className="font-mono font-bold tabular-nums text-[#0B1F3A]">
                  {formatRupiah(previewRecord.penaltyAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
