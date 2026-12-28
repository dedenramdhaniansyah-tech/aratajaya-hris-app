import type { SupabaseClient } from "@supabase/supabase-js";
import { compressSelfieForUpload, type CompressSelfieOptions } from "./imageCompressor";

export const ATTENDANCE_SELFIES_BUCKET = "attendance-selfies";

export interface UploadAttendanceSelfieParams {
  supabase: SupabaseClient;
  rawFile: File;
  nik: string;
  attendanceType: "masuk" | "pulang";
  recordedAt?: Date;
  compressOptions?: CompressSelfieOptions;
  signedUrlExpiresInSec?: number;
}

export interface UploadAttendanceSelfieResult {
  bucket: string;
  path: string;
  sizeBytes: number;
  mimeType: string;
  publicUrl: string | null;
  signedUrl: string | null;
}

export function getIsoWeekFolder(date: Date = new Date()): string {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function sanitizeNik(nik: string): string {
  const cleaned = nik.replace(/[^a-zA-Z0-9_-]/g, "").trim();
  return cleaned || "unknown";
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("") + "-" + [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join("");
}

export async function uploadAttendanceSelfie(
  params: UploadAttendanceSelfieParams
): Promise<UploadAttendanceSelfieResult> {
  const {
    supabase,
    rawFile,
    nik,
    attendanceType,
    recordedAt = new Date(),
    compressOptions,
    signedUrlExpiresInSec = 60 * 60 * 24,
  } = params;

  const compressedFile = await compressSelfieForUpload(rawFile, {
    maxWidth: 720,
    maxBytes: 140 * 1024,
    initialQuality: 0.72,
    minQuality: 0.4,
    ...compressOptions,
  });

  const weekFolder = getIsoWeekFolder(recordedAt);
  const safeNik = sanitizeNik(nik);
  const stamp = formatTimestamp(recordedAt);
  const ext = compressedFile.type === "image/webp" ? "webp" : "jpg";
  const path = `${weekFolder}/${safeNik}_${attendanceType}_${stamp}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(ATTENDANCE_SELFIES_BUCKET)
    .upload(path, compressedFile, {
      contentType: compressedFile.type || "image/jpeg",
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    throw new Error(`Upload selfie gagal: ${uploadError.message}`);
  }

  const { data: publicData } = supabase.storage
    .from(ATTENDANCE_SELFIES_BUCKET)
    .getPublicUrl(path);

  let signedUrl: string | null = null;
  const { data: signedData, error: signedError } = await supabase.storage
    .from(ATTENDANCE_SELFIES_BUCKET)
    .createSignedUrl(path, signedUrlExpiresInSec);

  if (!signedError && signedData?.signedUrl) {
    signedUrl = signedData.signedUrl;
  }

  return {
    bucket: ATTENDANCE_SELFIES_BUCKET,
    path,
    sizeBytes: compressedFile.size,
    mimeType: compressedFile.type || "image/jpeg",
    publicUrl: publicData?.publicUrl ?? null,
    signedUrl,
  };
}
