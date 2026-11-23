import 'dotenv/config';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import {
  buildPrompt,
  responseSchema,
  DAMAGE_CATEGORIES,
  SEVERITIES,
  K_BY_SEVERITY,
  MAX_PHOTOS
} from './prompt.js';

const INLINE_PER_FILE_LIMIT = 6 * 1024 * 1024;
const INLINE_TOTAL_LIMIT = 12 * 1024 * 1024;
const FILE_WAIT_ATTEMPTS = 30;

export const PRIMARY_MODEL =
  process.env.GEMINI_PRIMARY_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const fallbackEnv = process.env.GEMINI_FALLBACK_MODEL;
export const FALLBACK_MODEL =
  fallbackEnv === undefined ? 'gemini-3.5-flash-lite' : fallbackEnv.trim();

const PRIMARY_TIMEOUT_MS = positiveInt(process.env.GEMINI_TIMEOUT_MS, 30000);
const FALLBACK_TIMEOUT_MS = positiveInt(process.env.GEMINI_FALLBACK_TIMEOUT_MS, 20000);

const threshold = Number(process.env.CONFIDENCE_THRESHOLD);
export const CONFIDENCE_THRESHOLD = Number.isFinite(threshold)
  ? Math.min(1, Math.max(0, threshold))
  : 0.7;

function positiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function normalizeInt(value, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createClient(timeoutMs) {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error('GEMINI_API_KEY is not set. Add it to .env and restart the server.');
    err.status = 500;
    err.fatal = true;
    throw err;
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      timeout: timeoutMs,
      retryOptions: { attempts: 1 }
    }
  });
}

async function waitForFile(ai, name) {
  for (let attempt = 0; attempt < FILE_WAIT_ATTEMPTS; attempt++) {
    const file = await ai.files.get({ name });
    if (file.state === 'ACTIVE') return file;
    if (file.state === 'FAILED') throw new Error('Gemini could not process the uploaded photo.');
    await sleep(1000);
  }
  throw new Error('Timed out waiting for Gemini to process the uploaded photo.');
}

async function buildMediaParts(ai, photos) {
  const totalBytes = photos.reduce((sum, photo) => sum + photo.sizeBytes, 0);
  const useFiles =
    totalBytes > INLINE_TOTAL_LIMIT ||
    photos.some((photo) => photo.sizeBytes > INLINE_PER_FILE_LIMIT);
  const parts = [];
  const uploadedNames = [];

  try {
    for (const [index, photo] of photos.entries()) {
      parts.push({
        text: `Foto index ${index} (${index === 0 ? 'wide_shot' : 'damage_detail'}):`
      });

      if (useFiles) {
        const uploaded = await ai.files.upload({
          file: photo.filePath,
          config: { mimeType: photo.mimeType }
        });
        uploadedNames.push(uploaded.name);
        const ready =
          uploaded.state === 'ACTIVE' ? uploaded : await waitForFile(ai, uploaded.name);
        parts.push({
          fileData: {
            mimeType: ready.mimeType || photo.mimeType,
            fileUri: ready.uri
          }
        });
      } else {
        const data = fs.readFileSync(photo.filePath).toString('base64');
        parts.push({ inlineData: { mimeType: photo.mimeType, data } });
      }
    }
  } catch (err) {
    err.uploadedNames = uploadedNames;
    throw err;
  }

  return { parts, uploadedNames };
}

export function parseModelResponse(raw, { photoCount = 1 } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    const err = new Error('The model returned an unreadable response. Please try again.');
    err.status = 502;
    throw err;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('The model returned an unreadable response. Please try again.');
    err.status = 502;
    throw err;
  }

  const safePhotoCount = Math.min(MAX_PHOTOS, Math.max(1, Number(photoCount) || 1));

  const containsIdentifiablePerson = parsed.contains_identifiable_person === true;
  const flagged = Array.isArray(parsed.flagged_photo_indices)
    ? [
        ...new Set(
          parsed.flagged_photo_indices
            .map((value) => Number(value))
            .filter(
              (value) =>
                Number.isInteger(value) && value >= 0 && value < safePhotoCount
            )
        )
      ].sort((a, b) => a - b)
    : [];
  const privacyRejected = containsIdentifiablePerson || flagged.length > 0;
  const privacyReasonRaw =
    typeof parsed.privacy_rejection_reason === 'string'
      ? parsed.privacy_rejection_reason.trim()
      : '';
  const privacyReason = privacyRejected
    ? privacyReasonRaw ||
      'Terdeteksi wajah yang dapat dikenali pada foto. Sensor wajah terlebih dahulu sebelum mengirim ulang.'
    : '';

  const severityLabel = SEVERITIES.includes(parsed.severity_label)
    ? parsed.severity_label
    : null;
  const expectedK = severityLabel ? K_BY_SEVERITY[severityLabel] : null;
  const rawK = Number(parsed.recommended_k);
  const kValid = [1, 3, 5].includes(rawK);
  const recommendedK = expectedK ?? (kValid ? rawK : null);
  const kCorrected = Boolean(kValid && expectedK !== null && rawK !== expectedK);

  const rawB = Number(parsed.recommended_b);
  const recommendedB = Number.isInteger(rawB) && rawB >= 1 && rawB <= 5 ? rawB : null;

  const confidenceScore = clamp(Number(parsed.confidence_score), 0, 1);

  const hazardSummary =
    typeof parsed.hazard_summary === 'string' ? parsed.hazard_summary.trim() : '';

  const detections = [];
  let droppedDetections = 0;
  if (Array.isArray(parsed.damage_detections)) {
    const rawDetections = parsed.damage_detections.slice(0, 8);
    droppedDetections += Math.max(0, parsed.damage_detections.length - 8);

    for (const detection of rawDetections) {
      const photoIndex = Number(detection?.photo_index);
      const label = typeof detection?.label === 'string' ? detection.label.trim() : '';
      const hazardNote =
        typeof detection?.hazard_note === 'string' ? detection.hazard_note.trim() : '';
      const rawSeverityPoint = Number(detection?.severity_point);
      const severityPoint =
        Number.isInteger(rawSeverityPoint) && rawSeverityPoint >= 1 && rawSeverityPoint <= 5
          ? rawSeverityPoint
          : null;
      const box = Array.isArray(detection?.box_2d)
        ? detection.box_2d.map((value) => normalizeInt(value, 0, 1000))
        : [];
      const point = Array.isArray(detection?.point_2d)
        ? detection.point_2d.map((value) => normalizeInt(value, 0, 1000))
        : [];

      const valid =
        Number.isInteger(photoIndex) &&
        photoIndex >= 0 &&
        photoIndex < safePhotoCount &&
        label &&
        hazardNote &&
        severityPoint !== null &&
        box.length === 4 &&
        box.every((value) => value !== null) &&
        point.length === 2 &&
        point.every((value) => value !== null);

      if (valid) {
        detections.push({
          photo_index: photoIndex,
          label,
          box_2d: box,
          point_2d: point,
          severity_point: severityPoint,
          hazard_note: hazardNote
        });
      } else {
        droppedDetections += 1;
      }
    }
  }

  const checklist = Array.isArray(parsed.inspection_checklist)
    ? parsed.inspection_checklist
        .filter((item) => typeof item === 'string' && item.trim())
        .map((item) => item.trim())
        .slice(0, 3)
    : [];

  const needsManualReview =
    privacyRejected ||
    severityLabel === null ||
    recommendedK === null ||
    recommendedB === null ||
    kCorrected ||
    droppedDetections > 0 ||
    confidenceScore < CONFIDENCE_THRESHOLD ||
    !hazardSummary ||
    checklist.length < 2;

  return {
    contains_identifiable_person: privacyRejected,
    flagged_photo_indices: flagged,
    privacy_rejection_reason: privacyReason,
    privacy_check: privacyRejected ? 'rejected' : 'ok',
    severity_label: severityLabel,
    recommended_k: recommendedK,
    recommended_b: recommendedB,
    confidence_score: confidenceScore,
    hazard_summary: hazardSummary,
    damage_detections: detections,
    inspection_checklist: checklist,
    needs_manual_review: needsManualReview,
    meta: {
      k_corrected: kCorrected,
      dropped_detections: droppedDetections
    }
  };
}

function isFallbackWorthy(err) {
  const status = Number(err?.status ?? err?.code);
  if ([404, 408, 429, 500, 502, 503, 504].includes(status)) return true;

  const message = String(err?.message || '').toLowerCase();
  return /timeout|timed out|deadline|unavailable|overloaded|network|fetch failed|econnreset|etimedout|socket|empty response|unreadable response/.test(
    message
  );
}

async function generateWithModel(ai, model, parts) {
  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      responseMimeType: 'application/json',
      responseSchema,
      temperature: 0.2
    }
  });

  const raw = response.text?.trim();
  if (!raw) {
    const err = new Error('The model returned an empty response.');
    err.status = 502;
    throw err;
  }
  return raw;
}

function fallbackResult({ startedAt, attempts, error, photoCount, reportedCategory }) {
  const fallbackUsed = attempts.some((attempt) => attempt.model !== PRIMARY_MODEL);

  return {
    contains_identifiable_person: false,
    flagged_photo_indices: [],
    privacy_rejection_reason: '',
    privacy_check: 'not_run',
    severity_label: null,
    recommended_k: null,
    recommended_b: null,
    confidence_score: 0,
    hazard_summary:
      'Analisis AI tidak tersedia. Laporan perlu ditinjau manual oleh petugas lapangan.',
    damage_detections: [],
    inspection_checklist: [],
    needs_manual_review: true,
    ai_status: 'fallback_manual',
    meta: {
      model: null,
      primary_model: PRIMARY_MODEL,
      fallback_model: FALLBACK_MODEL || null,
      fallback_used: fallbackUsed,
      attempts,
      duration_ms: Date.now() - startedAt,
      photo_count: photoCount,
      reported_category: DAMAGE_CATEGORIES.includes(reportedCategory)
        ? reportedCategory
        : null,
      privacy_check: 'not_run',
      error: error?.message || 'AI analysis failed.'
    }
  };
}

export async function analyzeDamage({ photos, reportedCategory = null }) {
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > MAX_PHOTOS) {
    const err = new Error(`Send between 1 and ${MAX_PHOTOS} photos.`);
    err.status = 400;
    err.fatal = true;
    throw err;
  }

  for (const photo of photos) {
    if (!photo?.filePath || !photo?.mimeType || !Number.isFinite(photo.sizeBytes)) {
      const err = new Error('Each photo needs filePath, mimeType, and sizeBytes.');
      err.status = 400;
      err.fatal = true;
      throw err;
    }
    if (!photo.mimeType.startsWith('image/')) {
      const err = new Error('Only image files are supported.');
      err.status = 415;
      err.fatal = true;
      throw err;
    }
  }

  const startedAt = Date.now();
  const attempts = [];
  let uploadedNames = [];
  let primaryAi = null;

  try {
    primaryAi = createClient(PRIMARY_TIMEOUT_MS);

    let media;
    try {
      media = await buildMediaParts(primaryAi, photos);
      uploadedNames = media.uploadedNames;
    } catch (err) {
      if (Array.isArray(err.uploadedNames)) {
        uploadedNames = err.uploadedNames;
      }
      throw err;
    }

    const prompt = buildPrompt({
      photoCount: photos.length,
      reportedCategory
    });
    const parts = [{ text: prompt }, ...media.parts];

    const models = [PRIMARY_MODEL];
    if (FALLBACK_MODEL && FALLBACK_MODEL !== PRIMARY_MODEL) {
      models.push(FALLBACK_MODEL);
    }

    let lastError = null;
    for (const model of models) {
      try {
        const ai = model === PRIMARY_MODEL ? primaryAi : createClient(FALLBACK_TIMEOUT_MS);
        const raw = await generateWithModel(ai, model, parts);
        const parsed = parseModelResponse(raw, { photoCount: photos.length });

        return {
          ...parsed,
          ai_status: 'ok',
          meta: {
            ...parsed.meta,
            model,
            primary_model: PRIMARY_MODEL,
            fallback_model: FALLBACK_MODEL || null,
            fallback_used: model !== PRIMARY_MODEL,
            attempts,
            duration_ms: Date.now() - startedAt,
            photo_count: photos.length,
            reported_category: DAMAGE_CATEGORIES.includes(reportedCategory)
              ? reportedCategory
              : null
          }
        };
      } catch (err) {
        lastError = err;
        attempts.push({
          model,
          status: err?.status ?? null,
          error: err?.message || String(err)
        });
        if (err.fatal || !isFallbackWorthy(err)) {
          throw err;
        }
      }
    }

    return fallbackResult({
      startedAt,
      attempts,
      error: lastError,
      photoCount: photos.length,
      reportedCategory
    });
  } catch (err) {
    if (err.fatal || !isFallbackWorthy(err)) {
      throw err;
    }
    return fallbackResult({
      startedAt,
      attempts,
      error: err,
      photoCount: photos.length,
      reportedCategory
    });
  } finally {
    if (primaryAi && uploadedNames.length) {
      for (const name of uploadedNames) {
        primaryAi.files.delete({ name }).catch(() => {});
      }
    }
  }
}
