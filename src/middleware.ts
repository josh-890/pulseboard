import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { isSingleTenantMode } from "@/lib/tenants";

// Routes that don't require authentication
const PUBLIC_PATHS = ["/login", "/api/health"];
// "Public" here means "not behind the session cookie" — the agent endpoints do
// their own auth with ARCHIVE_API_KEY. Every agent prefix must be listed, or the
// middleware redirects the request to /login and the agent sees a 307 followed by
// a page of HTML instead of its endpoint. That is not a loud failure: it looks
// like a missing route, and it cost a full debugging round when
// /api/catalogue/ was added without this line.
const PUBLIC_PREFIXES = [
  "/_next/",
  "/favicon.ico",
  "/flags/",
  // Static icons used as CSS masks (2026-12-03: mother & daughter in the hero) — fetched without the session in
  // some contexts; behind the login they come back as the login page and the sign stays invisible
  "/icons/",
  // MediaPipe wasm and model for the pose tracer (2026-12-05) — static, fetched by the library itself
  "/mediapipe/",
  "/api/archive/",
  "/api/catalogue/",
];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip auth for public paths.
  // In multi-tenant mode, still try to inject x-tenant-id from the session cookie
  // if one is present — user-facing public routes (e.g. /api/archive/folders/search)
  // need the correct tenant even though they don't require authentication.
  // Sidecar/scanner callers have no session cookie and fall through to the default tenant.
  if (isPublicPath(pathname)) {
    if (!isSingleTenantMode()) {
      const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (sessionToken) {
        const session = await verifySessionToken(sessionToken);
        if (session) {
          const requestHeaders = new Headers(request.headers);
          requestHeaders.set("x-tenant-id", session.tenantId);
          return NextResponse.next({ request: { headers: requestHeaders } });
        }
      }
    }
    return NextResponse.next();
  }

  // Single-tenant mode: no auth required, set default tenant
  if (isSingleTenantMode()) {
    const response = NextResponse.next();
    response.headers.set("x-tenant-id", "default");
    return response;
  }

  // Multi-tenant mode: read session cookie
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const session = await verifySessionToken(sessionToken);
  if (!session) {
    // Invalid/expired session — clear cookie and redirect to login
    const response = NextResponse.redirect(new URL("/login", request.url));
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  // Set tenant ID header for downstream server components, actions, and routes
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-tenant-id", session.tenantId);

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    // Match all paths except static files
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
