import { NextRequest, NextResponse } from "next/server";
import { SECURITY_HEADERS } from "@/lib/security";

// Max multipart request body allowed on /api/reports & /api/reports/[id]/status:
// 5 photos * 300 KB hard limit = 1.5 MB + form metadata -> 2.5 MB ceiling (well below Vercel 4.5 MB limit)
const MAX_MULTIPART_BODY_BYTES = Math.floor(2.5 * 1024 * 1024);

function isAllowedOrigin(origin: string | null, requestUrl: string): boolean {
  if (!origin) return true; // Same-origin or server-to-server request

  try {
    const reqOrigin = new URL(requestUrl).origin;
    if (origin === reqOrigin) return true;

    const parsedOrigin = new URL(origin);
    const host = parsedOrigin.hostname.toLowerCase();

    // Local development
    if (host === "localhost" || host === "127.0.0.1") {
      return true;
    }

    // Vercel Hobby / Preview & Firebase Hosting deployments (PRD v2.0 Section 5.1)
    if (host.endsWith(".vercel.app") || host.endsWith(".web.app") || host.endsWith(".firebaseapp.com")) {
      return true;
    }

    // Custom whitelist via ALLOWED_ORIGINS env var (comma-separated)
    const configuredOrigins = (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (configuredOrigins.includes(origin)) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigin = isAllowedOrigin(origin, request.url);

  // 1. Block disallowed cross-origin requests to API endpoints
  if (request.nextUrl.pathname.startsWith("/api/") && !allowedOrigin) {
    return NextResponse.json(
      {
        error: "Origin permintaan tidak diizinkan oleh kebijakan CORS SCOPE.",
        code: "CORS_ORIGIN_FORBIDDEN",
      },
      { status: 403, headers: SECURITY_HEADERS }
    );
  }

  // 2. Handle CORS preflight OPTIONS requests
  if (request.method === "OPTIONS" && request.nextUrl.pathname.startsWith("/api/")) {
    const preflightHeaders: Record<string, string> = {
      ...SECURITY_HEADERS,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Scope-Role, X-User-Role, X-Role, X-Admin-Token",
      "Access-Control-Max-Age": "86400",
    };
    if (origin && allowedOrigin) {
      preflightHeaders["Access-Control-Allow-Origin"] = origin;
      preflightHeaders["Vary"] = "Origin";
    }
    return new NextResponse(null, { status: 204, headers: preflightHeaders });
  }

  // 3. Early payload size guard before buffering body (protects Vercel serverless memory)
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    ["POST", "PUT", "PATCH"].includes(request.method)
  ) {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BODY_BYTES) {
        return NextResponse.json(
          {
            error:
              "Ukuran total permintaan melebihi batas maksimum 2,5 MB (maksimal 5 foto @ 300 KB). Mohon kompres foto terlebih dahulu.",
            code: "PAYLOAD_TOO_LARGE",
          },
          { status: 413, headers: SECURITY_HEADERS }
        );
      }
    }
  }

  const response = NextResponse.next();

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  if (origin && allowedOrigin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
  }

  return response;
}

export const config = {
  matcher: ["/api/:path*", "/((?!_next/static|_next/image|favicon.ico).*)"],
};
