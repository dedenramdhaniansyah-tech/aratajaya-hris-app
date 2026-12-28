export interface CompressSelfieOptions {
  maxWidth?: number;
  maxBytes?: number;
  initialQuality?: number;
  minQuality?: number;
}

export async function compressSelfieForUpload(
  file: File,
  options: CompressSelfieOptions = {}
): Promise<File> {
  const maxWidth = options.maxWidth ?? 720;
  const maxBytes = options.maxBytes ?? 140 * 1024;
  const minQuality = options.minQuality ?? 0.4;
  let quality = options.initialQuality ?? 0.72;

  if (typeof createImageBitmap !== "function") {
    return file;
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / Math.max(1, bitmap.width));
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }

  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const toJpegBlob = (q: number) =>
    new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", q)
    );

  let blob = await toJpegBlob(quality);
  while (blob && blob.size > maxBytes && quality > minQuality) {
    quality = Number((quality - 0.1).toFixed(2));
    blob = await toJpegBlob(quality);
  }

  if (!blob) return file;

  const baseName = file.name.replace(/\.[^.]+$/, "") || "selfie";
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}
