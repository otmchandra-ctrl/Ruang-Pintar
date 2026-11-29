import { afterEach, describe, expect, it, vi } from "vitest";
import { ulid } from "ulidx";
import { prisma } from "@/shared/infrastructure/database/prisma";
import * as authGuardModule from "@/shared/infrastructure/auth/auth-guard";
import { smartOnboardingService } from "@/modules/ai-assistant/application/smart-onboarding-service";
import { createTeacherInitialScheduleAction } from "@/app/actions/smart-onboarding-actions";
import { rombelService } from "@/modules/academic/application/rombel-service";
import { scheduleService } from "@/modules/schedule/application/schedule-service";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    set: vi.fn(),
    get: vi.fn(),
  })),
}));

describe("Trial Teacher Initial Schedule Regression", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function provisionTrialTeacher(suffix: string) {
    const reg = await smartOnboardingService.registerTeacher({
      nama_lengkap: `Guru Trial ${suffix}`,
      email: `trial.${suffix.toLowerCase()}@ruangpintar.test`,
      password: "Password!123",
      nama_sekolah: `SMA Uji Trial ${suffix}`,
      jenjang: "SMA",
    });

    vi.spyOn(authGuardModule, "getCurrentUser").mockResolvedValue({
      id: reg.user.id,
      username: reg.user.email,
      email: reg.user.email,
      nama_lengkap: reg.user.nama_lengkap,
      peran_dasar: "TEACHER",
      status_akun: "AKTIF",
      sekolah_id: reg.sekolah.id,
      is_owner_tenant: true,
      harus_ganti_password: false,
    } as any);

    const cls1 = await smartOnboardingService.confirmAndCreateClass(reg.user.id, reg.sekolah.id, {
      nama_kelas: `X IPA ${suffix}`,
      mata_pelajaran: "Matematika",
      tingkat_kelas: "10",
      siswa: [{ nama_lengkap: "Siswa Uji Satu", jenis_kelamin: "L" }],
    });

    const cls2 = await smartOnboardingService.confirmAndCreateClass(reg.user.id, reg.sekolah.id, {
      nama_kelas: `XI IPA ${suffix}`,
      mata_pelajaran: "Matematika",
      tingkat_kelas: "11",
      siswa: [{ nama_lengkap: "Siswa Uji Dua", jenis_kelamin: "P" }],
    });

    return { reg, cls1, cls2 };
  }

  it("menolak payload jadwal dengan jam_selesai kosong tanpa server error yang tidak tertangani", async () => {
    const suffix = ulid().slice(-8);
    const { cls1 } = await provisionTrialTeacher(suffix);

    const missingEndSingle = await createTeacherInitialScheduleAction({
      rombelId: cls1.rombelId,
      hari: "SENIN",
      jam_mulai: "08:00",
    });

    expect(missingEndSingle.success).toBe(false);
    expect(missingEndSingle.error).toBe(
      "Jam mulai dan jam berakhir sesi ke-1 wajib diisi lengkap."
    );

    const missingEndSession = await createTeacherInitialScheduleAction({
      rombelId: cls1.rombelId,
      sessions: [{ hari: "SENIN", jam_mulai: "08:00", jam_selesai: "" }],
    });

    expect(missingEndSession.success).toBe(false);
    expect(missingEndSession.error).toBe(
      "Jam mulai dan jam berakhir sesi ke-1 wajib diisi lengkap."
    );
  });

  it("mengizinkan guru trial 30 hari mengatur jadwal kelas ke-1 lalu kelas ke-2 tanpa menghapus jadwal kelas ke-1", async () => {
    const suffix = ulid().slice(-8);
    const { reg, cls1, cls2 } = await provisionTrialTeacher(suffix);

    const firstRes = await createTeacherInitialScheduleAction({
      rombelId: cls1.rombelId,
      sessions: [
        {
          hari: "SENIN",
          jam_mulai: "08:00",
          jam_selesai: "09:30",
          label: "Jam Ke-1",
        },
      ],
    });
    expect(firstRes).toEqual({ success: true });

    const secondRes = await createTeacherInitialScheduleAction({
      rombelId: cls2.rombelId,
      sessions: [
        {
          hari: "SELASA",
          jam_mulai: "10:00",
          jam_selesai: "11:30",
          label: "Jam Ke-2",
        },
      ],
    });
    expect(secondRes).toEqual({ success: true });

    const publishedVersion = await prisma.versiJadwal.findFirst({
      where: {
        sekolah_id: reg.sekolah.id,
        status: "PUBLISHED",
      },
      include: {
        jadwal: true,
      },
    });

    expect(publishedVersion).not.toBeNull();
    expect(publishedVersion?.jadwal).toHaveLength(2);
    expect(publishedVersion?.jadwal.map((entry) => entry.rombel_id).sort()).toEqual(
      [cls1.rombelId, cls2.rombelId].sort()
    );
  });

  it("menghilangkan kelas dari jadwal mengajar dan membebaskan slot waktunya setelah kelas dihapus", async () => {
    const suffix = ulid().slice(-8);
    const { reg, cls1, cls2 } = await provisionTrialTeacher(suffix);

    await createTeacherInitialScheduleAction({
      rombelId: cls1.rombelId,
      sessions: [{ hari: "SENIN", jam_mulai: "08:00", jam_selesai: "09:30", label: "Jam Ke-1" }],
    });
    await createTeacherInitialScheduleAction({
      rombelId: cls2.rombelId,
      sessions: [{ hari: "SELASA", jam_mulai: "10:00", jam_selesai: "11:30", label: "Jam Ke-2" }],
    });

    const teacher = await prisma.guru.findFirstOrThrow({
      where: { sekolah_id: reg.sekolah.id, pengguna_id: reg.user.id },
    });

    // Hapus kelas ke-1 melalui rombelService.deleteRombel
    await rombelService.deleteRombel(cls1.rombelId, reg.sekolah.id, reg.user.id, "TEACHER");

    // 1. Jadwal guru & versi terpublikasi tidak boleh lagi menampilkan kelas ke-1
    const teacherScheduleAfterDelete = await scheduleService.listTeacherSchedule(
      teacher.id,
      reg.sekolah.id,
      true
    );
    expect(teacherScheduleAfterDelete.map((e) => e.rombel_id)).toEqual([cls2.rombelId]);

    // 2. Entri jadwal di DB untuk kelas terhapus pada versi aktif/draft sudah dibersihkan
    const staleEntryCount = await prisma.jadwalPelajaran.count({
      where: {
        sekolah_id: reg.sekolah.id,
        rombel_id: cls1.rombelId,
        versi_jadwal: { status: { in: ["DRAFT", "PUBLISHED"] } },
      },
    });
    expect(staleEntryCount).toBe(0);

    // 3. Membuat kelas pengganti pada jam yang sama (SENIN 08:00-09:30) tidak boleh bentrok
    const cls3 = await smartOnboardingService.confirmAndCreateClass(reg.user.id, reg.sekolah.id, {
      nama_kelas: `XII IPA ${suffix}`,
      mata_pelajaran: "Matematika",
      tingkat_kelas: "12",
      siswa: [{ nama_lengkap: "Siswa Uji Tiga", jenis_kelamin: "L" }],
    });
    const rescheduleRes = await createTeacherInitialScheduleAction({
      rombelId: cls3.rombelId,
      sessions: [{ hari: "SENIN", jam_mulai: "08:00", jam_selesai: "09:30", label: "Jam Ke-1" }],
    });
    expect(rescheduleRes).toEqual({ success: true });

    const finalTeacherSchedule = await scheduleService.listTeacherSchedule(
      teacher.id,
      reg.sekolah.id,
      true
    );
    expect(finalTeacherSchedule.map((e) => e.rombel_id).sort()).toEqual(
      [cls2.rombelId, cls3.rombelId].sort()
    );
  });
});
