"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authService } from "@/shared/infrastructure/auth/auth-service";
import { identityService } from "@/shared/infrastructure/auth/identity-service";
import { getCurrentUser } from "@/shared/infrastructure/auth/auth-guard";
import {
  getSessionCookieOptions,
  getExpiredSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/shared/lib/session";

export interface AuthActionResult {
  success: boolean;
  error?: string;
  mustChangePassword?: boolean;
  redirectUrl?: string;
}

/**
 * Server Action for User Login.
 */
export async function loginAction(
  _prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  try {
    const username = formData.get("username")?.toString() ?? "";
    const password = formData.get("password")?.toString() ?? "";
    const rememberMe = formData.get("remember") === "on" || formData.get("remember") === "true";

    if (!username.trim() || !password) {
      return {
        success: false,
        error: "Username dan kata sandi wajib diisi.",
      };
    }

    const reqHeaders = await headers();
    const ipAddress =
      reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      reqHeaders.get("x-real-ip") ||
      "127.0.0.1";
    const userAgent = reqHeaders.get("user-agent") || undefined;

    const result = await authService.loginWithCredentials({
      username,
      password,
      rememberMe,
      ipAddress,
      userAgent,
    });

    if (!result.success || !result.sessionToken || !result.user) {
      return {
        success: false,
        error: result.error ?? "Login gagal. Periksa kembali akun Anda.",
      };
    }

    // Set session cookie
    const cookieOptions = getSessionCookieOptions(result.sessionToken, rememberMe);
    const cookieStore = await cookies();
    cookieStore.set(cookieOptions.name, cookieOptions.value, {
      httpOnly: cookieOptions.httpOnly,
      secure: cookieOptions.secure,
      sameSite: cookieOptions.sameSite,
      path: cookieOptions.path,
      expires: cookieOptions.expires,
      maxAge: cookieOptions.maxAge,
    });

    if (result.user.harus_ganti_password) {
      return {
        success: true,
        mustChangePassword: true,
        redirectUrl: "/ganti-password",
      };
    }

    return {
      success: true,
      redirectUrl: "/dashboard",
    };
  } catch (error: unknown) {
    const err = error as { message?: string; code?: string };
    console.error("[loginAction] Unhandled exception during login:", err);

    const msg = err?.message || "";
    const isDbConfigError =
      msg.includes("datasource") ||
      msg.includes("DATABASE_URL") ||
      msg.includes("protocol") ||
      msg.includes("PrismaClientInitializationError");

    const isDbConnectionError =
      msg.includes("connect") ||
      msg.includes("Can't reach database") ||
      err?.code?.startsWith("P10") ||
      err?.code?.startsWith("P20");

    let userFriendlyError = msg
      ? `Terjadi kendala: ${msg.slice(0, 150)}`
      : "Terjadi kesalahan internal pada server. Silakan coba lagi beberapa saat lagi.";
    if (isDbConfigError) {
      userFriendlyError =
        "Basis data belum terkonfigurasi. Pastikan variabel database telah terdaftar.";
    } else if (isDbConnectionError) {
      userFriendlyError =
        "Tidak dapat terhubung ke server basis data. Periksa status koneksi jaringan atau URL database.";
    }

    return {
      success: false,
      error: userFriendlyError,
    };
  }
}

/**
 * Server Action for User Logout.
 */
export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (sessionToken) {
    try {
      await authService.revokeSession(sessionToken);
    } catch (error) {
      console.error("[LogoutAction] Gagal mencabut sesi di database:", error);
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

  redirect("/");
}

/**
 * Server Action for Mandatory or Voluntary Password Change.
 */
export async function changePasswordAction(
  _prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      success: false,
      error: "Sesi telah berakhir. Silakan login kembali.",
    };
  }

  const isMandatory = Boolean(user.harus_ganti_password);
  const oldPassword = formData.get("oldPassword")?.toString() ?? "";
  const newPassword = formData.get("newPassword")?.toString() ?? "";
  const confirmPassword = formData.get("confirmPassword")?.toString() ?? "";

  if ((!isMandatory && !oldPassword) || !newPassword || !confirmPassword) {
    return {
      success: false,
      error: "Semua kolom kata sandi wajib diisi.",
    };
  }

  if (newPassword !== confirmPassword) {
    return {
      success: false,
      error: "Konfirmasi kata sandi baru tidak cocok.",
    };
  }

  const reqHeaders = await headers();
  const ipAddress = reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const userAgent = reqHeaders.get("user-agent") || undefined;

  const result = await identityService.changePassword(
    user.id,
    oldPassword,
    newPassword,
    ipAddress,
    userAgent,
    { requireOldPassword: !isMandatory }
  );

  if (!result.success) {
    return {
      success: false,
      error: result.error ?? "Gagal mengubah kata sandi.",
    };
  }

  return {
    success: true,
    redirectUrl: "/dashboard",
  };
}
