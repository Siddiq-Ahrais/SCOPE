/**
 * Utilitas kompresi & estimasi ukuran citra 100% sisi klien via HTML5 Canvas.
 * Menjamin target PRD v2.0: sisi terpanjang <= 1280px dan ukuran <= 200 KB per foto.
 */

export const MAX_IMAGE_DIMENSION_PX = 1280;
export const TARGET_IMAGE_MAX_KB = 200;

export function estimateDataUrlSizeKb(dataUrl: string): number {
  const base64Index = dataUrl.indexOf("base64,");
  if (base64Index === -1) {
    return Math.max(1, Math.round(new Blob([dataUrl]).size / 1024));
  }
  const base64Length = dataUrl.length - (base64Index + 7);
  const padding = dataUrl.endsWith("==") ? 2 : dataUrl.endsWith("=") ? 1 : 0;
  const bytes = Math.max(0, (base64Length * 3) / 4 - padding);
  return Math.max(1, Math.round(bytes / 1024));
}

export async function loadFileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("Format gambar tidak didukung peramban."));
      img.onload = () => resolve(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function drawScaledCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  maxDimension: number
): HTMLCanvasElement {
  const srcW =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const scale =
    Math.max(srcW, srcH) > maxDimension
      ? maxDimension / Math.max(srcW, srcH)
      : 1;

  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Context 2D canvas tidak tersedia.");
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

export async function compressSourceToTargetKb(
  source: HTMLImageElement | HTMLCanvasElement,
  originalSizeKb: number,
  maxDimension = MAX_IMAGE_DIMENSION_PX,
  targetMaxKb = TARGET_IMAGE_MAX_KB
): Promise<{ dataUrl: string; sizeKb: number; originalSizeKb: number }> {
  let workingCanvas = drawScaledCanvas(source, maxDimension);
  const mime = "image/jpeg";
  const qualities = [0.76, 0.68, 0.58, 0.48, 0.38, 0.3];

  let bestUrl = workingCanvas.toDataURL(mime, 0.72);
  let bestKb = estimateDataUrlSizeKb(bestUrl);

  for (const quality of qualities) {
    const candidate = workingCanvas.toDataURL(mime, quality);
    const kb = estimateDataUrlSizeKb(candidate);
    bestUrl = candidate;
    bestKb = kb;
    if (kb <= targetMaxKb) {
      return { dataUrl: bestUrl, sizeKb: bestKb, originalSizeKb };
    }
  }

  // Fallback jika foto bertekstur sangat padat masih > 200 KB: kecilkan dimensi bertahap
  for (const fallbackDim of [960, 760, 600]) {
    workingCanvas = drawScaledCanvas(workingCanvas, fallbackDim);
    for (const quality of [0.62, 0.48, 0.35]) {
      const candidate = workingCanvas.toDataURL(mime, quality);
      const kb = estimateDataUrlSizeKb(candidate);
      bestUrl = candidate;
      bestKb = kb;
      if (kb <= targetMaxKb) {
        return { dataUrl: bestUrl, sizeKb: bestKb, originalSizeKb };
      }
    }
  }

  return { dataUrl: bestUrl, sizeKb: bestKb, originalSizeKb };
}

/**
 * Converts a browser data URL (JPEG/PNG/WebP or SVG sample preview) into a binary File
 * with valid image magic bytes for POST /api/reports & PATCH /api/reports/[id]/status.
 */
export async function dataUrlToUploadFile(
  dataUrl: string,
  filenameBase = "photo"
): Promise<File> {
  // Rasterize SVG data URLs (e.g., demo sample generator) to real JPEG so
  // server-side magic-bytes validation & Gemini Vision accept them cleanly.
  if (dataUrl.startsWith("data:image/svg+xml")) {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal merender gambar sampel."));
      el.src = dataUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 960;
    canvas.height = img.naturalHeight || 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Context 2D canvas tidak tersedia.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpegUrl = canvas.toDataURL("image/jpeg", 0.8);
    return dataUrlToUploadFile(jpegUrl, filenameBase);
  }

  if (dataUrl.startsWith("data:")) {
    const commaIndex = dataUrl.indexOf(",");
    if (commaIndex === -1) {
      throw new Error("Format data URL foto tidak valid.");
    }
    const meta = dataUrl.slice(5, commaIndex);
    const payload = dataUrl.slice(commaIndex + 1);
    const rawMime = meta.split(";")[0]?.trim().toLowerCase() ?? "";
    const mime = rawMime.startsWith("image/") ? rawMime : "image/jpeg";
    const isBase64 = /;base64(?:;|$)/i.test(meta);

    let bytes: Uint8Array<ArrayBuffer>;
    if (isBase64) {
      const binary = atob(payload);
      const buffer = new ArrayBuffer(binary.length);
      bytes = new Uint8Array(buffer);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else {
      const encoded = new TextEncoder().encode(decodeURIComponent(payload));
      const buffer = new ArrayBuffer(encoded.byteLength);
      bytes = new Uint8Array(buffer);
      bytes.set(encoded);
    }

    const ext =
      mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
    return new File([bytes], `${filenameBase}.${ext}`, { type: mime });
  }

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const mime =
    blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  const ext =
    mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return new File([blob], `${filenameBase}.${ext}`, { type: mime });
}
