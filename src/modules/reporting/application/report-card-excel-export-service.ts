/**
 * Ruang Pintar — Module M18: e-Rapor Kurikulum Merdeka Excel Export Service
 *
 * Menghasilkan dokumen Microsoft Excel (.xlsx) resmi untuk:
 * 1. e-Rapor Individual Siswa (untuk Siswa, Wali Murid, dan Wali Kelas)
 * 2. Rekapitulasi e-Rapor Satu Rombel (untuk Wali Kelas & Supervisi Sekolah)
 *
 * Invariant Canonical:
 * - Missing Grade ≠ Zero Grade (mapel tanpa nilai ditampilkan "-" dan tidak dihitung 0).
 * - Kompatibel dengan Node.js dan Cloudflare Workers via createExcelWorkbook().
 */

import type ExcelJS from "exceljs";
import {
  createExcelWorkbook,
  sanitizeExcelFilename,
  sanitizeWorksheetName,
} from "@/shared/lib/excel-workbook";
import { reportCardAggregationService } from "./report-card-aggregation-service";
import { ReportCardData } from "../domain/report-card-types";

export interface ReportCardExcelExportResult {
  filename: string;
  buffer: Buffer;
  base64: string;
}

const BORDER_THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin" },
  left: { style: "thin" },
  bottom: { style: "thin" },
  right: { style: "thin" },
};

const FONT_TITLE = { name: "Calibri", size: 13, bold: true };
const FONT_SUBTITLE = { name: "Calibri", size: 11, bold: true };
const FONT_HEADER = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
const FONT_REGULAR = { name: "Calibri", size: 10 };
const FONT_BOLD = { name: "Calibri", size: 10, bold: true };

/**
 * Mengekspor lembar e-Rapor Kurikulum Merdeka milik seorang siswa ke format Excel (.xlsx).
 */
export async function exportStudentReportCardToExcel(
  siswaId: string,
  sekolahId: string,
  prefetchedReport?: ReportCardData
): Promise<ReportCardExcelExportResult> {
  const report =
    prefetchedReport ??
    (await reportCardAggregationService.aggregateStudentReportCard(siswaId, sekolahId));

  const wb = await createExcelWorkbook();
  wb.creator = "Ruang Pintar — e-Rapor Kurikulum Merdeka";
  wb.created = new Date();
  wb.modified = new Date();

  const ws = wb.addWorksheet(sanitizeWorksheetName(`e-Rapor ${report.siswa.namaLengkap}`));
  ws.columns = [
    { width: 6 }, // A: No
    { width: 30 }, // B: Mata Pelajaran
    { width: 24 }, // C: Guru Pengampu
    { width: 9 }, // D: KKTP
    { width: 12 }, // E: Formatif
    { width: 12 }, // F: Sumatif
    { width: 12 }, // G: Nilai Akhir
    { width: 10 }, // H: Predikat
    { width: 14 }, // I: Status
    { width: 42 }, // J: Capaian Kompetensi
  ];

  // Judul KOP
  ws.mergeCells("A1:J1");
  ws.getCell("A1").value = report.sekolah.sekolahNama.toUpperCase();
  ws.getCell("A1").font = FONT_TITLE;
  ws.getCell("A1").alignment = { horizontal: "center", vertical: "middle" };

  ws.mergeCells("A2:J2");
  ws.getCell("A2").value = "LAPORAN HASIL BELAJAR (e-RAPOR KURIKULUM MERDEKA)";
  ws.getCell("A2").font = FONT_SUBTITLE;
  ws.getCell("A2").alignment = { horizontal: "center", vertical: "middle" };

  ws.mergeCells("A3:J3");
  ws.getCell("A3").value =
    `${report.siswa.semesterNama} • Tahun Pelajaran ${report.siswa.tahunAjaranNama}`;
  ws.getCell("A3").font = FONT_REGULAR;
  ws.getCell("A3").alignment = { horizontal: "center", vertical: "middle" };

  // Identitas Siswa
  const metaRows: Array<[string, string, string, string]> = [
    ["Nama Peserta Didik", report.siswa.namaLengkap, "Kelas / Rombel", report.siswa.rombelNama],
    [
      "NIS / NISN",
      `${report.siswa.nis || "-"} / ${report.siswa.nisn || "-"}`,
      "Status e-Rapor",
      report.status,
    ],
    [
      "Wali Kelas",
      report.siswa.waliKelasNama,
      "Rata-Rata Nilai",
      report.rerataKeseluruhan !== null ? String(report.rerataKeseluruhan) : "-",
    ],
  ];

  metaRows.forEach(([lk, lv, rk, rv], i) => {
    const r = 5 + i;
    ws.getCell(`A${r}`).value = lk;
    ws.getCell(`A${r}`).font = FONT_BOLD;
    ws.getCell(`C${r}`).value = `: ${lv}`;
    ws.getCell(`C${r}`).font = FONT_REGULAR;
    ws.getCell(`G${r}`).value = rk;
    ws.getCell(`G${r}`).font = FONT_BOLD;
    ws.getCell(`I${r}`).value = `: ${rv}`;
    ws.getCell(`I${r}`).font = FONT_REGULAR;
  });

  // Header Tabel Nilai Mapel
  const headerRowNum = 9;
  const headers = [
    "No",
    "Mata Pelajaran",
    "Guru Pengampu",
    "KKTP",
    "Formatif",
    "Sumatif",
    "Nilai Akhir",
    "Predikat",
    "Ketuntasan",
    "Capaian Kompetensi",
  ];
  const headerRow = ws.getRow(headerRowNum);
  headerRow.height = 24;
  headers.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.font = FONT_HEADER;
    cell.border = BORDER_THIN;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  // Baris Mata Pelajaran (Missing Grade ≠ Zero Grade)
  report.mataPelajaranList.forEach((m, idx) => {
    const r = headerRowNum + 1 + idx;
    const row = ws.getRow(r);
    const capaianParts = [m.deskripsiCapaianTertinggi, m.deskripsiPerluPeningkatan]
      .filter(Boolean)
      .join(" | ");

    const values: Array<string | number> = [
      idx + 1,
      m.mataPelajaranNama,
      m.guruNama,
      m.kktp,
      m.rerataFormatif !== null ? m.rerataFormatif : "-",
      m.rerataSumatif !== null ? m.rerataSumatif : "-",
      m.nilaiAkhir !== null ? m.nilaiAkhir : "-",
      m.predikat,
      m.nilaiAkhir === null ? "Belum Dinilai" : m.isTuntas ? "Tuntas" : "Perlu Bimbingan",
      capaianParts || "-",
    ];

    values.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = cIdx === 6 ? FONT_BOLD : FONT_REGULAR;
      cell.border = BORDER_THIN;
      cell.alignment =
        cIdx === 1 || cIdx === 2 || cIdx === 9
          ? { horizontal: "left", vertical: "middle", wrapText: true }
          : { horizontal: "center", vertical: "middle" };
    });
  });

  // Presensi & Catatan Wali Kelas
  let cursor = headerRowNum + 2 + report.mataPelajaranList.length;
  ws.getCell(`A${cursor}`).value = "Ketidakhadiran Semester";
  ws.getCell(`A${cursor}`).font = FONT_BOLD;
  ws.getCell(`C${cursor}`).value =
    `Sakit: ${report.presensi.sakit} hari  |  Izin: ${report.presensi.izin} hari  |  Tanpa Keterangan: ${report.presensi.tanpaKeterangan} hari`;
  ws.getCell(`C${cursor}`).font = FONT_REGULAR;

  cursor += 2;
  ws.getCell(`A${cursor}`).value = "Catatan Wali Kelas";
  ws.getCell(`A${cursor}`).font = FONT_BOLD;
  ws.mergeCells(`C${cursor}:J${cursor}`);
  ws.getCell(`C${cursor}`).value = report.catatanWaliKelas || "-";
  ws.getCell(`C${cursor}`).font = FONT_REGULAR;
  ws.getCell(`C${cursor}`).alignment = { wrapText: true };

  cursor += 1;
  ws.getCell(`A${cursor}`).value = "Saran Tindak Lanjut";
  ws.getCell(`A${cursor}`).font = FONT_BOLD;
  ws.mergeCells(`C${cursor}:J${cursor}`);
  ws.getCell(`C${cursor}`).value = report.saranTindakLanjut || "-";
  ws.getCell(`C${cursor}`).font = FONT_REGULAR;
  ws.getCell(`C${cursor}`).alignment = { wrapText: true };

  // Ekstrakurikuler
  if (report.ekstrakurikuler.length > 0) {
    cursor += 2;
    ws.getCell(`A${cursor}`).value = "Ekstrakurikuler";
    ws.getCell(`A${cursor}`).font = FONT_BOLD;
    report.ekstrakurikuler.forEach((eks) => {
      cursor += 1;
      ws.getCell(`B${cursor}`).value = eks.nama;
      ws.getCell(`B${cursor}`).font = FONT_BOLD;
      ws.getCell(`C${cursor}`).value =
        `${eks.predikat}${eks.deskripsi ? ` — ${eks.deskripsi}` : ""}`;
      ws.getCell(`C${cursor}`).font = FONT_REGULAR;
    });
  }

  // Pengesahan
  cursor += 3;
  ws.getCell(`B${cursor}`).value = `Mengetahui, Kepala ${report.sekolah.sekolahNama}`;
  ws.getCell(`B${cursor}`).font = FONT_REGULAR;
  ws.getCell(`H${cursor}`).value = "Wali Kelas,";
  ws.getCell(`H${cursor}`).font = FONT_REGULAR;

  cursor += 4;
  ws.getCell(`B${cursor}`).value = report.sekolah.kepalaSekolahNama;
  ws.getCell(`B${cursor}`).font = FONT_BOLD;
  ws.getCell(`H${cursor}`).value = report.siswa.waliKelasNama;
  ws.getCell(`H${cursor}`).font = FONT_BOLD;

  const rawBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(rawBuffer as ArrayBuffer);
  const base64 = buffer.toString("base64");
  const filename = sanitizeExcelFilename(
    `eRapor_${report.siswa.namaLengkap}_${report.siswa.rombelNama}.xlsx`
  );

  return { filename, buffer, base64 };
}

/**
 * Mengekspor Rekap e-Rapor seluruh siswa pada satu rombel ke format Excel (.xlsx) untuk Wali Kelas.
 */
export async function exportRombelReportCardsToExcel(
  rombelId: string,
  sekolahId: string
): Promise<ReportCardExcelExportResult> {
  const overview = await reportCardAggregationService.getRombelReportCardOverview(
    rombelId,
    sekolahId
  );

  // Agregasi detail per siswa agar nilai mapel tersaji di leger rapor rombel
  const detailedReports = await Promise.all(
    overview.siswaList.map((s) =>
      reportCardAggregationService.aggregateStudentReportCard(s.siswaId, sekolahId)
    )
  );

  const wb = await createExcelWorkbook();
  wb.creator = "Ruang Pintar — Rekap e-Rapor Wali Kelas";
  wb.created = new Date();
  wb.modified = new Date();

  const subjectNames: string[] = [];
  if (detailedReports[0]?.mataPelajaranList) {
    for (const m of detailedReports[0].mataPelajaranList) {
      subjectNames.push(m.mataPelajaranNama);
    }
  }

  // SHEET 1: REKAP NILAI RAPOR ROMBEL
  const ws = wb.addWorksheet(sanitizeWorksheetName(`Rekap Rapor ${overview.rombelNama}`));
  ws.columns = [
    { width: 6 }, // No
    { width: 14 }, // NIS
    { width: 15 }, // NISN
    { width: 32 }, // Nama Siswa
    ...subjectNames.map(() => ({ width: 14 })),
    { width: 13 }, // Rerata
    { width: 14 }, // Tuntas
    { width: 8 }, // S
    { width: 8 }, // I
    { width: 8 }, // A
    { width: 14 }, // Status Rapor
  ];

  const totalCols = 10 + subjectNames.length;
  ws.mergeCells(1, 1, 1, totalCols);
  ws.getCell(1, 1).value =
    `REKAPITULASI e-RAPOR KURIKULUM MERDEKA — KELAS ${overview.rombelNama.toUpperCase()}`;
  ws.getCell(1, 1).font = FONT_TITLE;
  ws.getCell(1, 1).alignment = { horizontal: "center", vertical: "middle" };

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getCell(2, 1).value =
    `Wali Kelas: ${overview.waliKelasNama}  |  ${overview.semesterNama}  |  Tahun Pelajaran ${overview.tahunAjaranNama}`;
  ws.getCell(2, 1).font = FONT_REGULAR;
  ws.getCell(2, 1).alignment = { horizontal: "center", vertical: "middle" };

  const headers = [
    "No",
    "NIS",
    "NISN",
    "Nama Peserta Didik",
    ...subjectNames,
    "Rata-Rata",
    "Tuntas",
    "S",
    "I",
    "A",
    "Status Rapor",
  ];
  const headerRow = ws.getRow(4);
  headerRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = FONT_HEADER;
    cell.border = BORDER_THIN;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  overview.siswaList.forEach((siswa, idx) => {
    const detail = detailedReports[idx];
    const row = ws.getRow(5 + idx);
    const scoreMap = new Map(
      (detail?.mataPelajaranList || []).map((m) => [m.mataPelajaranNama, m.nilaiAkhir])
    );

    const rowValues: Array<string | number> = [
      siswa.nomorAbsen || idx + 1,
      siswa.nis || "-",
      siswa.nisn || "-",
      siswa.namaLengkap,
      ...subjectNames.map((name) => {
        const val = scoreMap.get(name);
        return val !== null && val !== undefined ? val : "-";
      }),
      siswa.rerataNilai !== null ? siswa.rerataNilai : "-",
      `${detail?.totalMapelTuntas ?? 0}/${detail?.totalMapel ?? subjectNames.length}`,
      siswa.presensi.sakit,
      siswa.presensi.izin,
      siswa.presensi.tanpaKeterangan,
      siswa.statusRapor,
    ];

    rowValues.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = FONT_REGULAR;
      cell.border = BORDER_THIN;
      cell.alignment =
        cIdx === 3
          ? { horizontal: "left", vertical: "middle" }
          : { horizontal: "center", vertical: "middle" };
    });
  });

  // SHEET 2: CATATAN WALI KELAS & EKSTRAKURIKULER
  const wsNotes = wb.addWorksheet("Catatan & Ekskul");
  wsNotes.columns = [
    { width: 6 },
    { width: 32 },
    { width: 16 },
    { width: 45 },
    { width: 40 },
    { width: 36 },
  ];
  const noteHeaders = [
    "No",
    "Nama Peserta Didik",
    "Status Rapor",
    "Catatan Wali Kelas",
    "Saran Tindak Lanjut",
    "Ekstrakurikuler",
  ];
  const noteHeaderRow = wsNotes.getRow(1);
  noteHeaderRow.height = 24;
  noteHeaders.forEach((h, idx) => {
    const cell = noteHeaderRow.getCell(idx + 1);
    cell.value = h;
    cell.font = FONT_HEADER;
    cell.border = BORDER_THIN;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  detailedReports.forEach((rep, idx) => {
    const row = wsNotes.getRow(2 + idx);
    const ekskulText =
      rep.ekstrakurikuler.length > 0
        ? rep.ekstrakurikuler.map((e) => `${e.nama} (${e.predikat})`).join("; ")
        : "-";
    [
      rep.siswa.nomorAbsen || idx + 1,
      rep.siswa.namaLengkap,
      rep.status,
      rep.catatanWaliKelas || "-",
      rep.saranTindakLanjut || "-",
      ekskulText,
    ].forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = FONT_REGULAR;
      cell.border = BORDER_THIN;
      cell.alignment = {
        horizontal: cIdx === 0 || cIdx === 2 ? "center" : "left",
        vertical: "middle",
        wrapText: true,
      };
    });
  });

  const rawBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(rawBuffer as ArrayBuffer);
  const base64 = buffer.toString("base64");
  const filename = sanitizeExcelFilename(`Rekap_eRapor_${overview.rombelNama}.xlsx`);

  return { filename, buffer, base64 };
}
