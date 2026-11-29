import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import {
  HelpCircle,
  ClipboardCheck,
  BookOpen,
  FileSpreadsheet,
  MessageCircle,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import { requireAuth } from "@/shared/infrastructure/auth/auth-guard";
import { staffCapabilityService } from "@/shared/infrastructure/authorization/staff-capability-service";
import { AcademicShell } from "@/shared/components/shell/academic-shell";
import { getTenantEntitlement } from "@/shared/infrastructure/tenant/tenant-entitlement-service";

export const metadata: Metadata = {
  title: "Pusat Bantuan — Ruang Pintar",
  description: "Panduan singkat penggunaan dashboard, presensi, materi ajar, dan penilaian.",
};

const HELP_TOPICS = [
  {
    icon: ClipboardCheck,
    title: "Presensi Kilat & Sesi KBM",
    description:
      "Buka sesi mengajar dari Jadwal Mengajar atau gunakan tombol Presensi Kilat di Dashboard untuk mencatat kehadiran siswa secara langsung.",
    href: "/presensi-kelas",
    cta: "Buka Presensi Kelas",
  },
  {
    icon: BookOpen,
    title: "Materi, BAB, & Penugasan",
    description:
      "Susun lingkup materi, unggah modul PDF atau video, dan publikasikan tugas agar siswa langsung menerima notifikasi.",
    href: "/materi",
    cta: "Buka Materi Pembelajaran",
  },
  {
    icon: FileSpreadsheet,
    title: "Leger Nilai & Ketuntasan KKTP",
    description:
      "Nilai kosong tidak dihitung sebagai 0. Ketuntasan KKTP otomatis dihitung berdasarkan siswa yang sudah memiliki nilai akhir.",
    href: "/penilaian",
    cta: "Buka Buku Nilai",
  },
  {
    icon: ShieldCheck,
    title: "Keamanan Akun & Dukungan Teknis",
    description:
      "Pastikan selalu keluar melalui tombol Keluar setelah memakai perangkat bersama agar sesi sekolah Anda tetap aman.",
    href: "/dashboard",
    cta: "Kembali ke Dashboard",
  },
];

export default async function BantuanPage() {
  const user = await requireAuth();
  const staffCapabilities =
    user.peran_dasar === "SCHOOL_STAFF" || user.peran_dasar === "TEACHER"
      ? await staffCapabilityService.getUserCapabilities(user.id)
      : [];

  const entitlement = user.sekolah_id ? await getTenantEntitlement(user.sekolah_id) : null;

  return (
    <AcademicShell
      user={user}
      userCapabilities={staffCapabilities}
      isSubscribed={entitlement?.status === "ACTIVE"}
      breadcrumbItems={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pusat Bantuan" }]}
    >
      <div className="pt-2 sm:pt-4 w-full max-w-5xl mx-auto space-y-6 pb-12">
        <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/80 dark:border-white/15 p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 text-xs font-bold border border-blue-100 dark:border-blue-900/50">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Pusat Bantuan Ruang Pintar</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Panduan Cepat Operasional
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Temukan langkah ringkas penggunaan fitur utama atau hubungi tim dukungan Ruang Pintar
              bila membutuhkan pendampingan sekolah.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Dashboard</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HELP_TOPICS.map((topic) => {
            const Icon = topic.icon;
            return (
              <div
                key={topic.title}
                className="rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {topic.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {topic.description}
                  </p>
                </div>
                <Link
                  href={topic.href}
                  className="text-xs font-bold text-[#2563EB] dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  {topic.cta} &rarr;
                </Link>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
              Butuh Bantuan Langsung?
            </h2>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Hubungi admin layanan sekolah Ruang Pintar via WhatsApp untuk kendala teknis atau
              onboarding data siswa.
            </p>
          </div>
          <a
            href="https://wa.me/6289674080660?text=Halo%20Tim%20Ruang%20Pintar,%20saya%20membutuhkan%20bantuan%20operasional."
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shrink-0"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Chat Tim Dukungan</span>
          </a>
        </div>
      </div>
    </AcademicShell>
  );
}
