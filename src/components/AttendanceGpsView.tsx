import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RotateCcw,
  X,
} from 'lucide-react';
import { COMPANIES } from '../data/mockHrisData';
import {
  compressSelfieToJpegBlob,
  createAttendanceRecord,
  DEFAULT_SELFIE_JPEG_QUALITY,
  fetchAttendanceRecords,
  getSelfieSignedUrl,
  MAX_SELFIE_WIDTH_PX,
  uploadAttendanceSelfie,
} from '../services/attendanceService';
import { UserProfileRecord } from '../services/userProfileService';
import { AttendanceRecord, CompanyId, Employee, UserRole } from '../types/hris';
import {
  calculateLateMinutes,
  calculateLatePenalty,
  formatRupiah,
} from '../utils/formatters';
import { getRoleAccessPolicy } from '../utils/rbacPolicy';

function getTodayWibDateString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

const CLOCK_IN_LOCK_PREFIX = 'aratajaya_clockin_lock_v1';

function isValidDateString(raw: string | null | undefined): raw is string {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

function normalizeIdentifier(raw: string | null | undefined): string {
  return String(raw ?? '').trim().toLowerCase();
}

function buildClockInLockKey(dateKey: string, identifier: string): string {
  return `${CLOCK_IN_LOCK_PREFIX}:${dateKey}:${normalizeIdentifier(identifier)}`;
}

function removeLocalClockInLock(keys: string[], dateKey: string, candidateIds: ReadonlySet<string>): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of keys) {
      window.localStorage.removeItem(key);
    }
    const prefixForDate = `${CLOCK_IN_LOCK_PREFIX}:${dateKey}:`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const storageKey = window.localStorage.key(i);
      if (!storageKey || !storageKey.startsWith(prefixForDate)) continue;
      const suffix = normalizeIdentifier(storageKey.slice(prefixForDate.length));
      const stripped = suffix.replace(/^sb-/, '');
      if (candidateIds.has(suffix) || (stripped && candidateIds.has(stripped))) {
        toRemove.push(storageKey);
      }
    }
    for (const key of toRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Abaikan jika localStorage diblokir (private mode / quota exceeded)
  }
}

function recordMatchesEmployee(
  rec: AttendanceRecord,
  candidateIds: ReadonlySet<string>,
  selfNameLower: string,
  allowSelfNameMatch: boolean
): boolean {
  const recId = normalizeIdentifier(rec.employeeId);
  if (recId) {
    if (candidateIds.has(recId)) return true;
    const stripped = recId.replace(/^sb-/, '');
    if (stripped && candidateIds.has(stripped)) return true;
  }
  if (allowSelfNameMatch && selfNameLower) {
    const recName = normalizeIdentifier(rec.employeeName);
    if (recName && recName === selfNameLower) return true;
  }
  return false;
}

interface AttendanceGpsViewProps {
  selectedRole: UserRole;
  selectedCompany: CompanyId;
  attendance: AttendanceRecord[];
  employees: Employee[];
  onAddAttendance: (record: AttendanceRecord) => void;
  onVerifyAttendance: (id: string, status: AttendanceRecord['verificationStatus']) => void;
  authenticatedProfile?: UserProfileRecord | null;
}

export const AttendanceGpsView: React.FC<AttendanceGpsViewProps> = ({
  selectedRole,
  selectedCompany,
  attendance,
  employees,
  onAddAttendance,
  onVerifyAttendance,
  authenticatedProfile = null,
}) => {
  const companyMeta = COMPANIES.find((c) => c.id === selectedCompany) ?? COMPANIES[0];
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status !== 'Vacant'),
    [employees]
  );

  const canAccessPayrollAndApproval =
    selectedRole === 'GM' || selectedRole === 'CFO';
  const accessPolicy = useMemo(
    () => getRoleAccessPolicy(selectedRole, canAccessPayrollAndApproval),
    [selectedRole, canAccessPayrollAndApproval]
  );

  const isEmployeeRole = selectedRole === 'Employee';
  const canSelectOtherEmployee = accessPolicy.canSelectOtherEmployeeInAttendance;
  const canViewAllAttendanceRows = accessPolicy.canViewAllAttendanceRows;

  const matchedSelfEmployee = useMemo<Employee | null>(() => {
    if (!authenticatedProfile) return null;
    const myName = (authenticatedProfile.fullName ?? '').trim().toLowerCase();
    const myEmailPrefix = (authenticatedProfile.email ?? '')
      .split('@')[0]
      .trim()
      .toLowerCase();

    return (
      activeEmployees.find((emp) => {
        const empName = (emp.name ?? '').trim().toLowerCase();
        const empId = String(emp.id ?? '').trim().toLowerCase();
        return (
          (myName && empName === myName) ||
          (myEmailPrefix && (empId === myEmailPrefix || empName.includes(myEmailPrefix)))
        );
      }) ?? null
    );
  }, [activeEmployees, authenticatedProfile]);

  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    activeEmployees[0]?.id ?? 'EMP-Z02'
  );
  const effectiveSelectedEmpId = !canSelectOtherEmployee
    ? matchedSelfEmployee?.id ?? activeEmployees[0]?.id ?? ''
    : activeEmployees.some((e) => e.id === selectedEmpId)
    ? selectedEmpId
    : activeEmployees[0]?.id ?? '';

  const selfDisplayName =
    authenticatedProfile?.fullName?.trim() ||
    matchedSelfEmployee?.name ||
    authenticatedProfile?.email ||
    'Akun Karyawan Aktif';
  const selfDisplayPosition =
    authenticatedProfile?.title?.trim() ||
    matchedSelfEmployee?.position ||
    'Employee';
  const selfDisplayCompanyId: CompanyId =
    matchedSelfEmployee?.companyId ?? selectedCompany;
  const selfDisplayChannel = matchedSelfEmployee?.channel ?? 'GT';

  const [simulatedClockIn, setSimulatedClockIn] = useState<string>('08:15');
  const [locationLabel, setLocationLabel] = useState<string>(
    `Titik Kunjungan Lapangan ${companyMeta.shortName}`
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number; distance: number }>({
    lat: companyMeta.lat,
    lng: companyMeta.lng,
    distance: 32,
  });
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNote, setCameraNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dbTodayRecord, setDbTodayRecord] = useState<AttendanceRecord | null>(null);
  const [checkingTodayLock, setCheckingTodayLock] = useState<boolean>(false);
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);
  const [previewSignedUrl, setPreviewSignedUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LATE' | 'ON_TIME'>('ALL');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const capturedCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // GM, Finance, and CFO must NOT view employee attendance selfies
  const isExecutiveRestricted =
    selectedRole === 'GM' ||
    selectedRole === 'Finance' ||
    selectedRole === 'CFO';

  const canVerify =
    selectedRole === 'HRD Staff' ||
    selectedRole === 'Head HRD' ||
    selectedRole === 'Supervisor';

  const todayWibDate = getTodayWibDateString();

  const activeTargetEmp = useMemo<Employee | null>(
    () =>
      activeEmployees.find((item) => item.id === effectiveSelectedEmpId) ??
      matchedSelfEmployee ??
      activeEmployees[0] ??
      null,
    [activeEmployees, effectiveSelectedEmpId, matchedSelfEmployee]
  );

  const authEmailPrefix = useMemo(
    () => (authenticatedProfile?.email ?? '').split('@')[0]?.trim() || '',
    [authenticatedProfile]
  );

  const isSelfTarget = useMemo(
    () =>
      !canSelectOtherEmployee ||
      !activeTargetEmp ||
      (matchedSelfEmployee !== null && activeTargetEmp.id === matchedSelfEmployee.id),
    [canSelectOtherEmployee, activeTargetEmp, matchedSelfEmployee]
  );

  const activeEmployeeId = activeTargetEmp?.id ?? authEmailPrefix;
  const activeEmployeeKey =
    activeTargetEmp?.nip && activeTargetEmp.nip !== '-'
      ? activeTargetEmp.nip
      : authEmailPrefix || activeEmployeeId;

  const targetSelfNameLower = isSelfTarget
    ? normalizeIdentifier(authenticatedProfile?.fullName)
    : '';

  const candidateIdentifiersKey = useMemo(() => {
    const ids = new Set<string>();
    const push = (raw: string | null | undefined) => {
      const norm = normalizeIdentifier(raw);
      if (!norm || norm === '-') return;
      ids.add(norm);
      const stripped = norm.replace(/^sb-/, '');
      if (stripped && stripped !== '-') ids.add(stripped);
    };
    push(activeTargetEmp?.id);
    push(activeTargetEmp?.nip);
    if (isSelfTarget) {
      push(authEmailPrefix);
    }
    return Array.from(ids).join('|');
  }, [activeTargetEmp, authEmailPrefix, isSelfTarget]);

  const candidateIdentifiers = useMemo(
    () => (candidateIdentifiersKey ? candidateIdentifiersKey.split('|') : []),
    [candidateIdentifiersKey]
  );

  const candidateIdSet = useMemo(
    () => new Set<string>(candidateIdentifiers),
    [candidateIdentifiers]
  );

  const matchedDbTodayRecord =
    dbTodayRecord &&
    isValidDateString(dbTodayRecord.date) &&
    dbTodayRecord.date.trim() === todayWibDate &&
    Boolean(dbTodayRecord.clockIn?.trim()) &&
    recordMatchesEmployee(dbTodayRecord, candidateIdSet, targetSelfNameLower, isSelfTarget)
      ? dbTodayRecord
      : null;

  // Sumber kebenaran tunggal: data valid dari public.attendance_records hari ini (Asia/Jakarta)
  const isClockedInToday = Boolean(matchedDbTodayRecord);
  const existingClockInTime = matchedDbTodayRecord?.clockIn?.trim() || null;

  useEffect(() => {
    if (isExecutiveRestricted || !candidateIdentifiersKey) {
      setDbTodayRecord(null);
      setCheckingTodayLock(false);
      return;
    }

    const idsForCheck = candidateIdentifiersKey.split('|');
    const idSetForCheck = new Set<string>(idsForCheck);
    const lockKeysForCheck = idsForCheck.map((id) =>
      buildClockInLockKey(todayWibDate, id)
    );

    let active = true;
    setCheckingTodayLock(true);

    fetchAttendanceRecords({ workDate: todayWibDate })
      .then((result) => {
        if (!active) return;
        if (result.errorMessage) {
          setDbTodayRecord(null);
          return;
        }
        const matched =
          result.records.find(
            (rec) =>
              isValidDateString(rec.date) &&
              rec.date.trim() === todayWibDate &&
              Boolean(rec.clockIn?.trim()) &&
              recordMatchesEmployee(rec, idSetForCheck, targetSelfNameLower, isSelfTarget)
          ) ?? null;

        setDbTodayRecord(matched);
        if (!matched) {
          // Tidak ada record valid hari ini di database: hapus lock key lokal lama otomatis
          removeLocalClockInLock(lockKeysForCheck, todayWibDate, idSetForCheck);
        }
      })
      .catch(() => {
        if (!active) return;
        setDbTodayRecord(null);
      })
      .finally(() => {
        if (!active) return;
        setCheckingTodayLock(false);
      });

    return () => {
      active = false;
    };
  }, [
    candidateIdentifiersKey,
    isExecutiveRestricted,
    isSelfTarget,
    targetSelfNameLower,
    todayWibDate,
  ]);

  const previewLateMinutes = calculateLateMinutes(simulatedClockIn);
  const previewPenalty = calculateLatePenalty(previewLateMinutes);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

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

  useEffect(() => {
    if (!previewRecord) {
      setPreviewSignedUrl(null);
      setPreviewError(null);
      setPreviewLoading(false);
      return;
    }

    let active = true;
    setPreviewSignedUrl(null);
    setPreviewError(null);
    setPreviewLoading(true);

    getSelfieSignedUrl(previewRecord.selfieUrl)
      .then((url) => {
        if (!active) return;
        setPreviewSignedUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setPreviewError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat signed URL swafoto dari Supabase Storage.'
        );
      })
      .finally(() => {
        if (!active) return;
        setPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [previewRecord]);

  const handleStartCamera = async () => {
    if (isClockedInToday) {
      setCameraNote(
        `Absen masuk hari ini (${todayWibDate} WIB) sudah tercatat${existingClockInTime ? ` pukul ${existingClockInTime} WIB` : ''}.`
      );
      return;
    }
    stopCameraStream();
    setSubmitError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraActive(false);
      setCapturedPhoto(null);
      capturedCanvasRef.current = null;
      setSubmitError(
        'Kamera perangkat tidak tersedia atau izin browser ditolak. Swafoto asli wajib diambil untuk mencatat absen masuk.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setCameraNote('Kamera depan aktif. Atur posisi wajah lalu tekan "Ambil Swafoto".');
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 80);
    } catch (err) {
      setCameraActive(false);
      setCapturedPhoto(null);
      capturedCanvasRef.current = null;
      setSubmitError(
        err instanceof Error
          ? `Tidak dapat membuka kamera: ${err.message}. Izinkan akses kamera agar dapat mengambil swafoto asli.`
          : 'Akses kamera ditolak. Izinkan akses kamera untuk mengambil swafoto asli.'
      );
    }
  };

  const handleCaptureSelfie = () => {
    if (!videoRef.current || !cameraActive) return;
    const video = videoRef.current;
    const rawWidth = video.videoWidth || 640;
    const rawHeight = video.videoHeight || 853;
    const canvas = document.createElement('canvas');
    canvas.width = rawWidth;
    canvas.height = rawHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setSubmitError('Gagal membaca frame kamera di browser ini.');
      return;
    }
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    capturedCanvasRef.current = canvas;
    setCapturedPhoto(canvas.toDataURL('image/jpeg', 0.85));
    setSubmitError(null);
    stopCameraStream();
    setCameraNote('Swafoto asli berhasil direkam. Tekan "Catat Absen Masuk" untuk mengunggah & menyimpan.');
  };

  const handleSubmitClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    stopCameraStream();
    setSubmitError(null);

    if (isClockedInToday) {
      setCameraNote(
        `Absen masuk hari ini (${todayWibDate} WIB) sudah tercatat${existingClockInTime ? ` pukul ${existingClockInTime} WIB` : ''}.`
      );
      return;
    }

    if (!capturedPhoto || !capturedCanvasRef.current) {
      setSubmitError(
        'Swafoto asli dari kamera wajib diambil terlebih dahulu sebelum menekan "Catat Absen Masuk".'
      );
      return;
    }

    const emp = activeTargetEmp;
    const employeeId = activeEmployeeId || `EMP-${Date.now().toString().slice(-4)}`;
    const employeeKey = activeEmployeeKey || employeeId;
    const employeeName = canSelectOtherEmployee
      ? emp?.name ?? selfDisplayName
      : selfDisplayName;
    const companyId = emp?.companyId ?? selfDisplayCompanyId;
    const position = canSelectOtherEmployee
      ? emp?.position ?? selfDisplayPosition
      : selfDisplayPosition;
    const channel = emp?.channel ?? selfDisplayChannel;

    const todayDate = getTodayWibDateString();
    const lateMinutes = calculateLateMinutes(simulatedClockIn);
    const penaltyAmount = calculateLatePenalty(lateMinutes);
    const outOfRadius = coords.distance > companyMeta.radiusMeters;
    const verificationStatus: AttendanceRecord['verificationStatus'] = outOfRadius
      ? 'Luar Radius'
      : 'Menunggu Verifikasi';

    setSubmitting(true);
    try {
      setSubmitStep('Mengompres swafoto...');
      const jpegBlob = await compressSelfieToJpegBlob(capturedCanvasRef.current, {
        maxWidth: MAX_SELFIE_WIDTH_PX,
        quality: DEFAULT_SELFIE_JPEG_QUALITY,
      });

      setSubmitStep('Mengunggah swafoto ke penyimpanan privat...');
      const uploaded = await uploadAttendanceSelfie(jpegBlob, employeeKey, {
        date: todayDate,
      });

      setSubmitStep('Menyimpan catatan ke public.attendance_records...');
      const savedRecord = await createAttendanceRecord({
        employeeId,
        employeeName,
        companyId,
        position,
        channel,
        workDate: todayDate,
        date: todayDate,
        clockIn: simulatedClockIn,
        clockOut: null,
        shiftStart: '08:00',
        lateMinutes,
        penaltyAmount,
        latitude: coords.lat,
        longitude: coords.lng,
        distanceMeters: coords.distance,
        locationLabel: locationLabel.trim() || companyMeta.headquarters,
        selfieUrl: uploaded.path,
        verificationStatus,
      });

      const recordedClockIn = savedRecord.clockIn || simulatedClockIn;
      if (isValidDateString(savedRecord.date) && savedRecord.date.trim() === todayDate) {
        setDbTodayRecord(savedRecord);
      } else {
        setDbTodayRecord(null);
      }

      onAddAttendance(savedRecord);
      setCapturedPhoto(null);
      capturedCanvasRef.current = null;
      setCameraNote(
        penaltyAmount > 0
          ? `Absen tersimpan (${recordedClockIn} · ${uploaded.path}). Terlambat ${lateMinutes} menit: potongan Rp5.000.`
          : `Absen tersimpan (${recordedClockIn} · ${uploaded.path}). Tepat waktu / dalam toleransi 10 menit.`
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah swafoto atau menyimpan catatan absensi ke Supabase.'
      );
    } finally {
      setSubmitting(false);
      setSubmitStep('');
    }
  };

  const scopedAttendanceRows = useMemo(() => {
    if (canViewAllAttendanceRows) return attendance;

    const myName = (authenticatedProfile?.fullName ?? '').trim().toLowerCase();
    const myEmailPrefix = (authenticatedProfile?.email ?? '')
      .split('@')[0]
      .trim()
      .toLowerCase();

    return attendance.filter((rec) => {
      const recName = (rec.employeeName ?? '').trim().toLowerCase();
      const recId = String(rec.employeeId ?? '').trim().toLowerCase();
      return (
        (myName && recName === myName) ||
        (myEmailPrefix && (recId === myEmailPrefix || recName.includes(myEmailPrefix)))
      );
    });
  }, [attendance, canViewAllAttendanceRows, authenticatedProfile]);

  const filteredRecords = scopedAttendanceRows.filter((rec) => {
    if (statusFilter === 'LATE') return rec.lateMinutes > 10;
    if (statusFilter === 'ON_TIME') return rec.lateMinutes <= 10;
    return true;
  });

  const onTimeCount = scopedAttendanceRows.filter((a) => a.lateMinutes <= 10).length;
  const lateCount = scopedAttendanceRows.filter((a) => a.lateMinutes > 10).length;
  const verifiedCount = scopedAttendanceRows.filter(
    (a) => a.verificationStatus === 'Terverifikasi'
  ).length;

  return (
    <div className="space-y-6">
      {isExecutiveRestricted ? (
        <section className="rounded-xl border border-slate-200/80 bg-white p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B59024]">
                <Lock className="h-4 w-4" />
                <span>Pembatasan Privasi Peran {selectedRole} — Swafoto Disembunyikan</span>
              </div>
              <h2 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-bold text-[#0B1F3A]">
                <span>Ringkasan Kepatuhan Absensi Karyawan</span>
                <span className="rounded border border-[#D4AF37]/50 bg-[#FBF8EE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8B6B11]">
                  SIMULASI
                </span>
              </h2>
              <p className="mt-1 max-w-2xl text-xs text-slate-500">
                Sesuai kebijakan privasi ARATAJAYA HRIS, peran <strong>{selectedRole}</strong> (GM, Finance &amp; CFO) hanya meninjau rekapitulasi ketepatan waktu (Zona Waktu: <strong>Asia/Jakarta</strong>) dan status radius lokasi tanpa menampilkan foto swafoto individu karyawan.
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
          <section className="order-1 flex flex-col rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 lg:order-2 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Pratinjau Swafoto Lapangan
                </h3>
                <p className="text-[11px] text-slate-500">
                  {cameraActive
                    ? 'Mode cermin aktif — cek wajah di frame'
                    : capturedPhoto
                    ? 'Swafoto asli siap diunggah & disimpan'
                    : 'Wajib ambil swafoto asli dari kamera'}
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums">
                {simulatedClockIn} WIB
              </span>
            </div>

            <div className="relative mt-4 aspect-[3/4] max-h-[390px] w-full overflow-hidden rounded-xl border border-slate-200 bg-[#071426]">
              {cameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />
              ) : capturedPhoto ? (
                <img
                  src={capturedPhoto}
                  alt="Bukti swafoto absensi GPS"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-16 text-center text-slate-300">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#132D52]">
                    <Camera className="h-6 w-6 text-[#D4AF37]" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Belum Ada Swafoto
                  </p>
                  <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-slate-400">
                    Tekan tombol di bawah untuk membuka kamera dan mengambil swafoto asli sebelum absen masuk.
                  </p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-16 bg-gradient-to-t from-[#071426]/90 via-[#071426]/55 to-transparent px-3.5 pb-3 pt-8 text-white">
                <div className="text-xs font-semibold">{locationLabel}</div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#D4AF37]">
                  Radius {coords.distance}m · {simulatedClockIn} WIB
                </div>
              </div>

              <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 border-t border-white/15 bg-[#071426]/90 p-2.5 backdrop-blur-xs">
                {cameraActive ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCaptureSelfie}
                      disabled={submitting}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#c5a02f] disabled:opacity-60"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Ambil Swafoto</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      Batal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartCamera()}
                    disabled={submitting || isClockedInToday}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/60 bg-[#132D52] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1a3b6b] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isClockedInToday ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : capturedPhoto ? (
                      <RotateCcw className="h-4 w-4 text-[#D4AF37]" />
                    ) : (
                      <Camera className="h-4 w-4 text-[#D4AF37]" />
                    )}
                    <span>
                      {isClockedInToday
                        ? 'Absen Masuk Tercatat'
                        : capturedPhoto
                        ? 'Ulangi Swafoto'
                        : 'Buka Kamera Swafoto'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="order-2 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 lg:order-1 lg:col-span-7">
            <div className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  Catat Absensi GPS + Swafoto Lapangan
                </h2>
                <span className="rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                  STORAGE + DB LIVE
                </span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>Zona waktu: <strong className="text-[#0B1F3A]">Asia/Jakarta</strong> ·</span>
                <span>Jam masuk 08:00 WIB</span>
                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-800">
                  [NEEDS CONFIRMATION]
                </span>
                <span>· Denda telat &gt;10 mnt = <strong className="text-[#0B1F3A]">Rp5.000</strong></span>
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmitClockIn(e)} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    {canSelectOtherEmployee ? 'Nama Karyawan' : 'Identitas Akun Absen'}
                  </label>
                  {canSelectOtherEmployee ? (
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
                  ) : (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#0B1F3A]">
                          {selfDisplayName}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {selfDisplayPosition}
                        </div>
                      </div>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1F3A]">
                    Jam Clock-In (WIB)
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="time"
                      value={simulatedClockIn}
                      onChange={(e) => setSimulatedClockIn(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs font-semibold tabular-nums text-[#0B1F3A]"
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
                    <span className="font-mono text-xs tabular-nums text-[#0B1F3A]">
                      Jarak {coords.distance}m (Maks {companyMeta.radiusMeters}m)
                    </span>
                    <button
                      type="button"
                      onClick={handleGetRealGps}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[#0B1F3A] hover:text-[#B59024]"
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
                  <Clock className="h-4 w-4" />
                  {previewLateMinutes === 0 && <span>Tepat Waktu (Sebelum 08:00 WIB)</span>}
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

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span className="break-words">{submitError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting || isClockedInToday || checkingTodayLock || !capturedPhoto}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-xs font-semibold disabled:cursor-not-allowed sm:w-auto ${
                    isClockedInToday
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'bg-[#0B1F3A] text-white hover:bg-[#132D52] disabled:opacity-60'
                  }`}
                >
                  {isClockedInToday ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : submitting || checkingTodayLock ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
                  ) : (
                    <MapPin className="h-4 w-4 text-[#D4AF37]" />
                  )}
                  <span>
                    {isClockedInToday
                      ? 'Absen Masuk Tercatat'
                      : submitting
                      ? submitStep || 'Menyimpan Absensi...'
                      : checkingTodayLock
                      ? 'Memeriksa status absensi...'
                      : 'Catat Absen Masuk'}
                  </span>
                </button>
                {isClockedInToday ? (
                  <span className="text-[11px] font-medium text-emerald-700">
                    Absen masuk hari ini ({todayWibDate} WIB) sudah tercatat
                    {existingClockInTime ? ` pukul ${existingClockInTime} WIB` : ''}.
                  </span>
                ) : (
                  !capturedPhoto &&
                  !submitting &&
                  !checkingTodayLock && (
                    <span className="text-[11px] text-amber-700">
                      Ambil swafoto asli dari kamera terlebih dahulu.
                    </span>
                  )
                )}
              </div>

              {cameraNote && (
                <p className="text-xs font-medium text-[#0B1F3A] break-words">{cameraNote}</p>
              )}
            </form>
          </section>
        </div>
      )}

      {/* Attendance Log Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div>
            <h3 className="text-base font-bold text-[#0B1F3A]">
              {canViewAllAttendanceRows
                ? 'Daftar Kehadiran Karyawan'
                : 'Riwayat Kehadiran Saya'}
            </h3>
            <p className="text-xs text-slate-500">
              Menampilkan {filteredRecords.length} catatan kehadiran
            </p>
          </div>
          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="py-3.5 pl-4 pr-3 sm:pl-6 sm:pr-4">Karyawan</th>
                <th className="px-3 py-3.5 sm:px-4">Area Kunjungan</th>
                <th className="px-3 py-3.5 text-right sm:px-4">Masuk</th>
                <th className="px-3 py-3.5 text-right sm:px-4">Ketepatan</th>
                <th className="px-3 py-3.5 text-right sm:px-4">Potongan</th>
                {!isExecutiveRestricted && <th className="px-3 py-3.5 sm:px-4">Swafoto</th>}
                <th className="py-3.5 pl-3 pr-4 text-right sm:pl-4 sm:pr-6">Status Verifikasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={isExecutiveRestricted ? 6 : 7}
                    className="py-8 text-center text-xs text-slate-500"
                  >
                    {isEmployeeRole
                      ? 'Belum ada catatan kehadiran untuk akun Anda.'
                      : 'Belum ada catatan kehadiran yang sesuai filter.'}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80">
                    <td className="py-4 pl-4 pr-3 sm:pl-6 sm:pr-4">
                      <div className="font-semibold text-[#0B1F3A]">{rec.employeeName}</div>
                      <div className="text-xs text-slate-500">
                        {rec.companyId === 'AOZORA'
                          ? `Aozora (${rec.channel === 'MT' ? 'Bisnis MT' : 'Bisnis Luck Milk'})`
                          : rec.companyId}{' '}
                        · {rec.position}
                      </div>
                    </td>
                    <td className="px-3 py-4 text-xs sm:px-4">
                      <div className="font-medium text-[#0B1F3A]">{rec.locationLabel}</div>
                      <div className="tabular-nums text-slate-500">
                        Jarak {rec.distanceMeters}m dari titik cabang
                      </div>
                    </td>
                    <td className="px-3 py-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A] sm:px-4">
                      {rec.clockIn}
                    </td>
                    <td className="px-3 py-4 text-right text-xs sm:px-4">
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
                    <td className="px-3 py-4 text-right font-mono text-xs font-semibold tabular-nums text-[#0B1F3A] sm:px-4">
                      {rec.penaltyAmount > 0 ? (
                        <span className="text-rose-700">-{formatRupiah(rec.penaltyAmount)}</span>
                      ) : (
                        <span className="text-slate-400">Rp0</span>
                      )}
                    </td>
                    {!isExecutiveRestricted && (
                      <td className="px-3 py-4 sm:px-4">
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
                    <td className="py-4 pl-3 pr-4 text-right text-xs sm:pl-4 sm:pr-6">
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selfie Preview Modal (never rendered for GM) */}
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
            <div className="flex h-72 w-full items-center justify-center bg-slate-100">
              {previewLoading ? (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-[#0B1F3A]" />
                  <span>Memuat signed URL swafoto...</span>
                </div>
              ) : previewError ? (
                <div className="max-w-xs px-4 text-center text-xs text-rose-700">
                  <AlertCircle className="mx-auto mb-1.5 h-5 w-5 text-rose-600" />
                  <p className="font-semibold">Gagal memuat pratinjau swafoto</p>
                  <p className="mt-1 break-words text-[11px] text-rose-600">{previewError}</p>
                </div>
              ) : previewSignedUrl ? (
                <img
                  src={previewSignedUrl}
                  alt={`Swafoto ${previewRecord.employeeName}`}
                  referrerPolicy="no-referrer"
                  className="h-72 w-full object-cover"
                />
              ) : null}
            </div>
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
