import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/shared/infrastructure/auth/auth-guard";
import { checkPermission } from "@/shared/infrastructure/authorization/authz-guard";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exportGradebookToExcel } from "@/modules/assessment/application/gradebook-excel-export-service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi login telah berakhir." }, { status: 401 });
  }
  if (!user.sekolah_id) {
    return NextResponse.json({ error: "Sekolah aktif tidak teridentifikasi." }, { status: 400 });
  }

  const penugasanId = request.nextUrl.searchParams.get("penugasanId")?.trim();
  if (!penugasanId) {
    return NextResponse.json({ error: "Parameter penugasanId wajib disertakan." }, { status: 400 });
  }

  const isPrivileged = user.peran_dasar === "SUPER_ADMIN" || user.peran_dasar === "SCHOOL_STAFF";
  const hasPermission =
    isPrivileged ||
    (await checkPermission("assessment.grades.view", { sekolah_id: user.sekolah_id }));

  if (!hasPermission) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin mengunduh buku nilai ini." },
      { status: 403 }
    );
  }

  if (user.peran_dasar === "TEACHER") {
    const teacher = await prisma.guru.findFirst({
      where: {
        sekolah_id: user.sekolah_id,
        OR: [{ pengguna_id: user.id }, { email: user.email }],
      },
      select: { id: true },
    });
    const assignment = await prisma.penugasanMengajar.findFirst({
      where: { id: penugasanId, sekolah_id: user.sekolah_id },
      select: { id: true, guru_id: true, rombel_id: true },
    });
    if (!assignment) {
      return NextResponse.json({ error: "Penugasan mengajar tidak ditemukan." }, { status: 404 });
    }
    const isOwnerGuru = Boolean(teacher && assignment.guru_id === teacher.id);
    if (!isOwnerGuru) {
      const isHomeroom = teacher
        ? await prisma.penugasanWaliKelas.findFirst({
            where: {
              sekolah_id: user.sekolah_id,
              rombel_id: assignment.rombel_id,
              guru_id: teacher.id,
              status: "AKTIF",
            },
            select: { id: true },
          })
        : null;
      if (!isHomeroom) {
        return NextResponse.json(
          { error: "Akses ditolak untuk penugasan kelas lain." },
          { status: 403 }
        );
      }
    }
  }

  try {
    const result = await exportGradebookToExcel(penugasanId, user.sekolah_id);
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
    const message = error instanceof Error ? error.message : "Gagal mengekspor buku nilai Excel.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
