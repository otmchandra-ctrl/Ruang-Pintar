import { describe, it, expect, vi } from "vitest";
import ExcelJS from "exceljs";
import {
  createExcelWorkbook,
  sanitizeExcelFilename,
  sanitizeWorksheetName,
} from "@/shared/lib/excel-workbook";
import { exportStudentReportCardToExcel } from "@/modules/reporting/application/report-card-excel-export-service";
import type { ReportCardData } from "@/modules/reporting/domain/report-card-types";

describe("Excel Workbook Compatibility & e-Rapor Excel Export", () => {
  it("sanitizes worksheet names and filenames cleanly", () => {
    expect(sanitizeWorksheetName("X RPL / 1 : Sesi [A]?*")).toBe("X RPL - 1 - Sesi -A---");
    expect(
      sanitizeWorksheetName("NamaKelasSangatPanjangSekaliLebihDariTigaPuluhSatuKarakter").length
    ).toBeLessThanOrEqual(31);
    expect(sanitizeExcelFilename("eRapor / Andi : XI RPL?.xlsx")).toBe("eRapor_Andi_XI_RPL_.xlsx");
  });

  it("builds valid multi-sheet Excel workbooks via Cloudflare-compatible createExcelWorkbook", async () => {
    const wb = await createExcelWorkbook();
    const ws = wb.addWorksheet("Uji Coba");
    ws.getCell("A1").value = "Ruang Pintar";
    ws.getCell("B1").value = { formula: "10+20" };

    const raw = await wb.xlsx.writeBuffer();
    expect(raw.byteLength).toBeGreaterThan(1000);

    const parsed = new ExcelJS.Workbook();
    await parsed.xlsx.load(raw);
    expect(parsed.getWorksheet("Uji Coba")?.getCell("A1").value).toBe("Ruang Pintar");
  });

  it("exports student e-Rapor Excel preserving Missing Grade ≠ Zero Grade invariant", async () => {
    const mockReport: ReportCardData = {
      id: "RPR_01",
      status: "PUBLISHED",
      sekolah: {
        sekolahId: "SCH_01",
        sekolahNama: "SMK Contoh Nusantara",
        npsn: "12345678",
        alamat: "Jl. Pendidikan No. 1",
        kabupatenKota: "Jakarta",
        provinsi: "DKI Jakarta",
        logoUrl: null,
        kepalaSekolahNama: "Kepala Sekolah Test",
        kepalaSekolahNip: "197001012000011001",
      },
      siswa: {
        siswaId: "SIS_01",
        namaLengkap: "Budi Santoso",
        nis: "2026001",
        nisn: "0081112223",
        jenisKelamin: "L",
        rombelId: "RMB_01",
        rombelNama: "XI RPL 1",
        tingkatNama: "Kelas 11",
        waliKelasNama: "Wali Kelas Test",
        waliKelasNip: null,
        nomorAbsen: 1,
        tahunAjaranId: "TA_01",
        tahunAjaranNama: "2026/2027",
        semesterId: "SEM_01",
        semesterNama: "Semester Ganjil",
      },
      mataPelajaranList: [
        {
          mataPelajaranId: "MP_01",
          mataPelajaranNama: "Pemrograman Web",
          kodeMapel: "PWB",
          guruNama: "Guru A",
          kktp: 75,
          rerataFormatif: 85,
          rerataSumatif: 87,
          nilaiAkhir: 86,
          predikat: "B",
          isTuntas: true,
          hasMissingGrade: false,
          deskripsiCapaianTertinggi: "Menguasai API REST",
          deskripsiPerluPeningkatan: "",
          totalAsesmen: 2,
        },
        {
          mataPelajaranId: "MP_02",
          mataPelajaranNama: "Basis Data",
          kodeMapel: "BSD",
          guruNama: "Guru B",
          kktp: 75,
          rerataFormatif: null,
          rerataSumatif: null,
          nilaiAkhir: null,
          predikat: "-",
          isTuntas: false,
          hasMissingGrade: true,
          deskripsiCapaianTertinggi: "",
          deskripsiPerluPeningkatan: "",
          totalAsesmen: 0,
        },
      ],
      rerataKeseluruhan: 86,
      totalMapel: 2,
      totalMapelTuntas: 1,
      persentaseKetuntasan: 100,
      hasIncompleteGrades: true,
      presensi: { sakit: 1, izin: 0, tanpaKeterangan: 0 },
      ekstrakurikuler: [{ id: "EKS_1", nama: "Pramuka", predikat: "Baik", deskripsi: "Aktif" }],
      catatanWaliKelas: "Pertahankan prestasi.",
      saranTindakLanjut: "Tingkatkan praktik query SQL.",
      tanggalValidasi: null,
      divalidasiOleh: null,
      tanggalPublikasi: null,
      dipublikasikanOleh: null,
      tanggalCetak: "29 November 2026",
    };

    const result = await exportStudentReportCardToExcel("SIS_01", "SCH_01", mockReport);
    expect(result.filename).toBe("eRapor_Budi_Santoso_XI_RPL_1.xlsx");
    expect(result.buffer.byteLength).toBeGreaterThan(2000);

    const parsed = new ExcelJS.Workbook();
    await parsed.xlsx.load(result.buffer as unknown as ArrayBuffer);
    const ws = parsed.worksheets[0];
    expect(ws.getRow(10).getCell(2).value).toBe("Pemrograman Web");
    expect(ws.getRow(10).getCell(7).value).toBe(86);
    // Baris Basis Data yang belum dinilai harus "-" (bukan 0!)
    expect(ws.getRow(11).getCell(2).value).toBe("Basis Data");
    expect(ws.getRow(11).getCell(7).value).toBe("-");
    expect(ws.getRow(11).getCell(9).value).toBe("Belum Dinilai");
    vi.restoreAllMocks();
  });
});
