import { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { requireAuth } from "@/shared/infrastructure/auth/auth-guard";
import { checkPermission } from "@/shared/infrastructure/authorization/authz-guard";
import { staffCapabilityService } from "@/shared/infrastructure/authorization/staff-capability-service";
import { AcademicShell } from "@/shared/components/shell/academic-shell";
import { integrationService } from "@/modules/integration/application/integration-service";
import { IntegrationPortalView } from "@/modules/integration/presentation/integration-portal-view";

export const metadata: Metadata = {
  title: "Pusat Integrasi & Layanan Eksternal — Ruang Pintar",
  description:
    "Manajemen adapter WhatsApp, Push Notification, Email Gateway, Cloud Storage, dan Webhook Event Hub sekolah.",
};

export default async function IntegrasiPage() {
  const user = await requireAuth();

  if (!user.sekolah_id) {
    redirect("/dashboard");
  }

  const staffCapabilities =
    user.peran_dasar === "SCHOOL_STAFF" || user.peran_dasar === "TEACHER"
      ? await staffCapabilityService.getUserCapabilities(user.id)
      : [];

  const isSuperAdmin = user.peran_dasar === "SUPER_ADMIN";
  const canViewIntegration =
    isSuperAdmin || (await checkPermission("integration.view", { sekolah_id: user.sekolah_id }));

  if (!canViewIntegration) {
    return (
      <AcademicShell
        user={user}
        userCapabilities={staffCapabilities}
        breadcrumbItems={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pusat Integrasi", href: "/integrasi", isCurrent: true },
        ]}
      >
        <div className="max-w-xl mx-auto mt-10 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/15 p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Akses Halaman Dibatasi
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Pusat Integrasi &amp; Gateway hanya dapat diakses oleh Administrator Sistem atau
              Operator Sekolah yang berwenang.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Dashboard</span>
          </Link>
        </div>
      </AcademicShell>
    );
  }

  const overview = await integrationService.getIntegrationOverview(user.sekolah_id);

  return (
    <AcademicShell
      user={user}
      userCapabilities={staffCapabilities}
      breadcrumbItems={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Pusat Integrasi", href: "/integrasi", isCurrent: true },
      ]}
    >
      <IntegrationPortalView initialData={overview} />
    </AcademicShell>
  );
}
