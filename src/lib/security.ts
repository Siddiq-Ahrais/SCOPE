import { NextRequest, NextResponse } from "next/server";

export type ScopeRole =
  | "kepala_sekolah"
  | "admin_dinas"
  | "korwil_3t"
  | "publik";

export const VALID_SCOPE_ROLES: ReadonlySet<ScopeRole> = new Set<ScopeRole>([
  "kepala_sekolah",
  "admin_dinas",
  "korwil_3t",
  "publik",
]);

export type RateLimitTier = "ai_triage" | "mutation" | "read";

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

export const RATE_LIMIT_TIERS: Record<RateLimitTier, RateLimitConfig> = {
  ai_triage: { windowMs: 60_000, maxRequests: 10 }, // Protects Gemini Free Tier RPM/RPD
  mutation: { windowMs: 60_000, maxRequests: 30 },
  read: { windowMs: 60_000, maxRequests: 120 },
};

const rateLimitStore = new Map<string, number[]>();

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

export function getClientIdentifier(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  clientId: string,
  tier: RateLimitTier,
  nowMs: number = Date.now()
): RateLimitCheckResult {
  const config = RATE_LIMIT_TIERS[tier];
  const key = `${tier}:${clientId}`;
  const windowStart = nowMs - config.windowMs;

  const existing = rateLimitStore.get(key) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= config.maxRequests) {
    rateLimitStore.set(key, activeTimestamps);
    const oldest = activeTimestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + config.windowMs - nowMs) / 1000)
    );
    return {
      allowed: false,
      limit: config.maxRequests,
      remaining: 0,
      resetSeconds: retryAfterSeconds,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(nowMs);
  rateLimitStore.set(key, activeTimestamps);

  return {
    allowed: true,
    limit: config.maxRequests,
    remaining: Math.max(0, config.maxRequests - activeTimestamps.length),
    resetSeconds: Math.ceil(config.windowMs / 1000),
    retryAfterSeconds: 0,
  };
}

/**
 * Ensures server-only secret keys are NEVER exposed with NEXT_PUBLIC_ or VITE_ prefixes
 * (PRD v2.0 Section 4 NFR #3 & Section 11).
 */
export function assertNoPublicSecretLeak(): { ok: true } | { ok: false; leakedVars: string[] } {
  const forbiddenPublicVars = [
    "NEXT_PUBLIC_GEMINI_API_KEY",
    "NEXT_PUBLIC_GROQ_API_KEY",
    "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
    "VITE_GEMINI_API_KEY",
    "VITE_GROQ_API_KEY",
    "VITE_SUPABASE_SERVICE_ROLE_KEY",
  ];

  const leakedVars = forbiddenPublicVars.filter((name) => {
    const val = process.env[name];
    return typeof val === "string" && val.trim().length > 0;
  });

  if (leakedVars.length > 0) {
    return { ok: false, leakedVars };
  }
  return { ok: true };
}

function normalizeRoleAlias(raw: string): ScopeRole | null {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "kepala_sekolah" || cleaned === "school" || cleaned === "sekolah") {
    return "kepala_sekolah";
  }
  if (
    cleaned === "admin_dinas" ||
    cleaned === "admin" ||
    cleaned === "dinas" ||
    cleaned === "dinas_kabupaten" ||
    cleaned === "verifikator"
  ) {
    return "admin_dinas";
  }
  if (cleaned === "korwil_3t" || cleaned === "korwil" || cleaned === "pengawas") {
    return "korwil_3t";
  }
  if (cleaned === "publik" || cleaned === "public" || cleaned === "masyarakat") {
    return "publik";
  }
  return null;
}

export interface ResolvedRoleResult {
  role: ScopeRole;
  source: "header" | "cookie" | "query" | "referer" | "default";
  explicitRaw: string | null;
  isValidExplicit: boolean;
}

/**
 * Resolves the caller's role from:
 * 1. Headers: x-scope-role | x-user-role | x-role
 * 2. Cookies: scope_role | role
 * 3. Query param: ?role=
 * 4. Referer path (/lapor -> kepala_sekolah, /dinas -> admin_dinas, /publik -> publik)
 * 5. Fallback defaultRole (used when no explicit role is provided in 1-Click Role Switcher demo mode)
 */
export function resolveRequestRole(
  request: NextRequest,
  defaultRole: ScopeRole = "admin_dinas"
): ResolvedRoleResult {
  const headerRole =
    request.headers.get("x-scope-role") ??
    request.headers.get("x-user-role") ??
    request.headers.get("x-role");

  if (headerRole !== null && headerRole.trim() !== "") {
    const mapped = normalizeRoleAlias(headerRole);
    return {
      role: mapped ?? defaultRole,
      source: "header",
      explicitRaw: headerRole,
      isValidExplicit: mapped !== null,
    };
  }

  const cookieRole =
    request.cookies.get("scope_role")?.value ??
    request.cookies.get("role")?.value;

  if (cookieRole !== undefined && cookieRole.trim() !== "") {
    const mapped = normalizeRoleAlias(cookieRole);
    return {
      role: mapped ?? defaultRole,
      source: "cookie",
      explicitRaw: cookieRole,
      isValidExplicit: mapped !== null,
    };
  }

  const { searchParams } = new URL(request.url);
  const queryRole = searchParams.get("role");
  if (queryRole !== null && queryRole.trim() !== "") {
    const mapped = normalizeRoleAlias(queryRole);
    return {
      role: mapped ?? defaultRole,
      source: "query",
      explicitRaw: queryRole,
      isValidExplicit: mapped !== null,
    };
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refPath = new URL(referer).pathname;
      if (refPath.startsWith("/lapor")) {
        return {
          role: "kepala_sekolah",
          source: "referer",
          explicitRaw: "/lapor",
          isValidExplicit: true,
        };
      }
      if (refPath.startsWith("/dinas")) {
        return {
          role: "admin_dinas",
          source: "referer",
          explicitRaw: "/dinas",
          isValidExplicit: true,
        };
      }
      if (refPath.startsWith("/publik")) {
        return {
          role: "publik",
          source: "referer",
          explicitRaw: "/publik",
          isValidExplicit: true,
        };
      }
    } catch {
      // Ignore malformed referer URL
    }
  }

  return {
    role: defaultRole,
    source: "default",
    explicitRaw: null,
    isValidExplicit: true,
  };
}

export interface AuthorizeOptions {
  allowedRoles: ScopeRole[];
  defaultRole?: ScopeRole;
  rateLimitTier?: RateLimitTier;
  requireAdminTokenIfConfigured?: boolean;
}

export type AuthorizationOutcome =
  | {
      ok: true;
      role: ScopeRole;
      clientId: string;
      rateLimit: RateLimitCheckResult;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Central RBAC, Rate-Limiting, Secret-Leak & Token Guard for SCOPE API Route Handlers.
 */
export function authorizeRequest(
  request: NextRequest,
  options: AuthorizeOptions
): AuthorizationOutcome {
  // 1. Check for accidental public env secret leak
  const leakCheck = assertNoPublicSecretLeak();
  if (!leakCheck.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Konfigurasi keamanan server menolak eksekusi: kunci rahasia terdeteksi menggunakan prefix publik (NEXT_PUBLIC_ / VITE_).",
          code: "PUBLIC_SECRET_LEAK_DETECTED",
          leaked_vars: leakCheck.leakedVars,
        },
        { status: 500 }
      ),
    };
  }

  // 2. Enforce per-IP sliding-window rate limit
  const clientId = getClientIdentifier(request);
  const tier = options.rateLimitTier ?? "read";
  const rateLimit = checkRateLimit(clientId, tier);

  if (!rateLimit.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Batas permintaan (${rateLimit.limit} req/menit) terlampaui. Silakan tunggu ${rateLimit.retryAfterSeconds} detik.`,
          code: "RATE_LIMIT_EXCEEDED",
          retry_after_seconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
            "X-RateLimit-Limit": String(rateLimit.limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(rateLimit.resetSeconds),
          },
        }
      ),
    };
  }

  // 3. Resolve caller role
  const defaultRole = options.defaultRole ?? options.allowedRoles[0] ?? "publik";
  const resolved = resolveRequestRole(request, defaultRole);

  // If strict role header enforcement is enabled in environment, reject missing explicit role
  const requireExplicitHeader =
    process.env.SCOPE_REQUIRE_ROLE_HEADER?.trim().toLowerCase() === "true";
  if (requireExplicitHeader && resolved.source === "default") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Header peran (x-scope-role) wajib disertakan pada mode keamanan ketat.",
          code: "MISSING_ROLE_HEADER",
        },
        { status: 401 }
      ),
    };
  }

  // If an explicit role was provided but is unknown/invalid, reject with 403
  if (!resolved.isValidExplicit) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Peran '${resolved.explicitRaw}' tidak dikenali. Gunakan kepala_sekolah, admin_dinas, korwil_3t, atau publik.`,
          code: "INVALID_ROLE",
        },
        { status: 403 }
      ),
    };
  }

  // Enforce RBAC allowedRoles matrix (PRD v2.0 Section 2 & Section 8.1)
  if (!options.allowedRoles.includes(resolved.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Akses ditolak: peran '${resolved.role}' tidak memiliki izin untuk mengakses operasi ini (diizinkan: ${options.allowedRoles.join(", ")}).`,
          code: "FORBIDDEN_ROLE",
          current_role: resolved.role,
          allowed_roles: options.allowedRoles,
        },
        { status: 403 }
      ),
    };
  }

  // 4. Optional Admin API Token guard (when SCOPE_ADMIN_TOKEN is configured in env)
  const configuredAdminToken = process.env.SCOPE_ADMIN_TOKEN?.trim();
  if (options.requireAdminTokenIfConfigured && configuredAdminToken) {
    const authHeader = request.headers.get("authorization");
    const bearerToken = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;
    const headerToken = request.headers.get("x-admin-token")?.trim();
    const providedToken = bearerToken || headerToken;

    if (!providedToken || providedToken !== configuredAdminToken) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Token otorisasi Admin Dinas tidak valid atau tidak disertakan.",
            code: "INVALID_ADMIN_TOKEN",
          },
          { status: 401 }
        ),
      };
    }
  }

  return {
    ok: true,
    role: resolved.role,
    clientId,
    rateLimit,
  };
}

/**
 * Validates binary magic bytes of an uploaded image buffer to prevent MIME spoofing
 * and stored XSS (e.g., SVG/HTML/JS disguised as image/jpeg).
 */
export function validateImageMagicBytes(
  bytes: Uint8Array,
  declaredMimeType: string
): { ok: true; detectedFormat: string } | { ok: false; error: string } {
  if (bytes.length < 12) {
    return {
      ok: false,
      error: "File gambar terlalu kecil atau rusak (kurang dari 12 byte).",
    };
  }

  // Explicitly block text/script/HTML/SVG payloads disguised as images
  const headAscii = Buffer.from(bytes.subarray(0, 64))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  if (
    headAscii.startsWith("<svg") ||
    headAscii.startsWith("<!doctype") ||
    headAscii.startsWith("<html") ||
    headAscii.startsWith("<script") ||
    headAscii.startsWith("<?xml")
  ) {
    return {
      ok: false,
      error: "File ditolak: terdeteksi konten markup/skrip (SVG/HTML/XML) yang berpotensi berbahaya.",
    };
  }

  // 1. JPEG: FF D8 FF
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (isJpeg) {
    return { ok: true, detectedFormat: "image/jpeg" };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  if (isPng) {
    return { ok: true, detectedFormat: "image/png" };
  }

  // 3. WebP: "RIFF" (52 49 46 46) at 0..3 and "WEBP" (57 45 42 50) at 8..11
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (isWebp) {
    return { ok: true, detectedFormat: "image/webp" };
  }

  // 4. HEIC / HEIF: ISO BMFF "ftyp" (66 74 79 70) at offset 4..7
  const isFtyp =
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70;
  if (isFtyp) {
    const brand = Buffer.from(bytes.subarray(8, 12)).toString("ascii").toLowerCase();
    const allowedBrands = new Set([
      "heic",
      "heix",
      "hevc",
      "hevx",
      "heim",
      "heis",
      "mif1",
      "msf1",
      "avif",
    ]);
    if (allowedBrands.has(brand)) {
      return { ok: true, detectedFormat: "image/heic" };
    }
  }

  return {
    ok: false,
    error: `Header biner file tidak sesuai dengan format gambar yang diizinkan (${declaredMimeType}). Gunakan file foto JPEG, PNG, WebP, atau HEIC asli.`,
  };
}

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(self), camera=(self), microphone=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-XSS-Protection": "0",
});

export function applySecurityHeaders<T extends Response>(
  response: T,
  rateLimit?: RateLimitCheckResult
): T {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  if (rateLimit) {
    response.headers.set("X-RateLimit-Limit", String(rateLimit.limit));
    response.headers.set("X-RateLimit-Remaining", String(rateLimit.remaining));
    response.headers.set("X-RateLimit-Reset", String(rateLimit.resetSeconds));
  }
  return response;
}

/**
 * Scrubs sensitive internal tokens, keys, or connection strings from unexpected error messages.
 */
export function sanitizeServerError(
  err: unknown,
  fallbackMessage = "Terjadi kesalahan internal pada server."
): string {
  if (!(err instanceof Error) || !err.message) {
    return fallbackMessage;
  }
  const msg = err.message;
  // Redact potential API keys or JWT tokens if present in an error string
  const redacted = msg
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_GEMINI_KEY]")
    .replace(/gsk_[0-9A-Za-z]{20,}/g, "[REDACTED_GROQ_KEY]")
    .replace(/eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+/g, "[REDACTED_JWT]");
  return redacted;
}
