import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authService } from "@/shared/infrastructure/auth/auth-service";
import { getExpiredSessionCookieOptions, SESSION_COOKIE_NAME } from "@/shared/lib/session";

function buildLandingRedirectUrl(request: Request): URL {
  const url = new URL("/", request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  if (forwardedHost) {
    url.host = forwardedHost;
  } else if (url.hostname === "0.0.0.0" || url.hostname === "::") {
    url.hostname = "localhost";
  }

  if (forwardedProto === "http" || forwardedProto === "https") {
    url.protocol = `${forwardedProto}:`;
  }

  return url;
}

async function performLogout(request: Request): Promise<NextResponse> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (sessionToken) {
    try {
      await authService.revokeSession(sessionToken);
    } catch (error) {
      console.error("[LogoutRoute] Gagal mencabut sesi di database:", error);
    }
  }

  const expiredOptions = getExpiredSessionCookieOptions();
  cookieStore.set(expiredOptions.name, expiredOptions.value, {
    httpOnly: expiredOptions.httpOnly,
    secure: expiredOptions.secure,
    sameSite: expiredOptions.sameSite,
    path: expiredOptions.path,
    expires: expiredOptions.expires,
    maxAge: expiredOptions.maxAge,
  });

  const response = NextResponse.redirect(buildLandingRedirectUrl(request), { status: 303 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: Request): Promise<NextResponse> {
  return performLogout(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return performLogout(request);
}
