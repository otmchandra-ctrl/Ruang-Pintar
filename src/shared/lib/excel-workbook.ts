import type ExcelJS from "exceljs";

type ExcelJSNamespace = {
  Workbook?: new () => ExcelJS.Workbook;
  default?: ExcelJSNamespace;
  ExcelJS?: ExcelJSNamespace;
};

/**
 * Membuat instance ExcelJS.Workbook yang kompatibel dengan Node.js maupun Cloudflare Workers (workerd).
 * Bundle browser `exceljs/dist/exceljs.min.js` tidak bergantung pada Node `archiver`/`fs`/`bluebird`
 * yang sering gagal pada runtime edge/Workers.
 */
export async function createExcelWorkbook(): Promise<ExcelJS.Workbook> {
  // @ts-expect-error exceljs dist bundle tidak menyertakan deklarasi TS sendiri
  const mod = (await import("exceljs/dist/exceljs.min.js")) as ExcelJSNamespace;
  const WorkbookCtor =
    mod.Workbook ||
    mod.default?.Workbook ||
    mod.ExcelJS?.Workbook ||
    (globalThis as unknown as { ExcelJS?: ExcelJSNamespace }).ExcelJS?.Workbook;

  if (!WorkbookCtor) {
    const fallback = (await import("exceljs")) as unknown as ExcelJSNamespace;
    const FallbackCtor = fallback.Workbook || fallback.default?.Workbook;
    if (!FallbackCtor) {
      throw new Error("Engine ExcelJS gagal diinisialisasi.");
    }
    return new FallbackCtor();
  }

  return new WorkbookCtor();
}

/**
 * Membersihkan nama worksheet Excel (maks 31 karakter & bebas karakter terlarang Excel).
 */
export function sanitizeWorksheetName(name: string, fallback = "Sheet1"): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, "-").trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 31);
}

/**
 * Membersihkan nama berkas Excel agar aman untuk header Content-Disposition di semua browser.
 */
export function sanitizeExcelFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .trim();
  return cleaned || "Dokumen_Ruang_Pintar.xlsx";
}
