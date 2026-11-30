import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CompletionPhoto, ReportPhoto } from "@/lib/types";
import type { ValidatedUploadPhoto } from "@/lib/validators";

export const REPORT_PHOTOS_BUCKET = "report-photos";
export const COMPLETION_PHOTOS_BUCKET = "completion-photos";

let cachedClient: SupabaseClient | null = null;

/**
 * Returns server-side Supabase client configured with Service Role key.
 * Direct client-side mutations are blocked by RLS (002_security_rls.sql); all
 * writes pass through Next.js API Route Handlers with RBAC, Zod, and privacy checks.
 */
export function getSupabaseServerClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Konfigurasi Supabase belum lengkap. Pastikan SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY tersedia di environment variables."
    );
  }

  cachedClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}

function extensionFromMime(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case "image/webp":
      return "webp";
    case "image/png":
      return "png";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    default:
      return "jpg";
  }
}

export interface UploadedPhotosResult<T> {
  photos: T[];
  storagePaths: string[];
}

export async function uploadReportPhotos(
  supabase: SupabaseClient,
  reportCode: string,
  validatedPhotos: ValidatedUploadPhoto[]
): Promise<UploadedPhotosResult<ReportPhoto>> {
  const photos: ReportPhoto[] = [];
  const storagePaths: string[] = [];

  try {
    for (const item of validatedPhotos) {
      const ext = extensionFromMime(item.mime_type);
      const path = `${reportCode}/${item.index}-${item.shot_type}-${Date.now()}.${ext}`;
      const buffer = Buffer.from(await item.file.arrayBuffer());

      const { error } = await supabase.storage
        .from(REPORT_PHOTOS_BUCKET)
        .upload(path, buffer, {
          contentType: item.mime_type,
          upsert: false,
        });

      if (error) {
        throw new Error(`Gagal mengunggah foto #${item.index + 1}: ${error.message}`);
      }

      storagePaths.push(path);
      const { data: publicUrlData } = supabase.storage
        .from(REPORT_PHOTOS_BUCKET)
        .getPublicUrl(path);

      photos.push({
        index: item.index,
        url: publicUrlData.publicUrl,
        size_kb: item.size_kb,
        shot_type: item.shot_type,
      });
    }

    return { photos, storagePaths };
  } catch (err) {
    if (storagePaths.length > 0) {
      await removeStorageFiles(supabase, REPORT_PHOTOS_BUCKET, storagePaths);
    }
    throw err;
  }
}

export async function uploadCompletionPhotos(
  supabase: SupabaseClient,
  reportCode: string,
  validatedPhotos: ValidatedUploadPhoto[]
): Promise<UploadedPhotosResult<CompletionPhoto>> {
  const photos: CompletionPhoto[] = [];
  const storagePaths: string[] = [];

  try {
    for (const item of validatedPhotos) {
      const ext = extensionFromMime(item.mime_type);
      const path = `${reportCode}/completion-${item.index}-${Date.now()}.${ext}`;
      const buffer = Buffer.from(await item.file.arrayBuffer());

      const { error } = await supabase.storage
        .from(COMPLETION_PHOTOS_BUCKET)
        .upload(path, buffer, {
          contentType: item.mime_type,
          upsert: false,
        });

      if (error) {
        throw new Error(
          `Gagal mengunggah foto pasca-perbaikan #${item.index + 1}: ${error.message}`
        );
      }

      storagePaths.push(path);
      const { data: publicUrlData } = supabase.storage
        .from(COMPLETION_PHOTOS_BUCKET)
        .getPublicUrl(path);

      photos.push({
        index: item.index,
        url: publicUrlData.publicUrl,
        size_kb: item.size_kb,
      });
    }

    return { photos, storagePaths };
  } catch (err) {
    if (storagePaths.length > 0) {
      await removeStorageFiles(supabase, COMPLETION_PHOTOS_BUCKET, storagePaths);
    }
    throw err;
  }
}

export async function removeStorageFiles(
  supabase: SupabaseClient,
  bucket: string,
  paths: string[]
): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from(bucket).remove(paths);
}

export async function fetchImageAsBase64(url: string): Promise<{
  mimeType: string;
  base64: string;
}> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Gagal mengunduh foto (${response.status}): ${url}`);
  }
  const contentType = response.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
  const arrayBuffer = await response.arrayBuffer();
  return {
    mimeType: contentType,
    base64: Buffer.from(arrayBuffer).toString("base64"),
  };
}

export function isPostgresUniqueViolation(error: unknown, indexName?: string): boolean {
  if (!error || typeof error !== "object") return false;
  const pgErr = error as { code?: string; message?: string; details?: string };
  if (pgErr.code !== "23505") return false;
  if (!indexName) return true;
  const haystack = `${pgErr.message ?? ""} ${pgErr.details ?? ""}`;
  return haystack.includes(indexName);
}
