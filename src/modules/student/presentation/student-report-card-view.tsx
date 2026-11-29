"use client";

/**
 * Ruang Pintar — Student Report Card View (Phase 15 / M15)
 *
 * Buku Nilai & Kompilasi e-Rapor Resmi Kurikulum Merdeka (Academic Glass UI v1.2):
 * - Hero Cockpit Banner dengan Pop-Out Mascot 3D & CTA Cetak Rapor Tunggal
 * - 4-Card Academic KPI Strip + Grafik Capaian & Ringkasan Wali Kelas
 * - Tab 1: Kompilasi Rapor Semester (Search, Filter Status Nilai, Desktop Table + Mobile Card List)
 * - Tab 2: Rincian Seluruh Nilai Asesmen Terpublikasi (Strict Non-Leakage of Drafts)
 * - Dukungan penuh Light Mode & Dark Mode
 */

import React, { useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Award,
  Download,
  FileSpreadsheet,
  Filter,
  GraduationCap,
  Loader2,
  Printer,
  Search,
  X,
} from "lucide-react";
import { downloadExcelFromEndpoint } from "@/shared/lib/download-file";
import { Input } from "@/shared/components/ui/input";
import { Button } from "@/shared/components/ui/button";
import {
  StudentReportCardCompilation,
  StudentPublishedGradeItem,
} from "../domain/student-experience-types";
import { ReportCardPrintModal } from "./report-card-print-modal";
import { StudentGradesKpiStrip, StudentGradesAnalyticsRow } from "./student-grades-overview-cards";

export interface StudentReportCardViewProps {
  reportCard: StudentReportCardCompilation;
  grades: StudentPublishedGradeItem[];
}

export function StudentReportCardView({ reportCard, grades }: StudentReportCardViewProps) {
  const [activeTab, setActiveTab] = useState<"rapor" | "rincian">("rapor");
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [isDownloadingExcel, setIsDownloadingExcel] = useState<boolean>(false);

  // Filter Kompilasi Rapor
  const [subjectSearch, setSubjectSearch] = useState("");
  const [subjectStatusFilter, setSubjectStatusFilter] = useState<"SEMUA" | "DINILAI" | "BELUM">(
    "SEMUA"
  );

  // Filter Rincian Asesmen
  const [gradeSearch, setGradeSearch] = useState("");
  const [gradeCategoryFilter, setGradeCategoryFilter] = useState<string>("SEMUA");

  const {
    siswa,
    sekolahNama,
    tahunAjaran,
    semester,
    mataPelajaranList,
    rerataKeseluruhan,
    presensi,
    catatanWaliKelas,
  } = reportCard;

  const totalMapelDinilai = mataPelajaranList.filter((m) => m.nilaiAkhir !== null).length;
  const totalMapelBelum = mataPelajaranList.length - totalMapelDinilai;
  const tuntasCount = mataPelajaranList.filter((m) => m.isTuntas).length;
  const persentaseTuntas =
    totalMapelDinilai > 0 ? Math.round((tuntasCount / totalMapelDinilai) * 100) : 0;

  const tabs = [
    {
      id: "rapor" as const,
      label: "Kompilasi e-Rapor Semester",
      shortLabel: "e-Rapor",
      icon: FileSpreadsheet,
    },
    {
      id: "rincian" as const,
      label: `Rincian Asesmen Terpublikasi (${grades.length})`,
      shortLabel: `Asesmen (${grades.length})`,
      icon: Award,
    },
  ];

  // Filter & prioritas urutan mata pelajaran (mapel yang sudah memiliki nilai tampil lebih dulu)
  const filteredSubjects = useMemo(() => {
    const query = subjectSearch.trim().toLowerCase();
    const filtered = mataPelajaranList.filter((m) => {
      const matchesQuery =
        !query ||
        m.mataPelajaranNama.toLowerCase().includes(query) ||
        m.guruNama.toLowerCase().includes(query);
      if (!matchesQuery) return false;

      if (subjectStatusFilter === "DINILAI") return m.nilaiAkhir !== null;
      if (subjectStatusFilter === "BELUM") return m.nilaiAkhir === null;
      return true;
    });

    if (subjectStatusFilter === "SEMUA") {
      return [...filtered].sort((a, b) => {
        const aRated = a.nilaiAkhir !== null ? 0 : 1;
        const bRated = b.nilaiAkhir !== null ? 0 : 1;
        return aRated - bRated;
      });
    }

    return filtered;
  }, [mataPelajaranList, subjectSearch, subjectStatusFilter]);

  // Filtered individual published grades
  const filteredGrades = useMemo(() => {
    const query = gradeSearch.trim().toLowerCase();
    return grades.filter((g) => {
      const matchSearch =
        !query ||
        g.judulAsesmen.toLowerCase().includes(query) ||
        g.mataPelajaranNama.toLowerCase().includes(query) ||
        g.guruNama.toLowerCase().includes(query) ||
        (g.tpDeskripsi && g.tpDeskripsi.toLowerCase().includes(query));

      if (!matchSearch) return false;

      if (gradeCategoryFilter !== "SEMUA") {
        return g.kategori === gradeCategoryFilter;
      }

      return true;
    });
  }, [grades, gradeSearch, gradeCategoryFilter]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 sm:space-y-6 pb-12 pt-1.5 sm:pt-2.5">
      {/* 1. HERO COCKPIT BANNER (Academic Glass UI v1.2) */}
      <div className="rounded-[32px] bg-white/65 dark:bg-slate-900/65 backdrop-blur-[24px] border border-white/80 dark:border-white/20 p-5 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.06)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.4)] relative overflow-hidden md:overflow-visible flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="absolute top-0 right-1/4 w-72 h-44 bg-blue-500/10 dark:bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-3.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 flex-wrap">
            <Link
              href="/dashboard"
              className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors font-medium"
            >
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-900 dark:text-slate-100 font-bold">
              Buku Nilai &amp; Rapor
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="text-slate-500 dark:text-slate-400 font-medium">{tahunAjaran}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50/80 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 text-xs font-mono font-bold border border-blue-100 dark:border-blue-900/50 whitespace-nowrap">
              <GraduationCap className="h-3.5 w-3.5 shrink-0" />
              <span>e-Rapor Kurikulum Merdeka</span>
            </span>
            <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
              {siswa.rombelNama} • {semester}
            </span>
            {siswa.nis && (
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                NIS: {siswa.nis}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <h1 className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
              Buku Nilai &amp; e-Rapor Siswa
            </h1>
            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed max-w-[65ch]">
              {sekolahNama} — Pantau rekap capaian kompetensi formatif dan sumatif, ketuntasan KKTP,
              serta unduh lembar rapor resmi semester aktif.
            </p>
          </div>

          <div className="pt-1 flex items-center gap-3 flex-wrap">
            <Button
              type="button"
              variant="cobalt"
              onClick={() => setIsPrintModalOpen(true)}
              className="rounded-xl font-bold text-xs sm:text-sm px-5 py-2.5 active:scale-[0.98] whitespace-nowrap"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>Cetak Lembar Rapor Resmi</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isDownloadingExcel}
              onClick={async () => {
                setIsDownloadingExcel(true);
                try {
                  const res = await downloadExcelFromEndpoint(
                    `/api/export/rapor?siswaId=${encodeURIComponent(siswa.siswaId)}`,
                    `eRapor_${siswa.namaLengkap}_${siswa.rombelNama}.xlsx`
                  );
                  if (!res.success) {
                    alert(res.message || "Gagal mengunduh e-Rapor Excel.");
                  }
                } catch (err) {
                  alert(err instanceof Error ? err.message : "Gagal mengunduh e-Rapor Excel.");
                } finally {
                  setIsDownloadingExcel(false);
                }
              }}
              className="rounded-xl font-bold text-xs sm:text-sm px-4 py-2.5 border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 active:scale-[0.98] whitespace-nowrap"
            >
              {isDownloadingExcel ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Download className="h-4 w-4 shrink-0" />
              )}
              <span>{isDownloadingExcel ? "Menyiapkan Excel..." : "Unduh Excel (.xlsx)"}</span>
            </Button>
          </div>
        </div>

        {/* Right 3D Astronaut Mascot (Pop-out Effect matching Teacher & Student Dashboard) */}
        <div className="hidden md:flex relative shrink-0 w-56 lg:w-64 h-48 lg:h-56 -mt-16 lg:-mt-20 -mb-6 mx-auto md:mr-2 pointer-events-none select-none items-end justify-center z-20">
          <Image
            src="/images/illustrations/astronaut-floating-books-3d.png"
            alt="Ilustrasi Buku Nilai Ruang Pintar"
            fill
            sizes="(max-width: 1024px) 224px, 256px"
            priority
            className="object-contain object-bottom drop-shadow-[0_20px_25px_rgba(0,0,0,0.18)] dark:drop-shadow-[0_20px_35px_rgba(37,99,235,0.35)]"
          />
        </div>
      </div>

      {/* 2. TOP 4 ACADEMIC KPI CARDS */}
      <StudentGradesKpiStrip
        rerataKeseluruhan={rerataKeseluruhan}
        totalMapelDinilai={totalMapelDinilai}
        totalMapel={mataPelajaranList.length}
        persentaseTuntas={persentaseTuntas}
        tuntasCount={tuntasCount}
        presensi={presensi}
      />

      {/* 3. DUAL-METRIC ANALYTICS & WALI KELAS ROW */}
      <StudentGradesAnalyticsRow
        mataPelajaranList={mataPelajaranList}
        semester={semester}
        waliKelasNama={siswa.waliKelasNama}
        catatanWaliKelas={catatanWaliKelas}
      />

      {/* 4. MAIN TABS NAVIGATION */}
      <div className="space-y-5">
        <div className="rounded-2xl sm:rounded-3xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200/80 dark:border-white/15 p-1.5 shadow-xs">
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-[#2563EB] text-white shadow-md shadow-blue-500/20"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: KOMPILASI e-RAPOR SEMESTER */}
        {/* ========================================================================= */}
        {activeTab === "rapor" && (
          <div className="rounded-[28px] bg-white/70 dark:bg-slate-900/70 backdrop-blur-[16px] border border-white/80 dark:border-white/15 p-5 sm:p-6 shadow-[0_12px_36px_rgba(0,0,0,0.04)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.35)] space-y-4">
            {/* Header & Filter Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="font-mono text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Tabel Hasil Pembelajaran Mata Pelajaran
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Kurikulum Merdeka • Kelas {siswa.rombelNama} • Tahun Ajaran {tahunAjaran}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    inputSize="sm"
                    placeholder="Cari mapel atau guru..."
                    value={subjectSearch}
                    onChange={(e) => setSubjectSearch(e.target.value)}
                    className="pl-8 pr-8 rounded-xl bg-slate-50/80 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
                  />
                  {subjectSearch && (
                    <button
                      type="button"
                      onClick={() => setSubjectSearch("")}
                      aria-label="Hapus pencarian mapel"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
                  {(
                    [
                      ["SEMUA", `Semua (${mataPelajaranList.length})`],
                      ["DINILAI", `Dinilai (${totalMapelDinilai})`],
                      ["BELUM", `Belum (${totalMapelBelum})`],
                    ] as const
                  ).map(([val, label]) => {
                    const isSelected = subjectStatusFilter === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSubjectStatusFilter(val)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap border ${
                          isSelected
                            ? "bg-[#2563EB] text-white border-[#2563EB] shadow-2xs font-bold"
                            : "bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filteredSubjects.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <FileSpreadsheet className="h-9 w-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  Tidak ada mata pelajaran yang sesuai filter
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ubah kata kunci pencarian atau pilih filter &ldquo;Semua&rdquo; untuk menampilkan
                  seluruh mata pelajaran.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/60 dark:bg-slate-950/40">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200/90 dark:border-slate-800">
                      <tr>
                        <th className="py-3.5 px-3 text-center w-12">No</th>
                        <th className="py-3.5 px-4">Mata Pelajaran</th>
                        <th className="py-3.5 px-3 text-center w-16">KKTP</th>
                        <th className="py-3.5 px-3 text-center w-20">Formatif</th>
                        <th className="py-3.5 px-3 text-center w-20">Sumatif</th>
                        <th className="py-3.5 px-3 text-center w-24">Nilai Akhir</th>
                        <th className="py-3.5 px-3 text-center w-20">Predikat</th>
                        <th className="py-3.5 px-4">Deskripsi Capaian Kompetensi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filteredSubjects.map((mapel, idx) => {
                        const hasGrade = mapel.nilaiAkhir !== null;
                        return (
                          <tr
                            key={`${mapel.mataPelajaranId}-${idx}`}
                            className={`transition-colors ${
                              hasGrade
                                ? "bg-blue-50/30 dark:bg-blue-950/15 hover:bg-blue-50/60 dark:hover:bg-blue-950/30"
                                : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                            }`}
                          >
                            <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                                  {mapel.mataPelajaranNama}
                                </p>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {mapel.guruNama}
                              </p>
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono font-semibold text-slate-600 dark:text-slate-300">
                              {mapel.kkmKktp}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">
                              {mapel.rerataFormatif !== null ? mapel.rerataFormatif : "-"}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono text-slate-700 dark:text-slate-300">
                              {mapel.rerataSumatif !== null ? mapel.rerataSumatif : "-"}
                            </td>
                            <td className="py-3.5 px-3 text-center">
                              <span
                                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-extrabold inline-block border ${
                                  !hasGrade
                                    ? "bg-slate-50 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700"
                                    : mapel.isTuntas
                                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                      : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                                }`}
                              >
                                {hasGrade ? mapel.nilaiAkhir : "-"}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono font-extrabold text-[#2563EB] dark:text-blue-400">
                              {mapel.predikat}
                            </td>
                            <td className="py-3.5 px-4 text-[11px] max-w-xs leading-relaxed">
                              <p
                                className={
                                  hasGrade
                                    ? "font-medium text-slate-800 dark:text-slate-200"
                                    : "text-slate-400 dark:text-slate-500"
                                }
                              >
                                {mapel.deskripsiCapaianTertinggi}
                              </p>
                              {mapel.deskripsiPerluPeningkatan &&
                                mapel.deskripsiPerluPeningkatan !== "-" && (
                                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                                    {mapel.deskripsiPerluPeningkatan}
                                  </p>
                                )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List View */}
                <div className="md:hidden space-y-3">
                  {filteredSubjects.map((mapel, idx) => {
                    const hasGrade = mapel.nilaiAkhir !== null;
                    return (
                      <div
                        key={`${mapel.mataPelajaranId}-${idx}`}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          hasGrade
                            ? "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/80 dark:border-blue-800/40"
                            : "bg-white/60 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] font-bold text-slate-400 dark:text-slate-500">
                              #{idx + 1}
                            </span>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {mapel.mataPelajaranNama}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {mapel.guruNama}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-lg font-mono text-xs font-extrabold border ${
                                !hasGrade
                                  ? "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700"
                                  : mapel.isTuntas
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                    : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                              }`}
                            >
                              {hasGrade ? mapel.nilaiAkhir : "-"}
                            </span>
                            <span className="px-2 py-1 rounded-lg font-mono text-xs font-extrabold bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 border border-blue-100 dark:border-blue-900/50">
                              {mapel.predikat}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/50">
                            <span className="text-[10px] text-slate-400 block">KKTP</span>
                            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                              {mapel.kkmKktp}
                            </span>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/50">
                            <span className="text-[10px] text-slate-400 block">Formatif</span>
                            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                              {mapel.rerataFormatif !== null ? mapel.rerataFormatif : "-"}
                            </span>
                          </div>
                          <div className="p-2 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/50">
                            <span className="text-[10px] text-slate-400 block">Sumatif</span>
                            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                              {mapel.rerataSumatif !== null ? mapel.rerataSumatif : "-"}
                            </span>
                          </div>
                        </div>

                        <p
                          className={`text-xs leading-relaxed ${
                            hasGrade
                              ? "text-slate-700 dark:text-slate-300"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {mapel.deskripsiCapaianTertinggi}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: RINCIAN NILAI ASESMEN TERPUBLIKASI */}
        {/* ========================================================================= */}
        {activeTab === "rincian" && (
          <div className="space-y-4">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/80 dark:border-white/15 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  inputSize="default"
                  placeholder="Cari asesmen berdasarkan judul, topik TP, atau mata pelajaran..."
                  value={gradeSearch}
                  onChange={(e) => setGradeSearch(e.target.value)}
                  className="pl-10 pr-9 rounded-xl border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-xs sm:text-sm"
                />
                {gradeSearch && (
                  <button
                    type="button"
                    onClick={() => setGradeSearch("")}
                    aria-label="Hapus pencarian asesmen"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mr-1">
                  <Filter className="h-3.5 w-3.5 text-slate-400" /> Kategori:
                </span>
                {(
                  [
                    ["SEMUA", "Semua"],
                    ["FORMATIF", "Formatif"],
                    ["SUMATIF", "Sumatif"],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGradeCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border whitespace-nowrap ${
                      gradeCategoryFilter === cat
                        ? "bg-[#2563EB] text-white border-[#2563EB] shadow-2xs"
                        : "bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredGrades.length === 0 ? (
              <div className="py-12 px-4 text-center rounded-[28px] bg-white/70 dark:bg-slate-900/70 backdrop-blur-[16px] border border-white/80 dark:border-white/15 shadow-xs space-y-2.5">
                <Award className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <h3 className="font-mono text-sm font-bold text-slate-800 dark:text-slate-200">
                  Tidak Ada Nilai Asesmen Terpublikasi
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Sesuai aturan sistem, hanya nilai asesmen yang telah dirilis resmi oleh guru yang
                  akan ditampilkan di portal ini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredGrades.map((g, idx) => (
                  <div
                    key={`${g.asesmenId}-${idx}`}
                    className="p-5 rounded-3xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-[16px] border border-white/80 dark:border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.03)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.28)] hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 border border-blue-100 dark:border-blue-900/50 text-[11px] font-bold truncate max-w-[190px]">
                          {g.mataPelajaranNama}
                        </span>
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          {g.kategori}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight line-clamp-2">
                          {g.judulAsesmen}
                        </h3>
                        {g.tpDeskripsi && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                            {g.tpKode ? `${g.tpKode} • ` : ""}
                            {g.tpDeskripsi}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                          Guru: {g.guruNama}
                        </p>
                      </div>

                      {g.capaianKompetensi && (
                        <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-100 dark:border-emerald-900/50 leading-snug">
                          {g.capaianKompetensi}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        KKTP:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">{g.kkmKktp}</strong>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-base font-extrabold px-3 py-1 rounded-xl border ${
                            g.isTuntas
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                              : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                          }`}
                        >
                          {g.nilaiAngka !== null ? g.nilaiAngka : "-"}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                          ({g.nilaiHuruf || "-"})
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Cetak Rapor Resmi */}
      <ReportCardPrintModal
        reportCard={reportCard}
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
      />
    </div>
  );
}
