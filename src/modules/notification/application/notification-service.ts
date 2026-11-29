/**
 * Ruang Pintar — M17 Notification Application Service
 *
 * Mengelola notifikasi event-driven, status keterbacaan, dan transaksi outbox
 * dengan fail-safe delivery (FR-NOT-003).
 */

import { prisma } from "@/shared/infrastructure/database/prisma";
import { publishOutboxEvent } from "@/shared/infrastructure/outbox/outbox-service";
import { sendWebPushNotification, WebPushPayload } from "@/shared/lib/web-push";
import { NotificationRepository } from "../infrastructure/notification-repository";
import {
  CreateNotificationInput,
  InAppNotificationItem,
  NotificationCenterSummary,
  NotificationPreferenceItem,
  PushSubscriptionItem,
  UpdateNotificationPreferenceInput,
  UpsertPushSubscriptionInput,
} from "../domain/notification-types";
import { NotificationNotFoundError } from "../domain/notification-errors";

export class NotificationService {
  constructor(private readonly repository: NotificationRepository = new NotificationRepository()) {}

  /**
   * Mengambil rangkuman notifikasi pengguna (unread count & list terbaru).
   */
  async getNotificationCenterSummary(
    userId: string,
    limit: number = 10
  ): Promise<NotificationCenterSummary> {
    const [unread_count, items] = await Promise.all([
      this.repository.getUnreadCount(userId),
      this.repository.getUserNotifications(userId, limit, false),
    ]);

    return {
      unread_count,
      items,
    };
  }

  /**
   * Menandai notifikasi sebagai terbaca.
   */
  async markAsRead(notificationId: string, userId: string): Promise<InAppNotificationItem> {
    const updated = await this.repository.markAsRead(notificationId, userId);
    if (!updated) {
      throw new NotificationNotFoundError(notificationId);
    }
    return updated;
  }

  /**
   * Menandai semua notifikasi pengguna sebagai terbaca.
   */
  async markAllAsRead(userId: string): Promise<number> {
    return await this.repository.markAllAsRead(userId);
  }

  /**
   * Mengambil preferensi notifikasi pengguna.
   */
  async getPreference(userId: string): Promise<NotificationPreferenceItem> {
    return await this.repository.getPreference(userId);
  }

  /**
   * Memperbarui preferensi notifikasi pengguna.
   */
  async updatePreference(
    userId: string,
    input: UpdateNotificationPreferenceInput
  ): Promise<NotificationPreferenceItem> {
    return await this.repository.updatePreference(userId, input);
  }

  /**
   * Event Dispatcher: Notifikasi Pengumuman Baru Diterbitkan (M16 -> M17).
   * Menentukan target penerima berdasarkan audiens dan rombel.
   */
  async dispatchAnnouncementNotifications(announcement: {
    id: string;
    sekolah_id: string;
    judul: string;
    target_audiens: string;
    target_rombel_id?: string | null;
  }): Promise<number> {
    const sekolahId = announcement.sekolah_id;
    let targetUserIds: string[] = [];

    if (announcement.target_audiens === "SEMUA") {
      const users = await prisma.pengguna.findMany({
        where: {
          sekolah_id: sekolahId,
          status_akun: "AKTIF",
        },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    } else if (announcement.target_audiens === "GURU") {
      const users = await prisma.pengguna.findMany({
        where: {
          sekolah_id: sekolahId,
          peran_dasar: "TEACHER",
          status_akun: "AKTIF",
        },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    } else if (announcement.target_audiens === "SISWA") {
      const users = await prisma.pengguna.findMany({
        where: {
          sekolah_id: sekolahId,
          peran_dasar: "STUDENT",
          status_akun: "AKTIF",
        },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    } else if (announcement.target_audiens === "WALI") {
      const users = await prisma.pengguna.findMany({
        where: {
          sekolah_id: sekolahId,
          peran_dasar: "GUARDIAN",
          status_akun: "AKTIF",
        },
        select: { id: true },
      });
      targetUserIds = users.map((u) => u.id);
    } else if (announcement.target_audiens === "ROMBEL" && announcement.target_rombel_id) {
      // Ambil siswa dalam rombel ini via relasi keikutsertaan -> siswa
      const placements = await prisma.penempatanRombel.findMany({
        where: {
          rombel_id: announcement.target_rombel_id,
          status: "AKTIF",
        },
        include: {
          keikutsertaan: {
            include: {
              siswa: {
                select: {
                  pengguna_id: true,
                  hubungan_wali: {
                    select: {
                      wali: {
                        select: { pengguna_id: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const userSet = new Set<string>();
      for (const p of placements) {
        const student = p.keikutsertaan.siswa;
        if (student.pengguna_id) userSet.add(student.pengguna_id);
        for (const rel of student.hubungan_wali) {
          if (rel.wali.pengguna_id) userSet.add(rel.wali.pengguna_id);
        }
      }
      targetUserIds = Array.from(userSet);
    }

    if (targetUserIds.length === 0) return 0;

    // Batasi broadcast in-app maksimal 500 penerima per batch untuk performa SQLite
    const batchUsers = targetUserIds.slice(0, 500);

    const inputs: CreateNotificationInput[] = batchUsers.map((userId) => ({
      sekolah_id: sekolahId,
      pengguna_id: userId,
      judul: "Pengumuman Sekolah Baru",
      pesan: announcement.judul,
      tipe: "PENGUMUMAN_BARU",
      tautan_url: `/pengumuman?id=${announcement.id}`,
      data_tambahan: { pengumuman_id: announcement.id },
    }));

    const count = await this.repository.createBulk(inputs);

    // Fail-safe outbox delivery recording (FR-NOT-003)
    try {
      await publishOutboxEvent({
        tipe_event: "ANNOUNCEMENT_PUBLISHED",
        tipe_agregat: "PENGUMUMAN",
        id_agregat: announcement.id,
        payload: {
          sekolah_id: sekolahId,
          judul: announcement.judul,
          target_audiens: announcement.target_audiens,
          penerima_count: count,
        },
        maks_percobaan: 3,
      });
    } catch {
      // Non-blocking: outbox failure should not fail announcement
    }

    return count;
  }

  /**
   * Event Dispatcher: Notifikasi Pengajuan Izin Wali Diperbarui / Ditanggapi.
   */
  async dispatchGuardianRequestStatusNotification(params: {
    sekolah_id: string;
    wali_pengguna_id: string;
    judul: string;
    status: string;
    pengajuan_id: string;
  }): Promise<InAppNotificationItem> {
    const statusText = params.status === "DISETUJUI" ? "Disetujui" : "Ditolak / Perlu Perbaikan";

    const item = await this.repository.create({
      sekolah_id: params.sekolah_id,
      pengguna_id: params.wali_pengguna_id,
      judul: `Pengajuan Izin: ${statusText}`,
      pesan: `Permohonan izin "${params.judul}" telah ditanggapi oleh pihak sekolah.`,
      tipe: "PENGAJUAN_IZIN",
      tautan_url: `/dashboard`,
      data_tambahan: { pengajuan_id: params.pengajuan_id, status: params.status },
    });

    try {
      await publishOutboxEvent({
        tipe_event: "GUARDIAN_REQUEST_UPDATED",
        tipe_agregat: "PENGAJUAN_WALI",
        id_agregat: params.pengajuan_id,
        payload: {
          status: params.status,
          pengguna_id: params.wali_pengguna_id,
        },
      });
    } catch {
      // Non-blocking
    }

    return item;
  }

  async savePushSubscription(input: UpsertPushSubscriptionInput): Promise<PushSubscriptionItem> {
    return await this.repository.upsertPushSubscription(input);
  }

  async getPushSubscriptionCount(userId: string): Promise<number> {
    return await this.repository.countActivePushSubscriptions(userId);
  }

  async removePushSubscription(userId: string, endpoint?: string): Promise<number> {
    return await this.repository.deactivatePushSubscriptionByUser(userId, endpoint);
  }

  /**
   * Mengirim Web Push Notification ke daftar pengguna (fail-safe & auto-cleanup token kadaluarsa).
   */
  async sendWebPushToUsers(userIds: string[], payload: WebPushPayload): Promise<number> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueUserIds.length === 0) return 0;

    const subscriptions = await this.repository.listActivePushSubscriptionsForUsers(uniqueUserIds);
    if (subscriptions.length === 0) return 0;

    const deliveredIds: string[] = [];
    const CHUNK_SIZE = 25;

    for (let i = 0; i < subscriptions.length; i += CHUNK_SIZE) {
      const batch = subscriptions.slice(i, i + CHUNK_SIZE);
      const results = await Promise.allSettled(
        batch.map(async (sub) => {
          const res = await sendWebPushNotification(
            {
              endpoint: sub.endpoint,
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
            payload
          );

          if (res.ok) {
            deliveredIds.push(sub.id);
          } else if (res.expired) {
            await this.repository.deactivatePushSubscriptionByEndpoint(sub.endpoint);
          }
          return res;
        })
      );
      void results;
    }

    if (deliveredIds.length > 0) {
      await this.repository.markPushSubscriptionDelivered(deliveredIds).catch(() => undefined);
    }

    return deliveredIds.length;
  }

  /**
   * Event Dispatcher: Tugas Baru Diterbitkan ke Rombel (M11 -> M17 + Web Push).
   */
  async dispatchAssignmentPublishedNotifications(params: {
    sekolah_id: string;
    penugasan_mengajar_id: string;
    tugas_id: string;
    judul: string;
    batas_waktu?: Date | string | null;
  }): Promise<number> {
    const penugasan = await prisma.penugasanMengajar.findFirst({
      where: {
        id: params.penugasan_mengajar_id,
        sekolah_id: params.sekolah_id,
      },
      include: {
        mata_pelajaran: { select: { nama: true } },
      },
    });

    if (!penugasan) return 0;

    const { studentUserIds } = await this.resolveRombelRecipientUsers({
      sekolah_id: params.sekolah_id,
      rombel_id: penugasan.rombel_id,
    });

    const eligibleUserIds = await this.filterUsersByPreference(studentUserIds, "notif_tugas");
    if (eligibleUserIds.length === 0) return 0;

    const mapelNama = penugasan.mata_pelajaran?.nama || "Mata Pelajaran";
    const deadlineText = params.batas_waktu
      ? ` (Batas: ${new Date(params.batas_waktu).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })})`
      : "";

    const targetUrl = `/dashboard?notif=tugas&ref=${params.tugas_id}`;
    const title = `Tugas Baru: ${mapelNama}`;
    const message = `${params.judul}${deadlineText}`;

    const count = await this.repository.createBulk(
      eligibleUserIds.slice(0, 500).map((userId) => ({
        sekolah_id: params.sekolah_id,
        pengguna_id: userId,
        judul: title,
        pesan: message,
        tipe: "TUGAS_BARU",
        tautan_url: targetUrl,
        data_tambahan: {
          tugas_id: params.tugas_id,
          penugasan_mengajar_id: params.penugasan_mengajar_id,
        },
      }))
    );

    await this.sendWebPushToUsers(eligibleUserIds.slice(0, 500), {
      title,
      body: message,
      url: targetUrl,
      tag: `tugas-${params.tugas_id}`,
      data: {
        tipe: "TUGAS_BARU",
        tugas_id: params.tugas_id,
      },
    }).catch(() => 0);

    return count;
  }

  /**
   * Event Dispatcher: Nilai Asesmen Resmi Dipublikasikan / Diperbarui (M13 -> M17 + Web Push).
   */
  async dispatchAssessmentPublishedNotifications(params: {
    sekolah_id: string;
    asesmen_id: string;
    target_audience?: "SEMUA" | "SISWA" | "WALI";
    student_ids?: string[];
    is_update?: boolean;
  }): Promise<number> {
    const asesmen = await prisma.definisiAsesmen.findFirst({
      where: {
        id: params.asesmen_id,
        sekolah_id: params.sekolah_id,
      },
      include: {
        penugasan_mengajar: {
          include: {
            mata_pelajaran: { select: { nama: true } },
          },
        },
      },
    });

    if (!asesmen?.penugasan_mengajar) return 0;

    const { studentUserIds, guardianUserIds } = await this.resolveRombelRecipientUsers({
      sekolah_id: params.sekolah_id,
      rombel_id: asesmen.penugasan_mengajar.rombel_id,
      student_ids: params.student_ids,
    });

    const audience = params.target_audience ?? "SEMUA";
    const rawUserIds = new Set<string>();
    if (audience === "SEMUA" || audience === "SISWA") {
      for (const id of studentUserIds) rawUserIds.add(id);
    }
    if (audience === "SEMUA" || audience === "WALI") {
      for (const id of guardianUserIds) rawUserIds.add(id);
    }

    const eligibleUserIds = await this.filterUsersByPreference(
      Array.from(rawUserIds),
      "notif_nilai"
    );
    if (eligibleUserIds.length === 0) return 0;

    const mapelNama = asesmen.penugasan_mengajar.mata_pelajaran?.nama || "Mata Pelajaran";
    const targetUrl = `/dashboard?notif=nilai&ref=${params.asesmen_id}`;
    const title = params.is_update
      ? `Nilai Diperbarui: ${mapelNama}`
      : `Nilai Diterbitkan: ${mapelNama}`;
    const message = `${asesmen.judul} sudah dapat dilihat di dashboard.`;

    const count = await this.repository.createBulk(
      eligibleUserIds.slice(0, 500).map((userId) => ({
        sekolah_id: params.sekolah_id,
        pengguna_id: userId,
        judul: title,
        pesan: message,
        tipe: "NILAI_DITERBITKAN",
        tautan_url: targetUrl,
        data_tambahan: {
          asesmen_id: params.asesmen_id,
        },
      }))
    );

    await this.sendWebPushToUsers(eligibleUserIds.slice(0, 500), {
      title,
      body: message,
      url: targetUrl,
      tag: `nilai-${params.asesmen_id}`,
      data: {
        tipe: "NILAI_DITERBITKAN",
        asesmen_id: params.asesmen_id,
      },
    }).catch(() => 0);

    return count;
  }

  private async resolveRombelRecipientUsers(params: {
    sekolah_id: string;
    rombel_id: string;
    student_ids?: string[];
  }): Promise<{ studentUserIds: string[]; guardianUserIds: string[] }> {
    const placements = await prisma.penempatanRombel.findMany({
      where: {
        sekolah_id: params.sekolah_id,
        rombel_id: params.rombel_id,
        status: "AKTIF",
      },
      include: {
        keikutsertaan: {
          include: {
            siswa: {
              select: {
                id: true,
                pengguna_id: true,
                hubungan_wali: {
                  where: { status_verifikasi: "TERVERIFIKASI" },
                  select: {
                    wali: {
                      select: { pengguna_id: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const studentFilter =
      params.student_ids && params.student_ids.length > 0 ? new Set(params.student_ids) : null;
    const studentUsers = new Set<string>();
    const guardianUsers = new Set<string>();

    for (const p of placements) {
      const student = p.keikutsertaan.siswa;
      if (studentFilter && !studentFilter.has(student.id)) continue;

      if (student.pengguna_id) {
        studentUsers.add(student.pengguna_id);
      }
      for (const rel of student.hubungan_wali) {
        if (rel.wali?.pengguna_id) {
          guardianUsers.add(rel.wali.pengguna_id);
        }
      }
    }

    return {
      studentUserIds: Array.from(studentUsers),
      guardianUserIds: Array.from(guardianUsers),
    };
  }

  private async filterUsersByPreference(
    userIds: string[],
    categoryField: "notif_tugas" | "notif_nilai"
  ): Promise<string[]> {
    if (userIds.length === 0) return [];

    const prefs = await prisma.preferensiNotifikasi.findMany({
      where: { pengguna_id: { in: userIds } },
    });
    const prefMap = new Map(prefs.map((p) => [p.pengguna_id, p]));

    return userIds.filter((uid) => {
      const pref = prefMap.get(uid);
      if (!pref) return true;
      return pref.in_app_aktif && pref[categoryField];
    });
  }
}
