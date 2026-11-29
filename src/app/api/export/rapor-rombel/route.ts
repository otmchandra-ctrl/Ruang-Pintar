import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/shared/infrastructure/auth/auth-guard";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exportRombelReportCardsToExcel } from "@/modules/reporting/application/report-card-excel-export-service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi login telah berakhir." }, { status: 401 });
  }
  if (!user.sekolah_id) {
    return NextResponse.json({ error: "Sekolah aktif tidak teridentifikasi." }, { status: 400 });
  }

  const isAllowedRole =
    user.peran_dasar === "TEACHER" ||
    user.peran_dasar === "SCHOOL_STAFF" ||
    user.peran_dasar === "SUPER_ADMIN";

  if (!isAllowedRole) {
    return NextResponse.json(
      {
        error:
          "Hanya wali kelas, guru, atau admin sekolah yang dapat mengunduh rekap rapor rombel.",
      },
      { status: 403 }
    );
  }

  const rombelId = request.nextUrl.searchParams.get("rombelId")?.trim();
  if (!rombelId) {
    return NextResponse.json({ error: "Parameter rombelId wajib disertakan." }, { status: 400 });
  }

  const rombel = await prisma.rombel.findFirst({
    where: { id: rombelId, sekolah_id: user.sekolah_id },
    select: { id: true },
  });
  if (!rombel) {
    return NextResponse.json(
      { error: "Rombel tidak ditemukan pada sekolah aktif." },
      { status: 404 }
    );
  }

  try {
    const result = await exportRombelReportCardsToExcel(rombelId, user.sekolah_id);
    const encodedName = encodeURIComponent(result.filename);

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${result.filename}"; filename*=UTF-8''${encodedName}`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal mengekspor rekapitulasi e-Rapor rombel.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
