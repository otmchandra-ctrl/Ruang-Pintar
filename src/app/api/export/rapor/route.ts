import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/shared/infrastructure/auth/auth-guard";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { studentExperienceService } from "@/modules/student/application/student-experience-service";
import { GuardianService } from "@/modules/guardian/application/guardian-service";
import { exportStudentReportCardToExcel } from "@/modules/reporting/application/report-card-excel-export-service";

export const dynamic = "force-dynamic";

const guardianService = new GuardianService();

export async function GET(request: NextRequest): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi login telah berakhir." }, { status: 401 });
  }
  if (!user.sekolah_id) {
    return NextResponse.json({ error: "Sekolah aktif tidak teridentifikasi." }, { status: 400 });
  }

  const requestedSiswaId = request.nextUrl.searchParams.get("siswaId")?.trim();
  let resolvedSiswaId: string | null = null;

  try {
    if (user.peran_dasar === "STUDENT") {
      // Self-scope ketat: siswa hanya dapat mengunduh rapor miliknya sendiri
      const profile = await studentExperienceService.getStudentProfile(user.id, user.sekolah_id);
      resolvedSiswaId = profile.siswaId;
    } else if (user.peran_dasar === "GUARDIAN") {
      // Hanya anak yang terhubung dan terverifikasi untuk wali ini
      const data = await guardianService.getChildGradesAndReport(user, requestedSiswaId);
      resolvedSiswaId = data.activeChild.siswa.siswa_id;
    } else if (
      user.peran_dasar === "TEACHER" ||
      user.peran_dasar === "SCHOOL_STAFF" ||
      user.peran_dasar === "SUPER_ADMIN"
    ) {
      if (!requestedSiswaId) {
        return NextResponse.json({ error: "Parameter siswaId wajib disertakan." }, { status: 400 });
      }
      const student = await prisma.siswa.findFirst({
        where: { id: requestedSiswaId, sekolah_id: user.sekolah_id },
        select: { id: true },
      });
      if (!student) {
        return NextResponse.json({ error: "Data siswa tidak ditemukan." }, { status: 404 });
      }
      resolvedSiswaId = student.id;
    } else {
      return NextResponse.json(
        { error: "Peran tidak diizinkan mengunduh rapor." },
        { status: 403 }
      );
    }

    if (!resolvedSiswaId) {
      return NextResponse.json({ error: "Data siswa tidak ditemukan." }, { status: 404 });
    }

    const result = await exportStudentReportCardToExcel(resolvedSiswaId, user.sekolah_id);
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
    const message = error instanceof Error ? error.message : "Gagal mengekspor e-Rapor Excel.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
